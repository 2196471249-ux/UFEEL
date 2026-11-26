import { STORAGE_WRITE_ERROR, UF_PBKDF2_ITERS, ufAcctKind, ufAccts, ufAcctsSave, ufCopyGuest, ufDropAcct, ufEqHex, ufFindAcct, ufGuestHasData, ufHashPw, ufMeAcct, ufNewId, ufNormAcct, ufSalt, ufSignIn, ufSignOut } from '../storage';
import { listenToWindow } from './lifecycle';
import { cleanApi, getCfg } from './model.js';
import { inviteClose, inviteMarkSeen, ivEl, pblClose, pblEl, psEl, psSkip, vaultEscape } from './persona-ui.js';
import { ufCostOf, ufDayOf, ufEsc, ufLedger, ufLedgerSave, ufMoney, ufNum, ufPrices, ufPricesSave, ufWhen } from './usage.js';

let acEl;
let acBody;
let acBtns;
let acTipE;
let acTitleE;
let mgEl;
let mgBody;
let mgBtns;
let mgTipE;
let acView;
let acAv;
let acForm;
let acFileEl;
let acPending;
let acDelArmed;
let mgClrArmed;
let accountLifetime;
let avatarRead;

function acFormRead(){
  const g = function(id){ const el = document.getElementById(id); return el ? String(el.value == null ? '' : el.value) : null; };
  if(g('acName') != null) acForm.name = g('acName');
  if(g('acAcct') != null) acForm.acct = g('acAcct');
  if(g('acPw')   != null) acForm.pw   = g('acPw');
  if(g('acPw2')  != null) acForm.pw2  = g('acPw2');
}

function acFormClear(){ acForm = { name:'', acct:'', pw:'', pw2:'' }; }

function acSay(msg, bad){
  if(!acTipE) return;
  acTipE.textContent = msg || '';
  acTipE.classList.toggle('bad', !!bad);
}

function mgSay(msg, bad){
  if(!mgTipE) return;
  mgTipE.textContent = msg || '';
  mgTipE.classList.toggle('bad', !!bad);
}

function acBind(id, fn){
  const el = document.getElementById(id);
  if(el) el.addEventListener('click', fn);
}

/* 头像预览：没有图就显示昵称第一个字，不画占位小人（那是彩色图标的路子） */
function acPaintAv(){
  const el = document.getElementById('acAvImg');
  if(!el) return;
  if(acAv){ el.style.backgroundImage = 'url("' + acAv + '")'; el.textContent = ''; }
  else{
    el.style.backgroundImage = '';
    const n = (document.getElementById('acName') || {}).value || '';
    el.textContent = String(n).trim().charAt(0).toUpperCase() || '';
  }
}

function acPickAvatar(){
  if(!acFileEl){
    acFileEl = document.createElement('input');
    acFileEl.type = 'file';
    acFileEl.accept = 'image/*';
    acFileEl.style.position = 'fixed';
    acFileEl.style.left = '-9999px';
    acFileEl.style.top = '0';
    acFileEl.style.width = '1px';
    acFileEl.style.height = '1px';
    acFileEl.style.opacity = '0';
    acFileEl.setAttribute('aria-hidden', 'true');
    acFileEl.tabIndex = -1;
    document.body.appendChild(acFileEl);
  }
  const input = acFileEl;
  const signal = accountLifetime.signal;
  input.value = '';
  input.onchange = function(){
    const f = input.files?.[0];
    if(!f) return;
    const currentRead = {};
    avatarRead = currentRead;
    const isCurrentRead = () => !signal.aborted && avatarRead === currentRead;
    acSay('正在读这张图…');
    const fr = new FileReader();
    fr.onload = function(){
      if(!isCurrentRead()) return;
      const img = new Image();
      img.onload = function(){
        if(!isCurrentRead()) return;
        try{
          const S = 160;
          const cv = document.createElement('canvas');
          cv.width = S; cv.height = S;
          const g = cv.getContext('2d');
          const sw = img.naturalWidth || img.width;
          const sh = img.naturalHeight || img.height;
          const side = Math.min(sw, sh) || 1;
          g.drawImage(img, (sw - side) / 2, (sh - side) / 2, side, side, 0, 0, S, S);
          acAv = cv.toDataURL('image/jpeg', 0.82);
          acPaintAv();
          acSay('头像已选好（约 ' + Math.round(acAv.length / 1024) + ' KB）。还没保存 —— 要点下面的按钮才生效。');
        }catch(e){ acSay('这张图处理不了，换一张试试。', true); }
      };
      img.onerror = function(){
        if(isCurrentRead()) acSay('这不是能显示的图片，换一张试试。', true);
      };
      img.src = String(fr.result);
    };
    fr.onerror = function(){
      if(isCurrentRead()) acSay('读不到这个文件。', true);
    };
    fr.readAsDataURL(f);
  };
  try{ input.click(); }
  catch(e){ acSay('这个浏览器不让选文件。', true); }
}

