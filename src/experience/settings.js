import { getModelStatus } from '../model-client';
import { ufStore, ufWipeAll } from '../storage';
import { paintModelTag } from './composer.js';
import { listenToWindow } from './lifecycle';
import { UF_DEMO_KEY, friendlyError, getCfg, modelState, setCfg } from './model.js';
import { toggleHistory } from './panels.js';
import { personaBarPaint, prefSurveyOpen, vaultOpen } from './persona-ui.js';
import { ufMemAssistGet, ufMemAssistSet, ufPrefGet, ufPrefReset } from './personas.js';
import { pvAgreed } from './privacy.js';
import { tkHours, tkPhone } from './talk.js';
import { ufDayOf } from './usage.js';

export let setEl;
let cfgDemo;
let cfgThink;
let cfgPhone;
let cfgHours;
let cfgState;
let cfgTest;
let cfgWipe;
let cfgWipeHint;
let WIPE_HINT;
let wipeArmed;
let prefStateEl;
let prefRedoBtn;
let prefResetBtn;
let prefResetHint;
let memAssistSw;
let vaultOpenBtn;
let prefResetArmed;
let prefResetTimer;
const UF_PREF_RESET_HINT = '重置后答案清空，下次登录进来会再问你一次。';

export function paintState(kind, message){
  cfgState.className = 's-state ' + kind;
  cfgState.textContent = message;
}

export function paintCfg(){
  const c = getCfg();
  cfgDemo.classList.toggle('on', c.demo);
  cfgDemo.setAttribute('aria-pressed', String(c.demo));
  cfgThink.classList.toggle('on', c.hideThink);
  cfgThink.setAttribute('aria-pressed', String(c.hideThink));
  if(cfgPhone && document.activeElement !== cfgPhone) cfgPhone.value = tkPhone();
  if(cfgHours && document.activeElement !== cfgHours) cfgHours.value = tkHours();
  paintModelTag();
  personaBarPaint();
  if(c.demo){
    paintState('demo', '演示模式 · 只使用内置回应');
  }else if(modelState.modelStatusError){
    paintState('warn', modelState.modelStatusError);
  }else if(c.configured === false){
    paintState('warn', '模型服务尚未配置，可以先开启演示模式。');
  }else if(c.configured === null){
    paintState('warn', '模型服务状态待检查。');
  }else{
    const usage = ufStore.get('lastUsage', null);
    const detail = typeof usage?.n === 'number' ? (' · 上次 ' + usage.n + ' tokens') : '';
    paintState('ok', '模型已配置 · ' + c.model + detail);
  }
}

export function toggleSettings(on){
  const want = (on === undefined) ? !setEl.classList.contains('on') : on;
  setEl.classList.toggle('on', want);
  if(want){ paintCfg(); toggleHistory(false); }   /* 两者互斥 */
}

// 上膛的到期时刻（0 = 未上膛）
function wipeDisarm(){
  wipeArmed = 0;
  cfgWipe.classList.remove('arm');
  cfgWipe.textContent = '回到最初';
  if(cfgWipeHint) cfgWipeHint.textContent = WIPE_HINT;
}

export function prefSettingsPaint(){
  try{
    const pref = ufPrefGet();
    if(prefStateEl) prefStateEl.textContent = pref ? ('已做 · ' + ufDayOf(pref.at || Date.now())) : '未做';
    if(memAssistSw) memAssistSw.classList.toggle('on', ufMemAssistGet());
    if(prefResetBtn) prefResetBtn.textContent = prefResetArmed ? '再点一次确认重置' : '重置偏好';
  }catch(e){}
}

async function refreshModelStatus(){
  if(!pvAgreed() || cfgTest.disabled) return;
  cfgTest.disabled = true;
  try{
    modelState.modelStatus = await getModelStatus();
    modelState.modelStatusError = '';
  }catch(error){
    modelState.modelStatusError = friendlyError(error);
  }finally{
    cfgTest.disabled = false;
    paintCfg();
  }
}

export function mountSettings() {
  setEl = document.getElementById('settings');

  cfgDemo = document.getElementById('cfgDemo');

  cfgThink = document.getElementById('cfgThink');

  cfgPhone = document.getElementById('cfgPhone');

  cfgHours = document.getElementById('cfgHours');

  cfgState = document.getElementById('cfgState');

  cfgTest = document.getElementById('cfgTest');
}

