import { ufCurId, ufRawGet, ufRawSet } from '../storage';
import { acOpen } from './account.js';
import { UF_PERSONA_IDS, ufPersonaById, ufPersonaSelGet, ufPersonaSelSet, ufPersonasGet, ufPersonasReset, ufPersonasSave, ufPrefGet, ufPrefSet, ufPrefSkip, ufPrefSkipped, ufTurn } from './personas.js';
import { pvAgreed } from './privacy.js';
import { prefSettingsPaint } from './settings.js';
import { ufEsc } from './usage.js';

let pbarEl;
let personaAutoTagEl;
export let pblEl;
export let ivEl;
const UF_PS_SCENES = [
  { k:'s1', q:'有开心事想分享时，你希望它怎么回应？' },
  { k:'s2', q:'遇到烦心事、你想理清或解决时，你希望它怎么回应？' },
  { k:'s3', q:'遇到烦心事、你只想吐槽发泄时，你希望它怎么回应？' },
  { k:'s4', q:'只是随口记录日常时，你希望它怎么回应？' }
];
export let psEl;
let psBody;
let psTip;
let ufPsAnswers;
let vtEl;
let vtEdit;
let vtList;
let vtOk;
let vtTip;
let vtExportBtn;
let vtResetBtn;
let vtResetArmed;
let vtResetTimer;

export function personaBarPaint(){
  if(!pbarEl) return;
  let sel = 'auto';
  try{ sel = ufPersonaSelGet(); }catch(e){}
  const caps = pbarEl.querySelectorAll('.p-cap');
  for(let i = 0; i < caps.length; i++){
    caps[i].classList.toggle('on', caps[i].getAttribute('data-p') === sel);
  }





  /* 「自动 · 某某型」小字：只在自动模式、且本轮真的发送过后显示 */
  if(personaAutoTagEl){
    if(sel === 'auto' && ufTurn && ufTurn.persona){
      let nm = '';
      try{ nm = ufPersonaById(ufTurn.persona.id).name; }catch(e){ nm = ''; }
      personaAutoTagEl.textContent = '自动 · ' + nm;
      personaAutoTagEl.hidden = false;
    }else{
      personaAutoTagEl.textContent = '';
      personaAutoTagEl.hidden = true;
    }
  }
}

/* 发送链路用：本轮人格算完之后刷一次（typeof 保护，找不到也不挡发送） */
export function personaBarPaintTag(){ try{ personaBarPaint(); }catch(e){} }

function pblOpen(){ if(pblEl) pblEl.hidden = false; }

export function pblClose(){ if(pblEl) pblEl.hidden = true; }

function inviteSeen(){
  try{ return !!ufRawGet('loginInviteSeen', null); }catch(e){ return true; }
}

export function inviteMarkSeen(){ try{ ufRawSet('loginInviteSeen', { at:Date.now() }); }catch(e){} }

function inviteOpen(){ if(ivEl) ivEl.hidden = false; }

export function inviteClose(){ if(ivEl) ivEl.hidden = true; }

/* 启动 / 隐私同意之后调：该不该邀请，自己判断 */
export function ufMaybeInvite(){
  try{
    if(!pvAgreed() || ufCurId() || inviteSeen()) return;
    inviteOpen();
  }catch(e){}
}

/* 本次打开期间的选择，提交后才落盘 */
function psPaint(){
  if(!psBody) return;
  const opts = psBody.querySelectorAll('.ps-opt');
  for(let i = 0; i < opts.length; i++){
    const k = opts[i].getAttribute('data-k');
    opts[i].classList.toggle('on', ufPsAnswers[k] === opts[i].getAttribute('data-p'));
  }
}