function acClearAvatar(){
  avatarRead = null;
  acAv = '';
  acPaintAv();
}

/* ---------- 登录 / 注册表单 ---------- */
function acRenderForm(){
  if(acTitleE) acTitleE.textContent = '登录 / 注册';
  let h = '';
  h += '<p class="ac-note">这个账号只存在<b>这台设备的这个浏览器里</b>：换设备、换浏览器、或者清了浏览器数据，账号和你写的东西都不会跟着走。</p>';
  h += '<p class="ac-note">它不是服务器账号，所以<b>没有「找回密码」</b> —— 忘了只能重建一个。这不是偷懒，是没有服务器就做不到。</p>';
  h += '<div class="ac-av"><span class="av-img" id="acAvImg"></span>'
     + '<div class="ac-av-acts">'
     + '<button type="button" class="ac-mini" id="acAvPick">上传头像</button>'
     + '<button type="button" class="ac-mini" id="acAvClr">不用头像</button>'
     + '<span class="ac-hint">选本地图片，压成 160×160 后存在浏览器里</span>'
     + '</div></div>';
  h += '<label class="ac-row"><span class="ac-label">昵称</span>'
     + '<input class="ac-input" id="acName" type="text" autocomplete="off" spellcheck="false" '
     + 'value="' + ufEsc(acForm.name) + '" placeholder="想让它怎么称呼你"></label>';
  h += '<label class="ac-row"><span class="ac-label">账号（手机号或邮箱）</span>'
     + '<input class="ac-input" id="acAcct" type="text" autocomplete="off" spellcheck="false" '
     + 'value="' + ufEsc(acForm.acct) + '" placeholder="13800138000 或 you@example.com"></label>';
  h += '<label class="ac-row"><span class="ac-label">密码</span>'
     + '<input class="ac-input" id="acPw" type="password" autocomplete="new-password"'
     + ' placeholder="注册的话至少 6 位"></label>';
  h += '<label class="ac-row"><span class="ac-label">再输入一次密码（只有注册时才看这一栏）</span>'
     + '<input class="ac-input" id="acPw2" type="password" autocomplete="new-password"></label>';
  acBody.innerHTML = h;
  document.getElementById('acPw').value = acForm.pw;
  document.getElementById('acPw2').value = acForm.pw2;
  acBtns.innerHTML =
      '<button type="button" class="ac-btn" id="acGoLogin">登录</button>'
    + '<button type="button" class="ac-btn ghost" id="acGoReg">注册并进入</button>';

  acPaintAv();
  const nm = document.getElementById('acName');
  if(nm) nm.addEventListener('input', acPaintAv);
  ['acName', 'acAcct', 'acPw', 'acPw2'].forEach(function(id){
    const el = document.getElementById(id);
    if(el) el.addEventListener('input', acFormRead);
  });
  acBind('acAvPick', acPickAvatar);
  acBind('acAvClr', function(){ acClearAvatar(); acSay('已去掉头像。'); });
  acBind('acGoLogin', acDoLogin);
  acBind('acGoReg',   acDoReg);
}

function acValue(id){
  return String(document.getElementById(id)?.value || '');
}

async function acDoLogin(){
  if(acPending) return;
  const account = acValue('acAcct').trim();
  const password = acValue('acPw');
  if(!ufAcctKind(account)){
    acSay('账号要填手机号或邮箱，检查一下。', true);
    return;
  }
  const record = ufFindAcct(account);
  if(!record){
    acSay('这个账号还没注册过。想用它就点「注册并进入」。', true);
    return;
  }
  if(!password){
    acSay('密码没填。', true);
    return;
  }

  acPending = true;
  const signal = accountLifetime.signal;
  acSay('正在校验…');
  try{
    const hash = await ufHashPw(password, record.salt);
    if(signal.aborted) return;
    if(!ufEqHex(hash, record.hash)){
      acSay('密码不对。本地账号暂不支持找回密码。', true);
      return;
    }
    const current = ufFindAcct(account);
    if(current?.id !== record.id || current.hash !== record.hash){
      acSay('账号已在其他页面更新，请重新登录。', true);
      return;
    }
    if(!ufSignIn(record.id)) throw new Error(STORAGE_WRITE_ERROR);
    acFormClear();
  }catch(error){
    if(!signal.aborted) acSay('登录失败：' + error.message, true);
  }finally{
    if(!signal.aborted) acPending = false;
  }
}