export function mountSettingsControls() {
  /* 值班电话 / 值班时间。
     🔴 单独存，不混进 api 那一份配置里 —— 它不是模型相关的东西。
     🔴 也**不要** trim 到一半回写输入框：那会把光标顶到末尾。 */
  cfgPhone.addEventListener('input', function(){
    ufStore.set('tkPhone', String(this.value || '').trim());
  });;

  cfgHours.addEventListener('input', function(){
    ufStore.set('tkHours', String(this.value || '').trim());
  });;

  cfgWipe = document.getElementById('cfgWipe');

  cfgWipeHint = document.getElementById('cfgWipeHint');

  WIPE_HINT = cfgWipeHint ? cfgWipeHint.textContent : '';

  wipeArmed = 0;

  cfgWipe.addEventListener('click', function(){
    if(Date.now() > wipeArmed){
      /* 第一次点：只上膛 */
      wipeArmed = Date.now() + 5000;
      cfgWipe.classList.add('arm');
      cfgWipe.textContent = '再点一次就清空';
      if(cfgWipeHint) cfgWipeHint.textContent = '这不会撤销。5 秒内不再点，按钮会自己恢复。';
      setTimeout(function(){ if(wipeArmed && Date.now() >= wipeArmed) wipeDisarm(); }, 5100);
      return;
    }
    /* 第二次点（5 秒内）：真的清 */
    const n = ufWipeAll();
    if(n < 0){
      wipeDisarm();
      if(cfgWipeHint) cfgWipeHint.textContent = '这个浏览器不让页面读写本地存储，清不掉。';
      return;
    }
    location.reload();
  });;

  cfgDemo.addEventListener('click', function(){
    const c = getCfg();
    ufStore.set(UF_DEMO_KEY, !c.demo);
    paintCfg();
  });;

  cfgThink.addEventListener('click', function(){
    const c = getCfg();
    setCfg({ hideThink: !(c.hideThink !== false) });
    paintCfg();
  });;

  prefStateEl = document.getElementById('prefState');

  prefRedoBtn = document.getElementById('prefRedo');

  prefResetBtn = document.getElementById('prefReset');

  prefResetHint = document.getElementById('prefResetHint');

  memAssistSw = document.getElementById('memAssistSw');

  vaultOpenBtn = document.getElementById('vaultOpenBtn');

  prefResetArmed = false;

  prefResetTimer = null;

  if(prefRedoBtn) prefRedoBtn.addEventListener('click', function(){
    try{ if(typeof prefSurveyOpen === 'function') prefSurveyOpen(); }catch(e){}
  });;

  if(prefResetBtn) prefResetBtn.addEventListener('click', function(){
    if(!prefResetArmed){
      /* 两段式：第一次只是上膛，4 秒内再点一次才真清；不用系统对话框 */
      prefResetArmed = true;
      prefSettingsPaint();
      if(prefResetHint) prefResetHint.textContent = '再点一次「再点一次确认重置」才会真的清空；不动它，几秒后恢复。';
      clearTimeout(prefResetTimer);
      prefResetTimer = setTimeout(function(){
        prefResetArmed = false;
        prefSettingsPaint();
        if(prefResetHint) prefResetHint.textContent = UF_PREF_RESET_HINT;
      }, 4000);
      return;
    }
    clearTimeout(prefResetTimer);
    prefResetArmed = false;
    try{ ufPrefReset(); }catch(e){}
    if(prefResetHint) prefResetHint.textContent = '已重置。下次登录进来会重新请你做调查。';
    prefSettingsPaint();
  });;

  if(memAssistSw) memAssistSw.addEventListener('click', function(){
    try{ ufMemAssistSet(!ufMemAssistGet()); }catch(e){}
    prefSettingsPaint();
  });;

  if(vaultOpenBtn) vaultOpenBtn.addEventListener('click', function(){
    try{ if(typeof vaultOpen === 'function') vaultOpen(); }catch(e){}
  });;

  prefSettingsPaint();;

  cfgTest.addEventListener('click', refreshModelStatus);;

  paintCfg();;

  if(pvAgreed() && !getCfg().demo) void refreshModelStatus();;

  /* 导航栏「设置」→ 展开/收起设置面板。
     用 capture 阶段的 window 监听而不是给按钮直接绑 click ——
     按钮在 #nav 里，只有热区激活时才pointer-events:auto，
     挂在 window 上能保证任何情况下都收得到。 */
  listenToWindow('click', function(e){
    const t = e.target;
    const el = t && t.closest ? t.closest('.nbtn') : null;
    if(!el) return;
    const go = el.getAttribute('data-go');
    if(go === 'setting') toggleSettings();
    /* 🔴 每个板块各管一块内容：
       review  回顾     → 齿轮 + 情绪饼图
       memory  记忆     → 它记住的
       history 历史记录 → 统计 + 曲线 + 那时的你 + 写过的
       diary   手账     → 那一天的日记
       talk    找人聊   → 客服（AI / 人工）· 免费心理咨询 · 专业咨询
       relax   放松一下 → 呼吸引导（纯前端，离线可用） */
    else if(go === 'review' || go === 'memory' || go === 'history' || go === 'diary' || go === 'talk' || go === 'relax')
      toggleHistory(undefined, go);
  }, true);;
}