function psRender(){
  if(!psBody) return;
  let list = [];
  try{ list = ufPersonasGet(); }catch(e){ list = []; }
  let h = '<p class="ps-lead">同样一句话，团子可以有好几种回法。下面 4 个小场景，每个挑一个你最想要的反应——没有对错，以后随时能在设置里重做。</p>';
  for(let i = 0; i < UF_PS_SCENES.length; i++){
    const sc = UF_PS_SCENES[i];
    h += '<div class="ps-card" data-k="' + sc.k + '">'
      +  '<div class="ps-q"><span class="ps-n">第 ' + (i + 1) + ' 题</span><span>' + ufEsc(sc.q) + '</span></div>'
      +  '<div class="ps-opts">';
    for(let j = 0; j < list.length; j++){
      const p = list[j];
      h += '<button type="button" class="ps-opt" data-k="' + sc.k + '" data-p="' + p.id + '">'
        +  '<span class="ps-r"></span><span>' + ufEsc(p.blurb) + '</span></button>';
    }
    h += '</div></div>';
  }
  psBody.innerHTML = h;
  psPaint();
}

export function prefSurveyOpen(){
  try{
    ufPsAnswers = {};
    const old = ufPrefGet();
    if(old && old.answers){
      for(let i = 0; i < UF_PS_SCENES.length; i++){
        const v = old.answers[UF_PS_SCENES[i].k];
        if(UF_PERSONA_IDS.indexOf(v) >= 0) ufPsAnswers[UF_PS_SCENES[i].k] = v;  /* 重做时带出旧选择 */
      }
    }
    if(psTip) psTip.textContent = '';
    psRender();
    if(psEl) psEl.hidden = false;
    if(psBody) psBody.scrollTop = 0;
  }catch(e){}
}

function prefSurveyClose(){ if(psEl) psEl.hidden = true; }

function psSubmit(){
  if(!psBody) return;
  const miss = [];
  for(let i = 0; i < UF_PS_SCENES.length; i++){
    const k = UF_PS_SCENES[i].k;
    if(UF_PERSONA_IDS.indexOf(ufPsAnswers[k]) < 0) miss.push(i);
  }
  const cards = psBody.querySelectorAll('.ps-card');
  for(let i = 0; i < cards.length; i++) cards[i].classList.toggle('miss', miss.indexOf(i) >= 0);
  if(miss.length){
    const names = miss.map(function(i){ return '第 ' + (i + 1) + ' 题'; }).join('、');
    if(psTip){ psTip.textContent = '还有 ' + names + ' 没选，选一下就能提交。'; psTip.classList.add('bad'); }
    if(cards[miss[0]]) cards[miss[0]].scrollIntoView({ block:'center', behavior:'smooth' });
    return;
  }
  const answers = {};
  for(let i = 0; i < UF_PS_SCENES.length; i++) answers[UF_PS_SCENES[i].k] = ufPsAnswers[UF_PS_SCENES[i].k];
  try{
    ufPrefSet(answers);
  }catch(e){
    if(psTip){ psTip.textContent = '没存上，可能是浏览器存储不可用：' + (e && e.message ? e.message : e); psTip.classList.add('bad'); }
    return;
  }
  if(psTip) psTip.classList.remove('bad');
  prefSurveyClose();
  try{ personaBarPaint(); }catch(e){}
  try{ if(typeof prefSettingsPaint === 'function') prefSettingsPaint(); }catch(e){}
}

export function psSkip(){
  try{ ufPrefSkip(); }catch(e){}
  if(psTip) psTip.classList.remove('bad');
  prefSurveyClose();
  try{ personaBarPaint(); }catch(e){}
  try{ if(typeof prefSettingsPaint === 'function') prefSettingsPaint(); }catch(e){}
}

/* 登录后启动序列调：已登录、没答案、也没跳过 → 自动弹一次 */
export function ufMaybeSurvey(){
  try{
    if(!pvAgreed() || !ufCurId()) return;
    if(ufPrefGet() || ufPrefSkipped()) return;
    prefSurveyOpen();
  }catch(e){}
}

export function vaultOpen() {
  vtResetArmed = false;
  clearTimeout(vtResetTimer);
  if (vtResetBtn) vtResetBtn.textContent = '恢复默认';
  if (vtTip) vtTip.textContent = '';
  vtEdit.hidden = false;
  vtEl.hidden = false;
  vtRender();
}

function vaultClose() { if (vtEl) vtEl.hidden = true; }

export function vaultEscape() { if (vtEl && !vtEl.hidden) vaultClose(); }