async function acDoReg(){
  if(acPending) return;
  const name = acValue('acName').trim();
  const account = ufNormAcct(acValue('acAcct'));
  const password = acValue('acPw');
  const confirmation = acValue('acPw2');
  const avatar = acAv;
  const kind = ufAcctKind(account);
  if(!name){ acSay('给自己起个昵称吧。', true); return; }
  if(!kind){ acSay('账号要填手机号或邮箱。', true); return; }
  if(ufFindAcct(account)){ acSay('这个账号已经注册过了，点「登录」。', true); return; }
  if(password.length < 6){ acSay('密码至少 6 位。', true); return; }
  if(password !== confirmation){ acSay('两次输入的密码不一样。', true); return; }

  acPending = true;
  const signal = accountLifetime.signal;
  acSay('正在创建本地账号…');
  try{
    const salt = ufSalt();
    const hash = await ufHashPw(password, salt);
    if(signal.aborted) return;
    if(ufFindAcct(account)){
      acSay('这个账号已经注册过了，点「登录」。', true);
      return;
    }

    const id = ufNewId();
    const accounts = ufAccts();
    accounts[id] = {
      id, acct: account, kind, name, av: avatar, salt, hash, iters: UF_PBKDF2_ITERS, at: Date.now(),
    };
    ufAcctsSave(accounts);
    if(!ufSignIn(id)){
      acSay('账号已创建，但未能进入。' + STORAGE_WRITE_ERROR, true);
      return;
    }
    acFormClear();
  }catch(error){
    if(!signal.aborted) acSay('注册失败：' + error.message, true);
  }finally{
    if(!signal.aborted) acPending = false;
  }
}

/* ---------- 已登录 ---------- */
function acRenderMe(me){
  if(acTitleE) acTitleE.textContent = '我的账号';
  let h = '';
  h += '<div class="ac-me"><span class="av-img" id="acMeAv"></span><div>'
     + '<div class="ac-me-name">' + ufEsc(me.name) + '</div>'
     + '<div class="ac-me-sub">' + ufEsc(me.acct) + ' · 注册于 ' + ufDayOf(me.at || Date.now()) + '</div>'
     + '</div></div>';
  h += '<p class="ac-note">登录后写的东西存在<b>这个账号自己的地方</b>。登出后看到的是「未登录时写的那一份」，两边<b>互不相通</b>——这是分区，不是丢了。</p>';
  if(ufGuestHasData()){
    h += '<p class="ac-note">这台设备上还有未登录时写过的内容。想搬进来，去「账号管理」里点「把未登录时写的内容复制进来」。</p>';
  }
  acBody.innerHTML = h;
  const av = document.getElementById('acMeAv');
  if(av){
    if(me.av) av.style.backgroundImage = 'url("' + me.av + '")';
    else av.textContent = String(me.name || '?').trim().charAt(0).toUpperCase();
  }
  acBtns.innerHTML =
      '<button type="button" class="ac-btn" id="acEdit">修改资料</button>'
    + '<button type="button" class="ac-btn ghost" id="acToMg">账号管理</button>'
    + '<button type="button" class="ac-btn ghost" id="acSwitch">切换账号</button>'
    + '<button type="button" class="ac-btn ghost" id="acOut">登出</button>';
  acBind('acEdit',   function(){ acView = 'edit'; acAv = (me.av || ''); acRender(); });
  acBind('acToMg',   function(){ acClose(); mgOpen(); });
  acBind('acSwitch', acDoSignOut);
  acBind('acOut', acDoSignOut);
}

/* ---------- 修改资料 ---------- */
function acRenderEdit(me){
  if(acTitleE) acTitleE.textContent = '修改资料';
  let h = '';
  h += '<div class="ac-av"><span class="av-img" id="acAvImg"></span>'
     + '<div class="ac-av-acts">'
     + '<button type="button" class="ac-mini" id="acAvPick">换个头像</button>'
     + '<button type="button" class="ac-mini" id="acAvClr">不用头像</button>'
     + '<span class="ac-hint">改完要点「保存」才生效</span>'
     + '</div></div>';
  h += '<label class="ac-row"><span class="ac-label">昵称</span>'
     + '<input class="ac-input" id="acName" type="text" autocomplete="off" spellcheck="false" value="' + ufEsc(me.name) + '"></label>';
  h += '<label class="ac-row"><span class="ac-label">账号（手机号或邮箱）</span>'
     + '<input class="ac-input" id="acAcct" type="text" autocomplete="off" spellcheck="false" value="' + ufEsc(me.acct) + '"></label>';
  h += '<p class="ac-note">改账号名不会搬动已经写过的内容 —— 它还是这个账号的。新旧密码都留空就只改昵称和头像。</p>';
  h += '<label class="ac-row"><span class="ac-label">原密码（改密码时才填）</span>'
     + '<input class="ac-input" id="acOldPw" type="password" autocomplete="current-password"></label>';
  h += '<label class="ac-row"><span class="ac-label">新密码</span>'
     + '<input class="ac-input" id="acPw" type="password" autocomplete="new-password" placeholder="至少 6 位"></label>';
  h += '<label class="ac-row"><span class="ac-label">再输入一次新密码</span>'
     + '<input class="ac-input" id="acPw2" type="password" autocomplete="new-password"></label>';
  acBody.innerHTML = h;
  acBtns.innerHTML =
      '<button type="button" class="ac-btn" id="acSave">保存</button>'
    + '<button type="button" class="ac-btn ghost" id="acCancel">取消</button>'
    + '<button type="button" class="ac-btn ghost" id="acDel">删除这个账号</button>';
  acPaintAv();
  const nm = document.getElementById('acName');
  if(nm) nm.addEventListener('input', acPaintAv);
  acBind('acAvPick', acPickAvatar);
  acBind('acAvClr', acClearAvatar);
  acBind('acCancel', function(){ acView = 'me'; acClearAvatar(); acRender(); });
  acBind('acSave', acDoSave);
  acBind('acDel', acDoDel);
}

