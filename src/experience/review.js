import { ufStore } from '../storage';
import { cancelFrame, requestFrame } from './lifecycle';
import { getCfg } from './model.js';
import { rvAutoTried, rvMoodBusy, ufAnalyzeMood, ufLocalMoods, ufMoodOf, ufMoodText, ufNorm, ufStoryKey } from './mood.js';
import { fmtDay, histEl, renderHistory, toggleHistory } from './panels.js';
import { relaxState, rxRound, rxStart, rxStop } from './relax.js';

export const reviewState = {};
const RV_M = 4;
const RV_SLOTS = [
  { z:36, a:-18 },   /* 大 · r=72 */
  { z:13, a:  4 },   /* 小 · r=26 */
  { z:23, a: -8 },   /* 大 · r=46 */
  { z:32, a: 12 },   /* 大 · r=64 */
  { z:11, a:  0 }    /* 小 · r=22（末端，a 用不上） */
];
let rvGeom;
let rvSpin;
let rvT;
let rvRaf;
let rvLast;
let rvPaused;

export function rvEsc(s){
  return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){
    return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;';
  });
}

function rvDayList(){
  const all = ufStore.get('records', []);
  const seen = {}, out = [];
  for(let i = 0; i < all.length; i++){
    /* 🔴 一个齿轮 = **一个叙事日**，不是自然日。
       跨过午夜还在讲的那一段，跟睡前那半段是同一天的事 ——
       按自然日切开的话，同一个故事会长出两个轮子、
       两张各说一半的饼图。 */
    const k = ufStoryKey(all[i]);
    if(seen[k]) continue;
    seen[k] = 1; out.push(k);
  }
  out.sort();
  out.reverse();                     /* 最近的一天在最左边 */
  return out;
}

function rvShortDay(k){
  const p = String(k).split('-');
  return p.length === 3 ? (parseInt(p[1], 10) + '.' + parseInt(p[2], 10)) : k;
}

/* 五个轮心 + 各自的初相位。
   🔴 相位不是随便给的 —— 齿必须卡进对方的齿槽里。
      啮合条件：u_A + u_B ≡ 0.5 (mod 1)
        u_A = (φ - θ_A) / sA      齿中心在 u 为整数处
        u_B = (φ + π - θ_B) / sB  φ 是 A 指向 B 的方位角
      解出：θ_B = φ + π - sB * (0.5 - (φ - θ_A) / sA)
      不推这个式子，两个轮子的齿会互相穿过去，一眼假。 */
function rvGearGeom(){
  const pts = [[0, 0]];
  for(let i = 1; i < RV_SLOTS.length; i++){
    const d = (RV_SLOTS[i-1].z + RV_SLOTS[i].z) * RV_M / 2;   /* 中心距 = 分度圆半径之和 */
    const a = RV_SLOTS[i].a * Math.PI / 180;
    pts.push([pts[i-1][0] + d * Math.cos(a), pts[i-1][1] + d * Math.sin(a)]);
  }
  const th = [0];
  for(let i = 1; i < RV_SLOTS.length; i++){
    const sA = Math.PI * 2 / RV_SLOTS[i-1].z;
    const sB = Math.PI * 2 / RV_SLOTS[i].z;
    const phi = RV_SLOTS[i].a * Math.PI / 180;
    th.push(phi + Math.PI - sB * (0.5 - (phi - th[i-1]) / sA));
  }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for(let i = 0; i < pts.length; i++){
    const ra = RV_SLOTS[i].z * RV_M / 2 + RV_M;
    x0 = Math.min(x0, pts[i][0] - ra); x1 = Math.max(x1, pts[i][0] + ra);
    y0 = Math.min(y0, pts[i][1] - ra); y1 = Math.max(y1, pts[i][1] + ra);
  }
  const P = 14;
  /* SVG 的 y 朝下，数学坐标要翻过来 */
  return { pts:pts, th:th, box:[x0 - P, -(y1 + P), (x1 - x0) + P * 2, (y1 - y0) + P * 2] };
}

