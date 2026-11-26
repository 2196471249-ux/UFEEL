import { cancelFrame, requestFrame } from './lifecycle';
import { renderHistory } from './panels.js';

export const relaxState = {};
const UF_BREATH = [
  { id:'478', k:'4-7-8 · 安抚', m:'吸 4 · 停 7 · 呼 8',
    d:'心慌、发紧、睡不着的时候。呼气比吸气长，压得住。',
    ph:[ {k:'in',s:4}, {k:'hold',s:7}, {k:'out',s:8} ] },
  { id:'box', k:'箱式 · 稳住', m:'吸 4 · 停 4 · 呼 4 · 停 4',
    d:'要专注、要撑住、或者进会场之前。四段一样长，最好记。',
    ph:[ {k:'in',s:4}, {k:'hold',s:4}, {k:'out',s:4}, {k:'hold',s:4} ] },
  { id:'46',  k:'舒缓 · 随时', m:'吸 4 · 呼 6',
    d:'中间不憋气，最容易。什么时候都能做。',
    ph:[ {k:'in',s:4}, {k:'out',s:6} ] }
];
const RX_MIN = 0.68;
const RX_MAX = 1.0;
const RX_PH = { in:'吸气', hold:'屏住', out:'呼气' };
let rxOn;
let rxRaf;
let rxT;
let rxLast;
export let rxRound;

/* 上次做了几轮 —— 回选节奏页时说一句 */
function rxModeOf(){
  for(let i = 0; i < UF_BREATH.length; i++) if(UF_BREATH[i].id === relaxState.rxMode) return UF_BREATH[i];
  return UF_BREATH[0];
}

/* 每个阶段**结束时**的目标缩放。hold 沿用上一个阶段的终值 ——
   所以 4-7-8 的「停 7」停在最大处，箱式最后那一段停在最小处。 */
function rxTargets(m){
  let v = RX_MIN; const out = [];
  for(let i = 0; i < m.ph.length; i++){
    if(m.ph[i].k === 'in') v = RX_MAX;
    else if(m.ph[i].k === 'out') v = RX_MIN;
    out.push(v);
  }
  return out;
}

function rxEsc(s){
  return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){
    return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c];
  });
}

function rxNow(){
  return (window.performance && performance.now) ? performance.now() : Date.now();
}

/* 缓入缓出 —— 呼吸的两端本来就是慢的，
   用直线的话吸气开头会「弹」一下，跟着会很难受。 */
function rxEase(p){ return p < .5 ? 2*p*p : 1 - Math.pow(-2*p + 2, 2)/2; }

export function rxStop(){
  if(rxRaf){ cancelFrame(rxRaf); rxRaf = 0; }
  rxOn = false;
}

export function rxStart(){
  rxStop();
  rxOn = true; rxRound = 1; relaxState.rxDone = 0; rxT = 0; rxLast = 0;
  renderHistory();          /* 🔴 先把练习页的 DOM 建出来，再起 rAF */
  rxTick();
}