function acDoSignOut(){
  if(acPending) return;
  if(!ufSignOut()) acSay(STORAGE_WRITE_ERROR, true);
}

async function acDoSave(){
  if(acPending) return;
  const account = ufMeAcct();
  if(!account) return;
  const name = acValue('acName').trim();
  const newAccount = ufNormAcct(acValue('acAcct'));
  const currentPassword = acValue('acOldPw');
  const password = acValue('acPw');
  const confirmation = acValue('acPw2');
  const avatar = acAv;
  const kind = ufAcctKind(newAccount);
  const changingPassword = Boolean(currentPassword || password || confirmation);
  if(!name){ acSay('昵称不能空着。', true); return; }
  if(!kind){ acSay('账号要填手机号或邮箱。', true); return; }
  if(changingPassword){
    if(!currentPassword){ acSay('要改密码，得先填原密码。', true); return; }
    if(password.length < 6){ acSay('新密码至少 6 位。', true); return; }
    if(password !== confirmation){ acSay('两次输入的新密码不一样。', true); return; }
  }

  acPending = true;
  const signal = accountLifetime.signal;
  acSay(changingPassword ? '正在改密码…' : '正在保存…');
  try{
    let salt = account.salt;
    let hash = account.hash;
    if(changingPassword){
      const currentHash = await ufHashPw(currentPassword, salt);
      if(signal.aborted) return;
      if(!ufEqHex(currentHash, hash)){
        acSay('原密码不对。', true);
        return;
      }
      salt = ufSalt();
      hash = await ufHashPw(password, salt);
      if(signal.aborted) return;
    }

    const accounts = ufAccts();
    const current = accounts[account.id];
    if(!current || current.hash !== account.hash || current.acct !== account.acct){
      acSay('账号已在其他页面更新，请重新打开资料。', true);
      return;
    }
    const duplicate = ufFindAcct(newAccount);
    if(duplicate && duplicate.id !== account.id){
      acSay('这个账号名已经被用了。', true);
      return;
    }
    accounts[account.id] = {
      ...current, name, acct: newAccount, kind, av: avatar, salt, hash, iters: UF_PBKDF2_ITERS,
    };
    ufAcctsSave(accounts);
    acView = 'me';
    acClearAvatar();
    acRender();
    ufPaintNavAcct();
    acSay('已保存。');
  }catch(error){
    if(!signal.aborted) acSay('保存失败：' + error.message, true);
  }finally{
    if(!signal.aborted) acPending = false;
  }
}

function acDoDel(){
  if(acPending) return;
  const account = ufMeAcct();
  if(!account) return;
  const now = Date.now();
  if(now - acDelArmed > 5000){
    acDelArmed = now;
    acSay('真的要删？这会删掉「' + account.name + '」这个账号和它名下的全部内容。5 秒内再点一次确认。', true);
    return;
  }

  acDelArmed = 0;
  try{
    ufDropAcct(account.id);
    location.reload();
  }catch(error){
    acSay('删除失败：' + error.message, true);
  }
}

function acRender(){
  const me = ufMeAcct();
  if(!me && (acView === 'me' || acView === 'edit')) acView = 'login';
  if(me && (acView === 'login' || acView === 'reg')) acView = 'me';
  if(acView === 'me' || acView === 'edit'){ if(me) (acView === 'me' ? acRenderMe : acRenderEdit)(me); }
  else acRenderForm();
  if(!acTipE.textContent) acSay('');
}

/* 🔴 两个面板互斥：登录 52 压着管理 51，
   管理开着时点「登录/注册」会把登录盖在下面看不见 —— 实测踩到过。
   各开各的之前先关掉另一个。 */
export function acOpen(){ if(mgEl) mgEl.hidden = true; acRender(); acSay(''); if(acEl) acEl.hidden = false; }

function acClose(){ if(acEl) acEl.hidden = true; }

function mgOpen(){ if(acEl) acEl.hidden = true; mgRender(); mgSay(''); if(mgEl) mgEl.hidden = false; }

function mgClose(){ if(mgEl) mgEl.hidden = true; }

/* ============================================================
   账号管理：用量账本 + 单价表
   ============================================================ */