/* 齿形：齿根 → 齿顶 → 齿顶 → 齿根，齿根之间走圆弧 */
function rvGearPath(cx, cy, z){
  const rp = z * RV_M / 2, ra = rp + RV_M, rf = rp - RV_M * 1.25;
  const s = Math.PI * 2 / z;
  const P = function(r, a){
    return [ (cx + r * Math.cos(a)).toFixed(2), (cy - r * Math.sin(a)).toFixed(2) ];
  };
  let d = '';
  for(let i = 0; i < z; i++){
    const a = i * s;
    const p1 = P(rf, a), p2 = P(ra, a + s * 0.17), p3 = P(ra, a + s * 0.33),
          p4 = P(rf, a + s * 0.50), p5 = P(rf, a + s);
    d += (i === 0 ? 'M' + p1[0] + ' ' + p1[1] : '');
    d += 'L' + p2[0] + ' ' + p2[1] + 'L' + p3[0] + ' ' + p3[1] + 'L' + p4[0] + ' ' + p4[1];
    /* 数学角递增 ⇒ 屏幕顺时针 ⇒ sweep = 1 */
    d += 'A' + rf.toFixed(2) + ' ' + rf.toFixed(2) + ' 0 0 1 ' + p5[0] + ' ' + p5[1];
  }
  return d + 'Z';
}

function rvSpokes(cx, cy, z, hub){
  const rp = z * RV_M / 2;
  if(rp < 40) return '';                       /* 小齿轮不画辐条，画了反而是黑疙瘩 */
  const r1 = hub + 2.5, r2 = rp - RV_M * 1.7;
  const n = rp > 56 ? 6 : 4;
  let d = '';
  for(let i = 0; i < n; i++){
    const a = i * Math.PI * 2 / n + Math.PI / 12;
    d += 'M' + (cx + r1 * Math.cos(a)).toFixed(2) + ' ' + (cy - r1 * Math.sin(a)).toFixed(2) +
         'L' + (cx + r2 * Math.cos(a)).toFixed(2) + ' ' + (cy - r2 * Math.sin(a)).toFixed(2);
  }
  return d;
}

function rvGearHTML(days){
  const G = rvGearGeom();
  let s = '<svg viewBox="' + G.box.join(' ') + '" role="img" aria-label="按天排列的齿轮轮系">';
  for(let i = 0; i < 5; i++){
    const slot = RV_SLOTS[i];
    const cx = G.pts[i][0], cy = -G.pts[i][1];
    const rp = slot.z * RV_M / 2, ra = rp + RV_M;
    const hub = Math.max(rp * 0.40, 13);       /* 小齿轮也要塞得下一个日期 */
    const fs = hub <= 15 ? 8 : (hub < 22 ? 10 : 11.5);
    const day = days[i];
    if(day){
      s += '<g class="g-wrap live" data-i="' + i + '" data-day="' + rvEsc(day) + '">';
      s += '<g class="g-spin"><path class="g-body" d="' + rvGearPath(cx, cy, slot.z) + '"/>';
      const sp = rvSpokes(cx, cy, slot.z, hub);
      if(sp) s += '<path class="g-spoke" d="' + sp + '"/>';
      s += '</g>';
      s += '<circle class="g-hub" cx="' + cx.toFixed(2) + '" cy="' + cy.toFixed(2) +
           '" r="' + hub.toFixed(1) + '"/>';
      s += '<text class="g-date" x="' + cx.toFixed(2) + '" y="' + (cy + fs * 0.35).toFixed(1) +
           '" style="font-size:' + fs + 'px">' + rvEsc(rvShortDay(day)) + '</text>';
      s += '<circle class="g-hit" cx="' + cx.toFixed(2) + '" cy="' + cy.toFixed(2) +
           '" r="' + (ra + 3).toFixed(1) + '"><title>' + rvEsc(fmtDay(day)) + '</title></circle>';
      s += '</g>';
    }else{
      /* 空位：留一圈齿的影子占住构图，但不冒充成一天 */
      s += '<g class="g-wrap ghost"><g class="g-spin">' +
           '<path class="g-body" d="' + rvGearPath(cx, cy, slot.z) + '"/></g></g>';
    }
  }
  return s + '</svg>';
}