function vtRender(){
  if(!vtList) return;
  const list = ufPersonasGet();
  let h = '';
  for(let i = 0; i < list.length; i++){
    const p = list[i];
    h += '<div class="vt-card" data-id="' + p.id + '">'
      +  '<input class="vt-field vt-name" data-f="name" value="' + ufEsc(p.name) + '" aria-label="人格名称">'
      +  '<div class="vt-cap">一句话简介（偏好调查里的选项文字，改这里问卷会跟着变）</div>'
      +  '<input class="vt-field" data-f="blurb" value="' + ufEsc(p.blurb) + '" aria-label="一句话简介">'
      +  '<div class="vt-cap">提示词（团子调用模型时实际读到的人格设定）</div>'
      +  '<textarea class="vt-field vt-ta" data-f="prompt" rows="12" aria-label="提示词">' + ufEsc(promptSafe(p)) + '</textarea>'
      +  '<div style="margin-top:8px;overflow:hidden">'
      +  '<button type="button" class="ac-btn vt-save" data-act="save">保存这份</button>'
      +  '<span class="vt-cap" data-role="tip" style="display:inline-block;margin:8px 0 0 10px"></span>'
      +  '</div></div>';
  }
  vtList.innerHTML = h;
}

function promptSafe(p){ return (p && typeof p.prompt === 'string') ? p.prompt : ''; }

function vtSaveCard(card){
  const id = card.getAttribute('data-id');
  const fields = {};
  const fs = card.querySelectorAll('[data-f]');
  for(let i = 0; i < fs.length; i++) fields[fs[i].getAttribute('data-f')] = fs[i].value;
  const tip = card.querySelector('[data-role="tip"]');
  if(!fields.name.trim() || !fields.blurb.trim() || !fields.prompt.trim()){
    if(tip) tip.textContent = '名称、简介、提示词都不能留空，这份没保存。';
    return;
  }
  let ok = false;
  try{ ok = ufPersonasSave(id, fields); }catch(e){ ok = false; }
  if(!ok){
    if(tip) tip.textContent = '没存上，可能是浏览器存储不可用。';
    return;
  }
  const d = new Date();
  const hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  if(tip) tip.textContent = '已保存 · ' + hm;
  try{ personaBarPaint(); }catch(e){}
}

function vtDoExport(){
  /* 导出的是「当前实际生效」的完整三份（默认 + 修订后的） */
  const payload = { app:'UFEEL', exportedAt:new Date().toISOString(), personas:ufPersonasGet() };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type:'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const d = new Date();
  const ymd = d.getFullYear() + ('' + (d.getMonth() + 1)).padStart(2, '0') + ('' + d.getDate()).padStart(2, '0');
  a.href = url;
  a.download = 'UFEEL人格库备份-' + ymd + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function(){ try{ URL.revokeObjectURL(url); }catch(e){} }, 3000);
  if(vtTip) vtTip.textContent = '备份已导出，文件名是 UFEEL人格库备份-' + ymd + '.json，建议存到安全的地方。';
}

function vtDoReset(){
  if(!vtResetArmed){
    vtResetArmed = true;
    if(vtResetBtn) vtResetBtn.textContent = '再点一次确认恢复默认';
    if(vtTip) vtTip.textContent = '再点一次，三份人格就全部恢复成出厂文字（建议先导出备份）。';
    clearTimeout(vtResetTimer);
    vtResetTimer = setTimeout(function(){
      vtResetArmed = false;
      if(vtResetBtn) vtResetBtn.textContent = '恢复默认';
      if(vtTip) vtTip.textContent = '';
    }, 4000);
    return;
  }
  clearTimeout(vtResetTimer);
  vtResetArmed = false;
  try{ ufPersonasReset(); }catch(e){}
  vtRender();
  if(vtResetBtn) vtResetBtn.textContent = '恢复默认';
  if(vtTip) vtTip.textContent = '已恢复成出厂默认。';
  try{ personaBarPaint(); }catch(e){}
}