function rxTick(now){
  /* 🔴 每帧重查，不缓存节点引用 —— 面板随时可能被 renderHistory 整块重建
     （提交一句话、切板块），缓存下来的会是已经 detached 的旧节点。 */
  const ball = document.getElementById('rxBall');
  const phEl = document.getElementById('rxPh');
  const scEl = document.getElementById('rxSc');
  const rdEl = document.getElementById('rxRound');
  /* 切走板块或收起面板后节点就没了 —— 停掉，别在后台空转烧 CPU */
  if(!ball || !phEl || !scEl){ rxRaf = 0; return; }

  /* 🔴🔴 进度用「逐帧增量累加」，不用「现在 − 起点」。
     标签页切到后台时浏览器会**暂停 rAF**，回来时两者的差可能是好几分钟，
     一帧之内轮数就会暴涨几十轮，圆环也会瞬移。
     这里每帧最多只认 120ms：掉帧时是平滑的，切回来也只多走一小步。 */
  const tNow = (typeof now === 'number') ? now : rxNow();
  if(!rxLast) rxLast = tNow;
  rxT += Math.min(tNow - rxLast, 120);
  rxLast = tNow;

  const m  = rxModeOf();
  const tg = rxTargets(m);
  let total = 0;
  for(let i = 0; i < m.ph.length; i++) total += m.ph[i].s * 1000;

  const done = Math.floor(rxT / total);
  rxRound = done + 1;
  const t  = rxT - done * total;

  let idx = m.ph.length - 1, prog = 1, acc = 0;
  for(let i = 0; i < m.ph.length; i++){
    if(t < acc + m.ph[i].s * 1000){ idx = i; prog = (t - acc) / (m.ph[i].s * 1000); break; }
    acc += m.ph[i].s * 1000;
  }
  const p    = m.ph[idx];
  const to   = tg[idx];
  const from = idx > 0 ? tg[idx-1] : RX_MIN;
  const s    = from + (to - from) * rxEase(prog);

  ball.style.transform = 'scale(' + s.toFixed(4) + ')';
  ball.style.opacity   = (0.72 + 0.28 * ((s - RX_MIN) / (RX_MAX - RX_MIN))).toFixed(3);
  phEl.textContent = RX_PH[p.k] || '';
  /* 倒数到 1 停住，不出现 0 —— 「0」会让人以为这一拍已经过去了 */
  scEl.textContent = String(Math.max(1, Math.ceil(p.s - prog * p.s)));
  rdEl.textContent = '第 ' + rxRound + ' 轮' +
    /* 4-7-8 的通行做法是新手一次不超过四轮，做多了会头晕。
       这里**不强制停**，只在到数时提一句。 */
    (rxRound >= 4 ? ' · 做够四轮就可以停了' : '');

  rxRaf = requestFrame(rxTick);
}

export function ufRelaxHTML(){
  if(!rxOn){
    let h = '';
    if(relaxState.rxDone){
      h += '<div class="rx-done">刚才做了 ' + relaxState.rxDone + ' 轮。' +
           (relaxState.rxDone >= 4 ? '做够四轮了，可以停了。' : '想的话，再接着练也行。') +
           /* 练完那几秒是最想说话的时候 —— 直接把入口放在这儿 */
           '<div class="rx-btns"><button class="rx-btn" data-rx="write">' +
           '写一句现在的感觉</button></div></div>';
    }
    h += '<div class="rx-lead">不用做对，跟着圆环就行：它涨你就吸，它落你就呼。\n' +
         '憋不住就自己呼掉，不用硬撑 —— 这东西没有做错这一说。</div>';
    h += '<div class="rx-cards">';
    for(let i = 0; i < UF_BREATH.length; i++){
      const b = UF_BREATH[i];
      h += '<button class="rx-card" data-rx="pick" data-v="' + b.id + '">' +
             '<div class="k">' + rxEsc(b.k) + '<span class="ar">›</span></div>' +
             '<div class="m">' + rxEsc(b.m) + '</div>' +
             '<div class="d">' + rxEsc(b.d) + '</div>' +
           '</button>';
    }
    return h + '</div>';
  }
  const m = rxModeOf();
  return '<div class="rx-wrap">' +
      '<div class="rx-ring">' +
        '<div class="ref"></div>' +
        '<div class="ball" id="rxBall"></div>' +
        '<div class="txt">' +
          '<div class="ph" id="rxPh">吸气</div>' +
          '<div class="sc" id="rxSc">4</div>' +
        '</div>' +
      '</div>' +
      '<div class="rx-round" id="rxRound">第 1 轮</div>' +
      '<div class="rx-btns"><button class="rx-btn" data-rx="stop">结束</button></div>' +
      '<div class="rx-note">' + rxEsc(m.k) + ' · ' + rxEsc(m.m) + '\n' +
        '头晕、发麻、不舒服就停下来，正常呼吸就好。</div>' +
    '</div>';
}

export function mountRelaxPanel() {
  relaxState.rxMode = '478';

  rxOn = false;

  rxRaf = 0;

  rxT = 0;

  rxLast = 0;

  rxRound = 1;

  relaxState.rxDone = 0;
}