export function rvGearBoxHTML(){
  const days = rvDayList();
  const total = Math.max(1, Math.ceil(days.length / 5));
  if(reviewState.rvPage >= total) reviewState.rvPage = total - 1;
  if(reviewState.rvPage < 0) reviewState.rvPage = 0;
  const slice = days.slice(reviewState.rvPage * 5, reviewState.rvPage * 5 + 5);
  let s = '<div class="rv-gearbox">';
  s += '<button class="rv-arrow" data-dir="-1"' + (reviewState.rvPage > 0 ? '' : ' disabled') +
       ' title="更近的几天" aria-label="上一组">&lt;</button>';
  s += '<div class="rv-gears">' + rvGearHTML(slice) + '</div>';
  s += '<button class="rv-arrow" data-dir="1"' + (reviewState.rvPage < total - 1 ? '' : ' disabled') +
       ' title="更早的几天" aria-label="下一组">&gt;</button>';
  s += '</div><div id="rvPieHost"></div>';
  if(!days.length){
    s += '<div class="rv-gear-empty">还没有齿轮可以转。<br>' +
         '写下第一句，这里就会长出第一个轮子。</div>';
  }
  return s;
}

/* 咬合 ⇒ 啮合点线速度相同 ⇒ 角速度反比于齿数，相邻两轮反向 */
function rvPaint(){
  if(!rvGeom || !rvSpin.length) return;
  for(let i = 0; i < rvSpin.length; i++){
    const z = RV_SLOTS[i].z;
    const w = 0.14 * (RV_SLOTS[0].z / z) * (i % 2 ? -1 : 1);
    const deg = (rvGeom.th[i] + w * rvT) * 180 / Math.PI;
    rvSpin[i].setAttribute('transform',
      'rotate(' + deg.toFixed(2) + ' ' + rvGeom.pts[i][0].toFixed(2) + ' ' +
      (-rvGeom.pts[i][1]).toFixed(2) + ')');
  }
}

function rvStart(){
  if(rvRaf) return;
  rvLast = 0;
  const step = function(now){
    if(!rvLast) rvLast = now;
    const dt = (now - rvLast) / 1000;
    rvLast = now;
    /* 切走标签页再回来 dt 会是几十秒，那一帧会让齿轮猛跳一大截 */
    if(!rvPaused && dt < 0.4) rvT += dt;
    rvPaint();
    rvRaf = requestFrame(step);
  };
  rvRaf = requestFrame(step);
}

export function rvStop(){
  if(rvRaf){ cancelFrame(rvRaf); rvRaf = 0; }
}

function rvSync(){ rvPaused = reviewState.rvHover || !!reviewState.rvOpenDay; }