function mgRender(){
  const me = ufMeAcct();
  const L = ufLedger();
  const P = ufPrices();
  const tot = L.tot;

  const byM = {}, byD = {}, cost = {};
  let noPrice = 0;
  for(let i = 0; i < L.items.length; i++){
    const it = L.items[i];
    const pr = P[it.m];
    let g = byM[it.m];
    if(!g) g = byM[it.m] = { n:0, p:0, c:0, unk:0, cost:null, cur:'', np:0 };
    g.n++;
    if(it.p != null) g.p += it.p;
    if(it.c != null) g.c += it.c;
    if(it.p == null && it.c == null) g.unk++;
    const v = ufCostOf(it, pr);
    if(v != null){
      const cur = (pr && pr.cur) || 'CNY';
      cost[cur] = (cost[cur] || 0) + v;
      g.cost = (g.cost || 0) + v;
      g.cur = cur;
    }else if(it.p != null || it.c != null){
      g.np++; noPrice++;
    }
    const d = ufDayOf(it.t);
    let e = byD[d];
    if(!e) e = byD[d] = { n:0, p:0, c:0 };
    e.n++;
    if(it.p != null) e.p += it.p;
    if(it.c != null) e.c += it.c;
  }
  const models = Object.keys(byM).sort(function(a, b){ return byM[b].n - byM[a].n; });
  const days = Object.keys(byD).sort().reverse().slice(0, 14);

  let h = '';
  if(me){
    h += '<div class="ac-me"><span class="av-img sm" id="mgAv"></span><div>'
       + '<div class="ac-me-name">' + ufEsc(me.name) + '</div>'
       + '<div class="ac-me-sub">' + ufEsc(me.acct) + '</div></div></div>';
  }else{
    h += '<p class="ac-note">现在<b>没有登录</b>，下面这些是「未登录时」这台设备上的用量。登录后会看到那个账号自己的账本 —— 两份是分开的。</p>';
  }

  /* 概览 */
  h += '<div class="usg-grid">';
  h += '<div class="usg-cell"><div class="usg-num">' + ufNum(tot.n) + '</div><div class="usg-cap">调用次数</div></div>';
  h += '<div class="usg-cell"><div class="usg-num">' + ufNum(tot.ok) + '</div><div class="usg-cap">成功</div></div>';
  h += '<div class="usg-cell"><div class="usg-num">' + ufNum(tot.fail) + '</div><div class="usg-cap">失败</div></div>';
  h += '<div class="usg-cell"><div class="usg-num">' + ufNum(tot.p) + '</div><div class="usg-cap">输入 token</div></div>';
  h += '<div class="usg-cell"><div class="usg-num">' + ufNum(tot.c) + '</div><div class="usg-cap">输出 token</div></div>';
  h += '<div class="usg-cell"><div class="usg-num">' + ufNum(tot.p + tot.c) + '</div><div class="usg-cap">合计 token</div></div>';
  h += '</div>';

  /* 钱：只显示有单价的那些。一行一个币种，不混着加。 */
  const curs = Object.keys(cost);
  if(curs.length){
    h += '<div class="usg-grid">';
    for(let i = 0; i < curs.length; i++){
      h += '<div class="usg-cell"><div class="usg-num">' + ufMoney(cost[curs[i]], curs[i]) + '</div>'
         + '<div class="usg-cap">估算花费（' + curs[i] + '）</div></div>';
    }
    h += '</div>';
  }else{
    h += '<div class="usg-empty">估算花费：还没有能算的 —— 要么没填单价，要么服务没返回用量。下面「单价表」里填一个就有。</div>';
  }
  if(noPrice){
    h += '<div class="usg-warn">有 <b>' + ufNum(noPrice) + '</b> 次调用没算进花费：这些要么没设单价，要么服务只返回了一半用量。它们没有消失 —— 明细里看得到，只是没被算成钱。</div>';
  }
  if(tot.unk){
    h += '<div class="usg-warn">有 <b>' + ufNum(tot.unk) + '</b> 次调用，服务端<b>没有返回 usage 字段</b>（有的网关确实不给）。这几笔 token 数未知，合计里没有它们，页面也不会替它估算。</div>';
  }

  /* 单价表 */
  h += '<div class="usg-sec"><div class="usg-h">单价表（你自己填，每 100 万 token）</div>';
  h += '<p class="ac-note">各家价格随时会调，还有缓存折扣、时段折扣、套餐，<b>页面拿不到你的真实账单</b>。所以钱只能按你这里填的单价估算 —— 不填就不显示金额，绝不替你猜一个价。</p>';
  h += '<div class="pr-tbl">';
  h += '<div class="pr-tr pr-th"><span>模型</span><span>输入</span><span>输出</span><span>币种</span><span></span></div>';
  const pk = Object.keys(P).sort();
  if(!pk.length){
    h += '<div class="usg-empty" style="padding:10px 12px">还没填过单价。</div>';
  }
  for(let i = 0; i < pk.length; i++){
    const pr = P[pk[i]];
    h += '<div class="pr-tr" data-m="' + ufEsc(pk[i]) + '">'
       + '<span class="pr-m" title="' + ufEsc(pk[i]) + '">' + ufEsc(pk[i]) + '</span>'
       + '<input class="pr-in" data-f="i" type="number" step="any" min="0" value="' + (pr.i == null ? '' : pr.i) + '">'
       + '<input class="pr-in" data-f="o" type="number" step="any" min="0" value="' + (pr.o == null ? '' : pr.o) + '">'
       + '<select class="pr-cur" data-f="cur">'
       + '<option value="CNY"' + (pr.cur === 'USD' ? '' : ' selected') + '>CNY</option>'
       + '<option value="USD"' + (pr.cur === 'USD' ? ' selected' : '') + '>USD</option>'
       + '</select>'
       + '<button type="button" class="pr-del" data-del="1">删</button>'
       + '</div>';
  }
  h += '<div class="pr-tr">'
     + '<input class="pr-in" id="prNewM" type="text" placeholder="模型名，如 deepseek-v4-flash" spellcheck="false">'
     + '<input class="pr-in" id="prNewI" type="number" step="any" min="0" placeholder="输入">'
     + '<input class="pr-in" id="prNewO" type="number" step="any" min="0" placeholder="输出">'
     + '<select class="pr-cur" id="prNewC"><option value="CNY">CNY</option><option value="USD">USD</option></select>'
     + '<button type="button" class="pr-del" id="prAdd">加</button>'
     + '</div>';
  h += '</div>';
  h += '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">'
     + '<button type="button" class="ac-mini" id="prFill">填入当前模型</button>'
     + '<span class="ac-hint">价格以各家官网为准，改了以后点「保存单价」</span></div>';
  h += '</div>';

  /* 按模型 */
  h += '<div class="usg-sec"><div class="usg-h">按模型</div>';
  if(!models.length){
    h += '<div class="usg-empty">还没有记录。发一次消息，或者让页面生成一次日记，这里就有数了。</div>';
  }else{
    h += '<table class="usg-tbl"><thead><tr><th>模型</th><th class="usg-td-r">次数</th>'
       + '<th class="usg-td-r">输入</th><th class="usg-td-r">输出</th><th class="usg-td-r">估算</th></tr></thead><tbody>';
    for(let i = 0; i < models.length; i++){
      const g = byM[models[i]];
      h += '<tr><td class="mono">' + ufEsc(models[i]) + '</td>'
         + '<td class="usg-td-r">' + ufNum(g.n) + '</td>'
         + '<td class="usg-td-r">' + ufNum(g.p) + '</td>'
         + '<td class="usg-td-r">' + ufNum(g.c) + '</td>'
         + '<td class="usg-td-r">' + (g.cost == null ? '<span class="usg-none">未设单价</span>' : ufMoney(g.cost, g.cur || 'CNY')) + '</td></tr>';
    }
    h += '</tbody></table>';
  }
  h += '</div>';

  /* 按日 */
  h += '<div class="usg-sec"><div class="usg-h">按天（最近 14 天）</div>';
  if(!days.length){
    h += '<div class="usg-empty">还没有记录。</div>';
  }else{
    h += '<table class="usg-tbl"><thead><tr><th>日期</th><th class="usg-td-r">次数</th>'
       + '<th class="usg-td-r">输入</th><th class="usg-td-r">输出</th></tr></thead><tbody>';
    for(let i = 0; i < days.length; i++){
      const e = byD[days[i]];
      h += '<tr><td>' + days[i] + '</td><td class="usg-td-r">' + ufNum(e.n) + '</td>'
         + '<td class="usg-td-r">' + ufNum(e.p) + '</td><td class="usg-td-r">' + ufNum(e.c) + '</td></tr>';
    }
    h += '</tbody></table>';
  }
  h += '</div>';

  /* 明细 */
  h += '<div class="usg-sec"><div class="usg-h">明细（最近 100 条' + (L.items.length > 100 ? '，共 ' + ufNum(L.items.length) + ' 条' : '') + '）</div>';
  if(!L.items.length){
    h += '<div class="usg-empty">空的。</div>';
  }else{
    h += '<table class="usg-tbl"><thead><tr><th>时间</th><th>模型</th><th class="usg-td-r">输入</th>'
       + '<th class="usg-td-r">输出</th><th>结果</th></tr></thead><tbody>';
    const st = Math.max(0, L.items.length - 100);
    for(let i = L.items.length - 1; i >= st; i--){
      const it = L.items[i];
      h += '<tr><td class="mono">' + ufWhen(it.t) + '</td>'
         + '<td class="mono">' + ufEsc(it.m) + '</td>'
         + '<td class="usg-td-r">' + (it.p == null ? '<span class="usg-none">—</span>' : ufNum(it.p)) + '</td>'
         + '<td class="usg-td-r">' + (it.c == null ? '<span class="usg-none">—</span>' : ufNum(it.c)) + '</td>'
         + '<td>' + (it.ok ? '成功' : '<span title="' + ufEsc(it.e) + '">失败 · ' + ufEsc(String(it.e || '').slice(0, 22)) + '</span>') + '</td></tr>';
    }
    h += '</tbody></table>';
  }
  h += '</div>';

  /* 这些数字是怎么来的 */
  h += '<div class="usg-sec"><div class="usg-h">这些数字是怎么来的</div><div class="usg-warn"><ol class="usg-ol">'
     + '<li><b>token 数是实测的</b>：直接读服务端返回的 <span class="mono">usage</span> 字段，一个不多一个不少。</li>'
     + '<li><b>钱是估算的</b>：token × 你填的单价。真实账单可能有缓存折扣、套餐、充值优惠，页面拿不到，所以只能叫估算。</li>'
     + '<li><b>没返回用量的不算数</b>：有些网关不给 usage。那几笔界面上单独报出来，不会按字数估一个数填进去。</li>'
     + '<li><b>演示模式一笔都不记</b> —— 它压根没发请求。</li>'
     + '<li>明细只留最近 2000 条，但累计量单独累加，不会因清理明细而变少。</li>'
     + '</ol></div></div>';

  mgBody.innerHTML = h;
  const av = document.getElementById('mgAv');
  if(av && me){
    if(me.av) av.style.backgroundImage = 'url("' + me.av + '")';
    else av.textContent = String(me.name || '?').trim().charAt(0).toUpperCase();
  }

  /* 按钮 */
  let b = '';
  b += '<button type="button" class="ac-btn" id="mgSavePr">保存单价</button>';
  b += '<button type="button" class="ac-btn ghost" id="mgCsv">导出 CSV</button>';
  b += '<button type="button" class="ac-btn ghost" id="mgJson">导出 JSON</button>';
  if(me){
    b += '<button type="button" class="ac-btn ghost" id="mgCopy">把未登录时写的内容复制进来</button>';
    b += '<button type="button" class="ac-btn ghost" id="mgAcct">账号</button>';
  }else{
    b += '<button type="button" class="ac-btn ghost" id="mgLogin">去登录 / 注册</button>';
  }
  b += '<button type="button" class="ac-btn ghost" id="mgClr">清空账本</button>';
  mgBtns.innerHTML = b;

  /* 单价表绑定 */
  const rows = mgBody.querySelectorAll('.pr-tr[data-m]');
  for(let i = 0; i < rows.length; i++){
    (function(row){
      const m = row.getAttribute('data-m');
      const ins = row.querySelectorAll('[data-f]');
      for(let j = 0; j < ins.length; j++){
        ins[j].addEventListener('change', function(){ mgPriceEdit(m, ins[j].getAttribute('data-f'), ins[j].value); });
      }
      const del = row.querySelector('[data-del]');
      if(del) del.addEventListener('click', function(){ mgPriceDel(m); });
    })(rows[i]);
  }
  acBind('prFill', function(){
    const c = getCfg();
    const el = document.getElementById('prNewM');
    if(el) el.value = cleanApi(c.model) || '';
  });
  acBind('prAdd', mgPriceAdd);
  acBind('mgSavePr', function(){ mgSay('单价已保存。'); });
  acBind('mgCsv',  function(){ mgExport('csv'); });
  acBind('mgJson', function(){ mgExport('json'); });
  acBind('mgClr',  mgClear);
  acBind('mgLogin', function(){ mgClose(); acOpen(); });
  acBind('mgAcct',  function(){ mgClose(); acOpen(); });
  acBind('mgCopy',  mgCopy);
}