export function mountPersonaControls() {
  pbarEl = document.getElementById('personaBar');

  personaAutoTagEl = document.getElementById('personaAutoTag');

  pblEl = document.getElementById('pbarLogin');

  if(pbarEl){
    pbarEl.addEventListener('click', function(e){
      const btn = (e.target && e.target.closest) ? e.target.closest('.p-cap') : null;
      if(!btn || !pbarEl.contains(btn)) return;
      const v = btn.getAttribute('data-p');
      if(v === 'auto'){
        /* 游客：不做判定，只温和引导登录 */
        if(!ufCurId()){ pblOpen(); return; }
        /* 登录了但没做过调查：直接把调查打开（选择保持 auto 不变） */
        if(!ufPrefGet()){
          if(typeof prefSurveyOpen === 'function') prefSurveyOpen();
          return;
        }
        ufPersonaSelSet('auto');
      }else{
        /* 三种具体人格：游客也能点，存在未登录分区（登录后不带走） */
        ufPersonaSelSet(v);
      }
      personaBarPaint();
    });
  };

  (function(){
    const x = document.getElementById('pblX');
    const later = document.getElementById('pblLater');
    const go = document.getElementById('pblGo');
    if(x) x.addEventListener('click', pblClose);
    if(later) later.addEventListener('click', pblClose);
    if(go) go.addEventListener('click', function(){
      pblClose();
      try{ acOpen(); }catch(e){}
    });
  })();;

  ivEl = document.getElementById('invite');

  (function(){
    const x = document.getElementById('ivX');
    const browse = document.getElementById('ivBrowse');
    const go = document.getElementById('ivGo');
    function later(){ inviteMarkSeen(); inviteClose(); }
    if(x) x.addEventListener('click', later);
    if(browse) browse.addEventListener('click', later);
    if(go) go.addEventListener('click', function(){
      inviteMarkSeen(); inviteClose();
      try{ acOpen(); }catch(e){}
    });
  })();;

  psEl = document.getElementById('prefSurvey');

  psBody = document.getElementById('psBody');

  psTip = document.getElementById('psTip');

  ufPsAnswers = {};

  if(psBody) psBody.addEventListener('click', function(e){
    const opt = (e.target && e.target.closest) ? e.target.closest('.ps-opt') : null;
    if(!opt || !psBody.contains(opt)) return;
    ufPsAnswers[opt.getAttribute('data-k')] = opt.getAttribute('data-p');
    const card = psBody.querySelector('.ps-card[data-k="' + opt.getAttribute('data-k') + '"]');
    if(card) card.classList.remove('miss');
    if(psTip){ psTip.textContent = ''; psTip.classList.remove('bad'); }
    psPaint();
  });;

  (function(){
    const submit = document.getElementById('psSubmit');
    const skip = document.getElementById('psSkip');
    const x = document.getElementById('psX');
    if(submit) submit.addEventListener('click', psSubmit);
    /* 跳过与右上角 × 同义：都记一次「跳过」，不再主动弹，设置里随时能做 */
    if(skip) skip.addEventListener('click', psSkip);
    if(x) x.addEventListener('click', psSkip);
  })();;

  vtEl = document.getElementById('vault');

  vtEdit = document.getElementById('vtEdit');

  vtList = document.getElementById('vtList');

  vtOk = document.getElementById('vtOk');

  vtTip = document.getElementById('vtTip');

  vtExportBtn = document.getElementById('vtExport');

  vtResetBtn = document.getElementById('vtReset');

  vtResetArmed = false;

  vtResetTimer = null;

  if(vtList) vtList.addEventListener('click', function(e){
    const btn = (e.target && e.target.closest) ? e.target.closest('[data-act="save"]') : null;
    if(!btn || !vtList.contains(btn)) return;
    const card = btn.closest('.vt-card');
    if(card) vtSaveCard(card);
  });;

  if (vtOk) vtOk.addEventListener('click', vaultClose);;

  if(vtExportBtn) vtExportBtn.addEventListener('click', vtDoExport);;

  if(vtResetBtn) vtResetBtn.addEventListener('click', vtDoReset);;

  (function(){
    const x = document.getElementById('vtX');
    if(x) x.addEventListener('click', vaultClose);
  })();;
}