function rvRenderPie(day){
  const host = histEl.querySelector('#rvPieHost');
  if(!host) return;

  /* 🔴 判读结果只认 AI 的。没有就现算一份本地估算顶着，
     但**不落盘** —— 存下来它就会把自己当成「已经判过了」，
     模型填上来之后也永远不会接手。 */
  const rec = ufMoodOf(day);
  const ai = (rec && rec.src === 'ai' && rec.items && rec.items.length) ? rec : null;
  let items = ai ? ai.items.slice() : ufLocalMoods(ufMoodText(day));
  const src = ai ? 'ai' : 'local';
  if(items) ufNorm(items);      /* 老缓存里没有 pct / 新配色，统一在这里重算一遍 */

  const head = '<div class="rv-pie"><div class="rv-pie-h">' +
    '<span class="rv-pie-d">' + rvEsc(fmtDay(day)) + '</span>' +
    (src === 'ai' ? '<span class="rv-pie-src">AI 读完这一天之后标出的</span>' : '') +
    '</div>';

  if(rvMoodBusy === day){
    host.innerHTML = head +
      '<div class="rv-pie-tip">正在读这一天……</div></div>';
    return;
  }
  if(!items || !items.length){
    host.innerHTML = head +
      '<div class="rv-pie-tip">这天还没有情绪标记。<br>' +
      '等这一天的对话走完，它会自己长出来 —— 现在的它还是空的。</div></div>';
    return;
  }

  const S = 200, R = 82, cx = S / 2, cy = S / 2, TWO = Math.PI * 2, A0 = -Math.PI / 2;

  /* 底圈先画一个正圆轮廓。
     扇区就算没铺满，也能看出「这是一个饼图」而不是几个散块。 */
  let svg = '<svg viewBox="0 0 ' + S + ' ' + S + '" preserveAspectRatio="xMidYMid meet">' +
            '<circle class="rv-ring" cx="' + cx + '" cy="' + cy + '" r="' + R + '"/>';

  /* 🔴 整圆必须单独用 <circle> 画。
     用弧命令画 360° 时，起点和终点坐标完全相同，
     SVG 规范里这种情况**整段弧会被跳过**，
     结果只剩一条从圆心到边缘的细线 —— 占 100% 的那一天会显示成一条杠。 */
  function rvWhole(it){
    return '<circle class="rv-slice" cx="' + cx + '" cy="' + cy + '" r="' + R +
           '" fill="' + it.c + '"><title>' + rvEsc(it.n) + ' 100%</title></circle>';
  }
  /* 🔴 严格扇形：圆心 → 弧起点 → 弧 → 闭合。不偷工减料，也不加装饰。
     上一版为了在块之间留缝，把弧的起止角各往里缩了一点点 ——
     缩出来的不是「缝」，是让每块都缺了一个角，形状就不规整了。
     要分隔就靠描边（见 .rv-slice 的 stroke），别去动几何。 */
  function rvSlice(it, a0, a1){
    const large = (a1 - a0) > Math.PI ? 1 : 0;
    const x0 = (cx + R * Math.cos(a0)).toFixed(2), y0 = (cy - R * Math.sin(a0)).toFixed(2);
    const x1 = (cx + R * Math.cos(a1)).toFixed(2), y1 = (cy - R * Math.sin(a1)).toFixed(2);
    return '<path class="rv-slice" d="M' + cx + ' ' + cy + 'L' + x0 + ' ' + y0 +
           'A' + R + ' ' + R + ' 0 ' + large + ' 1 ' + x1 + ' ' + y1 + 'Z" fill="' + it.c + '">' +
           '<title>' + rvEsc(it.n) + ' ' + it.pct + '%</title></path>';
  }

  const n = items.length;
  if(n === 1){
    svg += rvWhole(items[0]);
  }else{
    /* 🔴 角度用**整数百分比**算，不用浮点权重。
       pct 是最大余数法分出来的、加起来正好 100 的整数，
       所以这一圈走完一定严丝合缝地铺满整圆 ——
       图上画的弧，跟旁边写的数字，是同一个数。 */
    let acc = 0;
    for(let i = 0; i < n; i++){
      const a0 = A0 + (acc / 100) * TWO;
      acc += items[i].pct;
      const a1 = (i === n - 1) ? (A0 + TWO) : (A0 + (acc / 100) * TWO);
      svg += rvSlice(items[i], a0, a1);
    }
  }
  svg += '</svg>';

  const lg = items.map(function(it){
    return '<div class="rv-lg"><span class="rv-sw" style="background:' + it.c + '"></span>' +
           '<span class="rv-lg-n">' + rvEsc(it.n) + '</span>' +
           '<span class="rv-lg-p">' + it.pct + '%</span></div>';
  }).join('');
  /* 合计写在这里，是给这句话一个可验证的落点：
     几块加起来的确是 100，不是「约 100」。 */
  const sum = items.reduce(function(a, b){ return a + b.pct; }, 0);

  /* 🔴 来源必须一眼看得出。
      上一版把「本地估算」做成一行灰色小字，跟 AI 的结果长得几乎一样 ——
      那等于把数词频的结果冒充成判读。现在没接上 AI 时给一条明确的条幅，
      并且说清楚它做不到什么（读不懂上下文），而不是含糊一句「估算」。 */
  const srcWarn = (src === 'ai') ? '' :
    '<div class="rv-src-warn"><b>这是本地词表估算，不是 AI 判读。</b><br>' +
    '它只会数文字里出现过哪些情绪词，读不懂上下文：反话、没说出口的部分、' +
    '一句「还好」背后压着的东西，它全都看不出来。<br>' +
    '连接模型服务后，可以请模型帮你读这一天。</div>';

  const c = getCfg();
  const on = !c.demo && c.configured !== false;
  const reBtn = on ? '<button class="rv-remood" data-act="remood">重新读这一天</button>' : '';

  host.innerHTML = head +
    srcWarn +
    '<div class="rv-pie-body"><div class="rv-pie-svg">' + svg + '</div>' +
      '<div class="rv-legend">' + lg +
        '<div class="rv-lg-sum">合计 ' + sum + '%</div></div></div>' +
    '<div class="rv-pie-foot">' + reBtn + '</div>' +
    '<div class="rv-pie-tip">悲喜可以并存 —— 同一天里它们同时成立，不需要分出胜负。<br>' +
      '深浅只说明沉或亮：越浅越亮，越深越沉。没有哪一块是「不好」的。</div>' +
  '</div>';
}