/* 单价改动即时落盘 —— 不要求点「保存单价」也能生效；
   那个按钮只是给个「我改完了」的确认感。 */
function mgPriceEdit(m, f, v){
  const P = ufPrices();
  const pr = P[m] || (P[m] = { i:null, o:null, cur:'CNY', at:Date.now() });
  if(f === 'cur') pr.cur = (v === 'USD' ? 'USD' : 'CNY');
  else{
    const n = parseFloat(v);
    pr[f] = (v === '' || !isFinite(n)) ? null : n;
  }
  pr.at = Date.now();
  ufPricesSave(P);
  mgSay('已改「' + m + '」的单价。');
}

function mgPriceAdd(){
  const mEl = document.getElementById('prNewM');
  const iEl = document.getElementById('prNewI');
  const oEl = document.getElementById('prNewO');
  const cEl = document.getElementById('prNewC');
  const m = String((mEl && mEl.value) || '').trim();
  if(!m){ mgSay('先填模型名。', true); return; }
  const i = parseFloat((iEl && iEl.value) || '');
  const o = parseFloat((oEl && oEl.value) || '');
  if(!isFinite(i) && !isFinite(o)){ mgSay('输入或输出单价至少填一个。', true); return; }
  const P = ufPrices();
  P[m] = { i:isFinite(i) ? i : null, o:isFinite(o) ? o : null,
           cur:(cEl && cEl.value === 'USD') ? 'USD' : 'CNY', at:Date.now() };
  ufPricesSave(P);
  mgRender();
  mgSay('已加上「' + m + '」。金额是按你填的价估算的，不是账单。');
}

