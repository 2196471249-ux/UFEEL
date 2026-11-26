import { ufStore } from '../storage';
import { ufMaybeInvite, ufMaybeSurvey } from './persona-ui.js';

const UF_PRIVACY_V = '2026-11-26';
const UF_PRIVACY_KEY = 'privacy';
let pvEl;
let pvCheck;
let pvYes;
let pvNo;
let pvTip;
let pvBody;
let pvWhen;
let pvView;
let pvBack;
let pvVer;

export function pvAgreed(){
  const a = ufStore.get(UF_PRIVACY_KEY, null);
  return !!(a && a.v === UF_PRIVACY_V);
}

function pvSetCheck(on){
  pvCheck.classList.toggle('on', !!on);
  pvCheck.setAttribute('aria-checked', on ? 'true' : 'false');
  pvYes.disabled = !on;
}

export function pvOpen(){
  pvEl.hidden = false;
  pvSetCheck(false);
  pvTip.textContent = '';
  if(pvBody) pvBody.scrollTop = 0;
}

/* 设置里那行小字：把「什么时候同意的 / 还没同意」说清楚，
   别让用户猜自己现在处于什么状态。 */
function pvPaintWhen(){
  if(!pvWhen) return;
  const a = ufStore.get(UF_PRIVACY_KEY, null);
  if(a && a.v === UF_PRIVACY_V && a.t){
    const d = new Date(a.t);
    const s = isNaN(d.getTime()) ? '' :
      (d.getFullYear() + '-' + ('0'+(d.getMonth()+1)).slice(-2) + '-' + ('0'+d.getDate()).slice(-2) +
       ' ' + ('0'+d.getHours()).slice(-2) + ':' + ('0'+d.getMinutes()).slice(-2));
    pvWhen.textContent = '已于 ' + s + ' 同意 · 版本 ' + a.v;
  }else{
    pvWhen.textContent = '尚未同意 —— 下次打开会重新询问。';
  }
}

export function mountPrivacy() {
  pvEl = document.getElementById('pv');

  pvCheck = document.getElementById('pvCheck');

  pvYes = document.getElementById('pvYes');

  pvNo = document.getElementById('pvNo');

  pvTip = document.getElementById('pvTip');

  pvBody = document.getElementById('pvBody');

  pvWhen = document.getElementById('pvWhen');

  pvView = document.getElementById('pvView');

  pvBack = document.getElementById('pvBack');

  pvVer = document.getElementById('pvVer');

  document.getElementById('pvTitle').textContent = 'UFEEL 用户隐私说明';;

  if(pvVer) pvVer.textContent = '版本 ' + UF_PRIVACY_V + ' · 请完整阅读后再勾选';;

  pvCheck.addEventListener('click', function(){ pvSetCheck(!pvCheck.classList.contains('on')); });;

  pvCheck.addEventListener('keydown', function(e){
    if(e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); pvSetCheck(!pvCheck.classList.contains('on')); }
  });;

  pvYes.addEventListener('click', function(){
    if(!pvCheck.classList.contains('on')) return;
    if (!ufStore.set(UF_PRIVACY_KEY, { v: UF_PRIVACY_V, t: Date.now() })) { pvTip.textContent = '浏览器未能保存同意记录。请检查存储权限后重试。'; return; }
    pvEl.hidden = true;
    pvPaintWhen();
    /* 隐私刚同意：登录用户弹偏好调查，游客弹一次登录邀请（互斥，函数内自判） */
    ufMaybeSurvey();
    ufMaybeInvite();
  });;

  /* 不同意：不关弹窗、不写任何东西，只把后果说清楚。
     不能让「不同意」变成一个没人看得懂的死局。 */
  pvNo.addEventListener('click', function(){
    pvTip.textContent = '没关系的。在你同意之前，UFEEL 不会保存你写的任何内容，也不会向任何服务发送请求。想用了，随时刷新这个页面。';
  });;

  if(pvView) pvView.addEventListener('click', function(){ pvOpen(); });;

  if(pvBack) pvBack.addEventListener('click', function(){
    if (!ufStore.set(UF_PRIVACY_KEY, null)) { pvTip.textContent = '浏览器未能保存这次操作，请检查存储权限后重试。'; return; }
    pvPaintWhen();
    pvOpen();
    pvTip.textContent = '已撤回同意。重新勾选后即可继续使用。';
  });;

  pvPaintWhen();;

  /* 启动：没同意过就先问；同意过的，登录用户补做偏好调查，游客收一次登录邀请。
     两个函数各自带身份/状态判断与 try 兜底，不会同时打架。 */
  if(!pvAgreed()){
    pvOpen();
  }else{
    ufMaybeSurvey();
    ufMaybeInvite();
  };
}