function rvOpenPie(day){
  reviewState.rvOpenDay = day;
  const box = histEl.querySelector('.rv-gearbox');
  if(box){
    const ws = box.querySelectorAll('.g-wrap');
    for(let i = 0; i < ws.length; i++) ws[i].classList.remove('on');
    const hit = box.querySelector('.g-wrap[data-day="' + day + '"]');
    if(hit) hit.classList.add('on');
  }
  rvRenderPie(day);
  rvSync();

  /* 🔴 点开这一天，就是「请读这一天」。
     没接模型、或这次判读失败了，就停在下面的本地估算上并如实说明；
     接上了就现读一次 —— 一天只自动试一次，不反复打扰。 */
  const c = getCfg();
  const rec = ufMoodOf(day);
  if(!c.demo && c.configured !== false && !(rec && rec.src === 'ai') && !rvAutoTried[day]){
    rvAutoTried[day] = 1;
    ufAnalyzeMood(day, true);
  }
}

function rvClosePie(){
  reviewState.rvOpenDay = '';
  const box = histEl.querySelector('.rv-gearbox');
  if(box){
    const ws = box.querySelectorAll('.g-wrap.on');
    for(let i = 0; i < ws.length; i++) ws[i].classList.remove('on');
  }
  const host = histEl.querySelector('#rvPieHost');
  if(host) host.innerHTML = '';
  rvSync();
}

export function rvMount(){
  const box = histEl.querySelector('.rv-gearbox');
  if(!box){
    rvStop(); rvSpin = []; rvGeom = null;
    return;
  }
  rvGeom = rvGearGeom();
  rvSpin = Array.prototype.slice.call(box.querySelectorAll('.g-spin'));
  const wraps = Array.prototype.slice.call(box.querySelectorAll('.g-wrap.live'));
  for(let i = 0; i < wraps.length; i++){
    wraps[i].addEventListener('mouseenter', function(){ reviewState.rvHover = true;  rvSync(); });
    wraps[i].addEventListener('mouseleave', function(){ reviewState.rvHover = false; rvSync(); });
  }
  /* rvT 不重置 —— 重渲染（点「让它记住」之类）时相位接着走，轮子不会跳一下 */
  rvPaint();
  rvStart();
  if(reviewState.rvOpenDay){
    const still = box.querySelector('.g-wrap[data-day="' + reviewState.rvOpenDay + '"]');
    if(still){ rvOpenPie(reviewState.rvOpenDay); }
    else rvClosePie();
  }
  rvSync();
}