function mgPriceDel(m){
  const P = ufPrices();
  if(!P[m]) return;
  delete P[m];
  ufPricesSave(P);
  mgRender();
  mgSay('已删掉「' + m + '」的单价。');
}

function mgClear(){
  const now = Date.now();
  if(now - mgClrArmed > 5000){
    mgClrArmed = now;
    mgSay('真的要清空这本账？token 累计和明细都会归零，已经花掉的钱不会回来。5 秒内再点一次确认。', true);
    return;
  }
  mgClrArmed = 0;
  ufLedgerSave({ tot:{ n:0, ok:0, fail:0, p:0, c:0, unk:0 }, items:[] });
  mgRender();
  mgSay('账本已清空。');
}

function mgCopy(){
  const n = ufCopyGuest();
  mgSay(n ? ('已复制 ' + n + ' 份内容进来。原来那份还留着，没删 —— 想清掉去设置里的「清空数据」。')
           : '没有可复制的：要么你已经复制过了，要么目标里已经有内容（不会覆盖）。');
}

function mgExport(kind){
  const L = ufLedger();
  let txt, name, mime, bom;
  if(kind === 'csv'){
    const rows = [['时间', '模型', '输入token', '输出token', '结果', '备注']];
    for(let i = 0; i < L.items.length; i++){
      const it = L.items[i];
      rows.push([ufWhen(it.t), it.m, it.p == null ? '' : it.p, it.c == null ? '' : it.c,
                 it.ok ? '成功' : '失败', it.e || '']);
    }
    txt = rows.map(function(r){
      return r.map(function(x){ return '"' + String(x).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n');
    name = 'ufeel-usage.csv'; mime = 'text/csv;charset=utf-8'; bom = '\ufeff';
  }else{
    txt = JSON.stringify({ at:Date.now(), account:(ufMeAcct() || {}).acct || '',
                           prices:ufPrices(), tot:L.tot, items:L.items }, null, 2);
    name = 'ufeel-usage.json'; mime = 'application/json'; bom = '';
  }
  try{
    const blob = new Blob([bom + txt], { type:mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); if(a.parentNode) a.parentNode.removeChild(a); }, 600);
    mgSay('已导出 ' + name);
  }catch(e){ mgSay('导出失败：' + (e && e.message ? e.message : e), true); }
}

/* 导航栏那一栏：登录后显示昵称，没登录显示「登录/注册」 */
function ufPaintNavAcct(){
  const el = document.getElementById('navAcctTxt');
  if(!el) return;
  const me = ufMeAcct();
  el.textContent = me ? (String(me.name || '').trim() || '我的账号') : '登录/注册';
}

export function mountAccounts() {
  const lifecycle = new AbortController();
  accountLifetime = lifecycle;
  const listenerOptions = { signal: lifecycle.signal };
  acEl = document.getElementById('acct');
  acBody = document.getElementById('acBody');
  acBtns = document.getElementById('acBtns');
  acTipE = document.getElementById('acTip');
  acTitleE = document.getElementById('acTitle');
  mgEl = document.getElementById('mgmt');
  mgBody = document.getElementById('mgBody');
  mgBtns = document.getElementById('mgBtns');
  mgTipE = document.getElementById('mgTip');
  acView = 'login';
  acAv = '';
  acFormClear();
  acFileEl = null;
  avatarRead = null;
  acPending = false;
  acDelArmed = 0;
  mgClrArmed = 0;

  document.getElementById('acX')?.addEventListener('click', acClose, listenerOptions);
  document.getElementById('mgX')?.addEventListener('click', mgClose, listenerOptions);

  listenToWindow('click', function(e){
    const t = e.target;
    const el = t && t.closest ? t.closest('.nbtn') : null;
    if(!el) return;
    const go = el.getAttribute('data-go');
    if(go === 'acct') acOpen();
    else if(go === 'mgmt') mgOpen();
  }, true);

  listenToWindow('keydown', function(e){
    if(e.key !== 'Escape') return;
    if(acEl && !acEl.hidden) acClose();
    else if(mgEl && !mgEl.hidden) mgClose();
    else if(psEl && !psEl.hidden) psSkip();
    else if(ivEl && !ivEl.hidden){ inviteMarkSeen(); inviteClose(); }
    else if(pblEl && !pblEl.hidden) pblClose();
    else if(typeof vaultEscape === 'function') vaultEscape();
  });

  ufPaintNavAcct();
  return () => {
    lifecycle.abort();
    if(accountLifetime !== lifecycle) return;
    avatarRead = null;
    acFileEl?.remove();
    acFileEl = null;
    acFormClear();
    acAv = '';
    acBody?.replaceChildren();
    acBtns?.replaceChildren();
    mgBody?.replaceChildren();
    mgBtns?.replaceChildren();
    acClose();
    mgClose();
  };
}