/* 打开回顾时，把还没标注的近几天补上（一次最多 3 天，别一开页面就连发一串请求） */
export function rvEnsureMoods(){
  const days = rvDayList().slice(0, 5);
  const have = ufStore.get('moods', {});
  const need = [];
  for(let i = 0; i < days.length && need.length < 3; i++){
    /* 只有 AI 判读过才算「有了」；本地估算不算有，否则模型永远接不上手 */
    if(!(have[days[i]] && have[days[i]].src === 'ai') && !rvAutoTried[days[i]])
      need.push(days[i]);
  }
  if(!need.length) return;
  (async function(){
    for(let i = 0; i < need.length; i++){
      rvAutoTried[need[i]] = 1;
      await ufAnalyzeMood(need[i]);
    }
    if(histEl.classList.contains('on')) renderHistory();
  })();
}

export function initializeReviewGears() {
  rvGeom = null;

  rvSpin = [];

  reviewState.rvPage = 0;

  reviewState.rvOpenDay = '';
}

export function mountReviewPanel() {
  rvT = 0;

  rvRaf = 0;

  rvLast = 0;

  rvPaused = false;

  reviewState.rvHover = false;

  /* 回顾页里的点击：齿轮 / 箭头 / 空白 */
  histEl.addEventListener('click', function(e){
    const t = e.target;
    const arrow = t.closest && t.closest('.rv-arrow');
    if(arrow){
      if(arrow.disabled) return;
      reviewState.rvPage += parseInt(arrow.getAttribute('data-dir'), 10);
      reviewState.rvOpenDay = '';
      renderHistory();
      return;
    }
    const rmBtn = t.closest && t.closest('.rv-remood');
    if(rmBtn){
      if(!reviewState.rvOpenDay) return;
      delete rvAutoTried[reviewState.rvOpenDay];       /* 手动点的，允许再试 */
      rmBtn.disabled = true;
      ufAnalyzeMood(reviewState.rvOpenDay, true);
      return;
    }
    const g = t.closest && t.closest('.g-wrap.live');
    if(g){
      const day = g.getAttribute('data-day');
      if(reviewState.rvOpenDay === day) rvClosePie();
      else rvOpenPie(day);
      return;
    }
    if(t.closest && t.closest('.rv-remember, .rv-x-del')) return;
    /* 点空白：饼图消失，齿轮恢复转动 */
    if(reviewState.rvOpenDay && !(t.closest && t.closest('.rv-pie'))) rvClosePie();
  });;

  /* 放松一下 · 呼吸引导的按钮。
     🔴 用 data-rx，跟找人聊的 data-tk 各查各的 ——
        两个委托都挂在 histEl 上，混用一个前缀会互相吃掉点击。 */
  histEl.addEventListener('click', function(e){
    const t = e.target;
    const el = t && t.closest ? t.closest('[data-rx]') : null;
    if(!el) return;
    const a = el.getAttribute('data-rx');
    if(a === 'pick'){
      /* 点哪一种就直接用哪一种开始 —— 不多加一层「确认/开始」，
         放松这事儿多一步就多一个放弃的理由。 */
      relaxState.rxMode = el.getAttribute('data-v') || '478';
      rxStart();
    }else if(a === 'stop'){
      relaxState.rxDone = rxRound;         /* 记下做了几轮，回选节奏页时说一句 */
      rxStop();
      renderHistory();
    }else if(a === 'write'){
      /* 练完趁热写一句 —— 收起面板、把光标放进输入框 */
      rxStop(); relaxState.rxDone = 0;
      toggleHistory(false);
      const ta = document.getElementById('ta');
      if(ta) try{ ta.focus(); }catch(err){}
    }
  });;
}
