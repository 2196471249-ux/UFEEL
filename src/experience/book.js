import { todayKey } from './composer.js';
import { ufGenDiary } from './diary.js';
import { cancelFrame, listenToWindow, requestFrame } from './lifecycle';
import { getCfg } from './model.js';
import { saveRecord } from './records';

const BK_A = [
  '慢一点，答案会在你放松的时候浮上来。',
  '先睡一觉，醒来再看。',
  '是的。',
  '不是。',
  '再等一等。',
  '其实你已经知道了。',
  '把这件事写下来，它就轻一点。',
  '先照顾身体，别的都往后排。',
  '你可以拒绝。',
  '值得，但要换一种方式。',
  '现在还不是时候。',
  '走一步就好了，别想那么远。',
  '说出来，别一个人扛。',
  '你已经做得比你以为的多。',
  '放下不是认输，是腾出手。',
  '问问那个人，他大概也在等你说。',
  '不必解释，你不需要许可证。',
  '换个地方待一会儿。',
  '这件事没有你想的那么重要。',
  '你缺的不是答案，是休息。',
  '先做完一件小事。',
  '承认它，然后放它走。',
  '会好的，但不是这种方式。',
  '你值得被好好对待。',
  '去吃点东西。',
  '结局还没写，别急着替它写。',
  '你的感觉是对的。',
  '现在需要的是时间，不是办法。',
  '找一个愿意听的人。',
  '你可以慢，但不能停。',
  '别拿别人的尺子量自己。',
  '深呼吸三次，再决定。',
  '这件事与你无关。',
  '允许自己难过一会儿。',
  '换个角度，它不全是坏事。',
  '你已经站在岸上了。',
  '不必完美，先完成。',
  '你早就想好了，只是不敢。',
  '与其猜测，不如直接问。',
  '今天不行，那就明天。',
  '有些人只需要你放过他。',
  '你比自己想的结实。',
  '退一步，你会看得更清。',
  '现在就去，别等状态好。',
  '这不是失败，是过程。',
  '换个活法试试看。',
  '你需要的是边界，不是更多耐心。',
  '会有人接住你的。',
  '先把手机放下十分钟。',
  '与其等风来，不如走两步。',
  '没有标准答案。',
  '你已经在路上了。',
  '相信那个让你安心的选项。',
  '说不也没关系。',
  '现在的难过不会一直持续。',
  '先把话说完。',
  '也许值得再试一次。',
  '你已经还清了。',
  '去散散步吧。',
  '别把别人的情绪背在身上。',
  '这不是你能决定的，也不是你的错。',
  '你需要的其实是安静。',
  '试一次不求结果的事。',
  '明天太阳照常升起。',
  '会有人懂你的。',
  '把它放在一边，先活着。',
  '别急，你来得及。',
  '现在的选择已经是好的了。',
  '你不需要表现得没事。',
  '请对自己也温柔一点。',
  '这件事值得你认真。',
  '你正在变成你要的样子。',
  '不用回头，门已经关了。',
  '把期待放回自己身上。',
  '你可以先不做决定。',
  '有些事需要等它自己过去。',
  '问问你身体的意见。',
  '这一次，选你自己。',
  '你比昨天好了。',
  '会有人先开口的。',
  '你已经很勇敢了。',
  '换个说法，事情就不同了。',
  '先赢一次小的。',
  '别再解释了。',
  '你会想明白的。',
  '需要的是陪伴，不是答案。',
  '请慢慢来。',
  '这只是其中一条路。',
  '你不需要赢。',
  '会过去的，真的。',
  '现在开始也不晚。',
  '试一次相信别人。',
  '把它写下来，然后撕掉。',
  '你值得一段安静的时间。',
  '答案在你不想面对的下一句里。',
  '少想一点，多做一点。',
  '你已经很努力了，够了。',
  '你不需要今天就做完。',
  '这件事会教你点东西。',
  '你有权改变主意。',
  '别把一次搞砸当成一辈子。',
  '去吧，我替你留着位置。',
  '你现在需要的是水，不是答案。',
  '你会感谢现在的自己。',
  '有些答案只在行动里。',
  '你可以重新开始。',
  '别再为难自己了。',
  '这就是答案。',
  '你问了，说明你已经准备好了。',
  '祝你好运。'
];
let BK_LEAF_MAX;
const BK_FLIP_MS = 95;
const BK_SMEAR_AMP = 0.06;
let bkOpen_;
let bkMode;
let bkRaf;
let bkLast;
let bkLeaf;
let bkDir;
let bkT;
let bkQ;
let bkHit;
let bkCv;
let bkCtx;
let bkW;
let bkH;
let bkDpr;
let bkG;
let bkGlass;
let bkKraft;
let bkP;
let bkTmp;
let bkTmpCtx;
let bkCanBlur;
let bkFirst;
let bkLastDark;

/* 浏览器认不认 ctx.filter */

/* 纸的编号 → 第几条答案。允许越界，取模循环。 */
function bkAt(n){
  const N = BK_A.length;
  return BK_A[((n % N) + N) % N];
}

/* ---------- 两种纸的织纹 ----------
   都做成 160×160 的平铺小图，之后用 createPattern 铺满整页。
   浅色水彩纸：细而密的颗粒 + 一点淡淡的晕。
   深色牛皮纸：粗一点的纤维 + 长条纹。 */
function bkMakeGrain(dark){
  const S = 160;
  const t = document.createElement('canvas');
  t.width = t.height = S;
  const g = t.getContext('2d');
  const img = g.createImageData(S, S);
  const d = img.data;
  for(let i = 0; i < S * S; i++){
    const n = Math.random();
    let a = 0;
    if(dark){
      /* 牛皮纸：纤维感强，明暗都有一点 */
      a = n < 0.5 ? (n * 0.16) : 0;
      if(n > 0.985) a = 0.30;
      const v = n > 0.5 ? 226 : 30;
      d[i*4]   = n > 0.5 ? 226 : 26;
      d[i*4+1] = n > 0.5 ? 190 : 18;
      d[i*4+2] = n > 0.5 ? 150 : 12;
      d[i*4+3] = Math.round(a * 255);
      void v;
    }else{
      /* 水彩纸：冷压纸的凹凸，颗粒细、对比低 */
      a = n > 0.62 ? (n - 0.62) * 0.13 : 0;
      if(n > 0.995) a = 0.14;
      d[i*4]   = 26;
      d[i*4+1] = 26;
      d[i*4+2] = 26;
      d[i*4+3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  if(dark){
    /* 牛皮纸再补几根长纤维 */
    g.globalAlpha = 0.10;
    for(let k = 0; k < 26; k++){
      const y = Math.random() * S, x = Math.random() * S, len = 12 + Math.random() * 46;
      g.strokeStyle = Math.random() > 0.5 ? '#E2BE96' : '#241811';
      g.lineWidth = Math.random() > 0.7 ? 1.1 : 0.6;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + len * 0.5, y + (Math.random() - 0.5) * 5, x + len, y + (Math.random() - 0.5) * 9);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  return t;
}

/* ---------- 几何：书多大、放哪儿 ---------- */
function bkGeom(){
  const cx = bkW / 2;
  const cy = bkH * 0.5;
  let pw = Math.min(bkW * 0.90 / 2, bkH * 0.86 / 1.34);
  pw = Math.max(120, Math.min(pw, 330));
  const ph = pw * 1.34;
  bkG = {
    cx: cx, cy: cy, pw: pw, ph: ph,
    D: pw * 3.1,                          /* 透视用的"镜头距离"，越大越平 */
    blockH: Math.max(5, ph * 0.017)       /* 纸垛厚度 */
  };
}

/* ---------- 画一页纸 ----------
   idx >= 0  : 第 idx 条答案
   idx === -1: 扉页（书名）
   idx === -2: 提示页 */
function bkPaintPage(cv, idx){
  const dark = document.body.classList.contains('dark');
  const pw = Math.round(bkG.pw), ph = Math.round(bkG.ph);
  const w = Math.max(1, Math.round(pw * bkDpr)), h = Math.max(1, Math.round(ph * bkDpr));
  if(cv.width !== w || cv.height !== h){ cv.width = w; cv.height = h; }
  const g = cv.getContext('2d');
  g.setTransform(bkDpr, 0, 0, bkDpr, 0, 0);
  g.clearRect(0, 0, pw, ph);

  /* 纸底 */
  g.fillStyle = dark ? '#3A2A1E' : '#FBFBF7';
  g.fillRect(0, 0, pw, ph);
  /* 织纹 */
  const tile = dark ? bkKraft : bkGlass;
  if(tile){
    g.fillStyle = g.createPattern(tile, 'repeat');
    g.fillRect(0, 0, pw, ph);
  }
  /* 四周压深一点，纸才有厚度 */
  const vg = g.createLinearGradient(0, 0, 0, ph);
  vg.addColorStop(0, dark ? 'rgba(12,8,4,.20)' : 'rgba(26,26,26,.045)');
  vg.addColorStop(0.14, 'rgba(0,0,0,0)');
  vg.addColorStop(0.86, 'rgba(0,0,0,0)');
  vg.addColorStop(1, dark ? 'rgba(12,8,4,.24)' : 'rgba(26,26,26,.055)');
  g.fillStyle = vg;
  g.fillRect(0, 0, pw, ph);
  const hg = g.createLinearGradient(0, 0, pw, 0);
  hg.addColorStop(0, dark ? 'rgba(12,8,4,.16)' : 'rgba(26,26,26,.035)');
  hg.addColorStop(0.10, 'rgba(0,0,0,0)');
  hg.addColorStop(0.90, 'rgba(0,0,0,0)');
  hg.addColorStop(1, dark ? 'rgba(12,8,4,.18)' : 'rgba(26,26,26,.04)');
  g.fillStyle = hg;
  g.fillRect(0, 0, pw, ph);

  const ink = dark ? 'rgba(238,214,182,.90)' : 'rgba(26,26,26,.84)';
  const inkSoft = dark ? 'rgba(226,190,150,.52)' : 'rgba(26,26,26,.42)';

  if(idx === -1 || idx === -2){
    /* 扉页 / 提示页：只有一枚小印和一句话，不写满 */
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if(idx === -1){
      g.fillStyle = ink;
      g.font = '600 ' + Math.round(pw * 0.145) + 'px "Source Han Serif SC","Songti SC","SimSun",serif';
      const chs = ['答', '案', '之', '书'];
      const step = pw * 0.20;
      for(let i = 0; i < 4; i++){
        g.fillText(chs[i], pw / 2 + (i - 1.5) * step, ph * 0.46);
      }
      g.fillStyle = inkSoft;
      g.font = Math.round(pw * 0.055) + 'px "Source Han Sans SC","PingFang SC",sans-serif';
      g.fillText('U F E E L', pw / 2, ph * 0.62);
    }else{
      g.fillStyle = inkSoft;
      g.font = Math.round(pw * 0.078) + 'px "Source Han Sans SC","PingFang SC",sans-serif';
      const lines = ['写下一个问题', '在下面那个小框里', '', '然后点 ASK'];
      for(let i = 0; i < lines.length; i++){
        g.fillText(lines[i], pw / 2, ph * (0.36 + i * 0.10));
      }
    }
    return;
  }

  /* 正文：答案居中排，最多四行 */
  const txt = bkAt(idx);
  const fs = Math.max(12, Math.round(pw * 0.100));
  g.font = Math.round(fs) + 'px "Source Han Serif SC","Songti SC","SimSun",serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const maxW = pw * 0.76;
  const rows = [];
  let cur = '';
  for(let i = 0; i < txt.length; i++){
    const test = cur + txt[i];
    if(g.measureText(test).width > maxW && cur){ rows.push(cur); cur = txt[i]; }
    else cur = test;
  }
  if(cur) rows.push(cur);
  const shown = rows.slice(0, 4);
  const lh = fs * 1.62;
  const y0 = ph * 0.5 - (shown.length - 1) * lh / 2;
  const nNum = ((idx % BK_A.length) + BK_A.length) % BK_A.length + 1;
  const numFs = Math.round(pw * 0.050);
  const bodyFs = Math.round(fs);
  const fast = (bkMode === 'flip');

  /* 静止：字直接落在纸上，清清楚楚。 */
  if(!fast){
    g.fillStyle = ink;
    for(let i = 0; i < shown.length; i++) g.fillText(shown[i], pw / 2, y0 + i * lh);
    g.fillStyle = inkSoft;
    g.font = numFs + 'px "Source Han Sans SC","PingFang SC",sans-serif';
    g.fillText(String(nNum), pw / 2, ph * 0.915);
    return;
  }

  /* 翻动中：字先落在一张透明的稿纸上，抹开之后再压回页面。
     纸底始终是不透明的，只有墨被抹糊 —— 纸不会发灰、不会变半透明。 */
  const t = bkTmp, tg = bkTmpCtx;   /* w / h 上面已经算过，就是页面的像素尺寸 */
  if(t.width !== w || t.height !== h){ t.width = w; t.height = h; }
  tg.setTransform(bkDpr, 0, 0, bkDpr, 0, 0);
  tg.clearRect(0, 0, pw, ph);
  tg.textAlign = 'center';
  tg.textBaseline = 'middle';
  if(bkCanBlur) tg.filter = 'blur(' + (pw * BK_SMEAR_AMP).toFixed(2) + 'px)';
  tg.fillStyle = ink;
  tg.font = bodyFs + 'px "Source Han Serif SC","Songti SC","SimSun",serif';
  for(let i = 0; i < shown.length; i++) tg.fillText(shown[i], pw / 2, y0 + i * lh);
  tg.fillStyle = inkSoft;
  tg.font = numFs + 'px "Source Han Sans SC","PingFang SC",sans-serif';
  tg.fillText(String(nNum), pw / 2, ph * 0.915);
  if(bkCanBlur) tg.filter = 'none';

  if(bkCanBlur){
    g.globalAlpha = 0.80;
    g.drawImage(t, 0, 0, pw, ph);
    g.globalAlpha = 1;
  }else{
    /* 老浏览器不认 ctx.filter：退回「同一张稿纸横向叠很多次」。
       效果差一档，但配合 95ms 一张的速度也读不出来。 */
    const amp = Math.max(8, pw * BK_SMEAR_AMP * 2.6);
    const N = Math.max(10, Math.round(amp));
    const prev = g.globalAlpha;
    g.globalAlpha = 1 / N;
    for(let k = 0; k < N; k++){
      g.drawImage(t, (k / (N - 1) - 0.5) * 2 * amp, 0, pw, ph);
    }
    g.globalAlpha = prev;
  }
}

/* ---------- 画一页到画布上（离屏缓存，内容没变就不重画） ---------- */
function bkEl(id){ return document.getElementById(id); }

function bkPage(name, idx){
  const cv = bkP[name];
  /* 翻动和静止是两种画法（翻动时字是抹开的）。
     缓存的钥匙必须带上"当时在不在翻"，
     否则会拿一张清晰的字去翻 —— 那就白抹了。 */
  const key = idx + (bkMode === 'flip' ? '|f' : '');
  if(cv.__idx !== key){ bkPaintPage(cv, idx); cv.__idx = key; }
  return cv;
}

/* ---------- 画整本书 ---------- */
function bkDraw(){
  const ctx = bkCtx; if(!ctx || !bkP) return;
  const dark = document.body.classList.contains('dark');
  if(dark !== bkLastDark){
    bkLastDark = dark;
    for(const k in bkP) bkP[k].__idx = null;
  }
  ctx.setTransform(bkDpr, 0, 0, bkDpr, 0, 0);
  ctx.clearRect(0, 0, bkW, bkH);
  const cx = bkG.cx, cy = bkG.cy, pw = bkG.pw, ph = bkG.ph, blockH = bkG.blockH;
  const top = cy - ph / 2, bot = cy + ph / 2;

  /* 1. 落在桌面上的影子 */
  ctx.save();
  ctx.translate(cx, bot + blockH * 2.0);
  ctx.scale(1, 0.20);
  const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, pw * 1.12);
  sg.addColorStop(0, dark ? 'rgba(0,0,0,.52)' : 'rgba(26,26,26,.15)');
  sg.addColorStop(0.62, dark ? 'rgba(0,0,0,.22)' : 'rgba(26,26,26,.06)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.arc(0, 0, pw * 1.12, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  /* 2. 纸垛：左右侧面 + 底面 —— 这一圈是「书很厚」的全部证据 */
  const sideA = dark ? '#4A3524' : '#E6E4DA';
  const sideB = dark ? '#31241A' : '#D5D2C6';
  const lineC = dark ? 'rgba(226,190,150,.15)' : 'rgba(26,26,26,.11)';
  ctx.fillStyle = sideB;
  ctx.fillRect(cx - pw - blockH, top + 1, blockH, ph + blockH - 2);
  ctx.fillRect(cx + pw, top + 1, blockH, ph + blockH - 2);
  ctx.beginPath();
  ctx.moveTo(cx - pw - blockH, bot);
  ctx.lineTo(cx + pw + blockH, bot);
  ctx.lineTo(cx + pw, bot + blockH);
  ctx.lineTo(cx - pw, bot + blockH);
  ctx.closePath();
  ctx.fillStyle = sideA; ctx.fill();
  ctx.strokeStyle = lineC; ctx.lineWidth = 0.7;
  for(let i = 1; i <= 5; i++){
    const yy = bot + blockH * i / 6;
    ctx.beginPath();
    ctx.moveTo(cx - pw - blockH * (1 - i / 6), yy);
    ctx.lineTo(cx + pw + blockH * (1 - i / 6), yy);
    ctx.stroke();
  }
  for(let i = 1; i <= 4; i++){
    const xx = blockH * i / 5;
    ctx.beginPath();
    ctx.moveTo(cx - pw - blockH + xx, top + 2);
    ctx.lineTo(cx - pw - blockH + xx, bot + blockH * 0.92);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + pw + xx, top + 2);
    ctx.lineTo(cx + pw + xx, bot + blockH * 0.92);
    ctx.stroke();
  }

  /* 3. 底下的两页 */
  let liIdx, riIdx;
  if(bkMode === 'flip'){
    const iTurn = bkDir === 1 ? bkLeaf : bkLeaf - 1;
    liIdx = 2 * iTurn - 1;
    riIdx = 2 * iTurn + 2;
  }else{
    liIdx = 2 * bkLeaf - 1;
    riIdx = 2 * bkLeaf;
  }
  const cvL = bkPage('left',  bkFirst ? -1 : liIdx);
  const cvR = bkPage('right', bkFirst ? -2 : riIdx);
  ctx.drawImage(cvL, cx - pw, top, pw, ph);
  ctx.drawImage(cvR, cx, top, pw, ph);

  /* 4. 书脊凹槽 */
  const gw = pw * 0.26;
  const gg = ctx.createLinearGradient(cx - gw, 0, cx + gw, 0);
  gg.addColorStop(0, 'rgba(0,0,0,0)');
  gg.addColorStop(0.40, dark ? 'rgba(0,0,0,.30)' : 'rgba(26,26,26,.14)');
  gg.addColorStop(0.50, dark ? 'rgba(0,0,0,.42)' : 'rgba(26,26,26,.20)');
  gg.addColorStop(0.60, dark ? 'rgba(0,0,0,.30)' : 'rgba(26,26,26,.14)');
  gg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gg;
  ctx.fillRect(cx - gw, top, gw * 2, ph);

  /* 5. 正在翻的那张纸 */
  if(bkMode === 'flip') bkDrawSheet(ctx);

  /* 6. 外侧边缘压一道暗，纸才不像贴纸 */
  const eg = ctx.createLinearGradient(cx - pw, 0, cx - pw + pw * 0.10, 0);
  eg.addColorStop(0, dark ? 'rgba(0,0,0,.28)' : 'rgba(26,26,26,.10)');
  eg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = eg; ctx.fillRect(cx - pw, top, pw * 0.10, ph);
  const eg2 = ctx.createLinearGradient(cx + pw, 0, cx + pw - pw * 0.10, 0);
  eg2.addColorStop(0, dark ? 'rgba(0,0,0,.22)' : 'rgba(26,26,26,.075)');
  eg2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = eg2; ctx.fillRect(cx + pw - pw * 0.10, top, pw * 0.10, ph);

  /* 7. 中缝：一条极细的线 */
  ctx.strokeStyle = dark ? 'rgba(0,0,0,.45)' : 'rgba(26,26,26,.22)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx + 0.5, top + 1); ctx.lineTo(cx + 0.5, bot - 1); ctx.stroke();
}

/* ---------- 翻动的那张纸 ----------
   把纸沿书脊转轴转 θ = π·t 角度，再按「镜头距离 D」做透视投影。
   纸被切成 NS 条竖带，每条单独投影 —— 这样外缘会鼓出来，
   是纸被抬起来的样子，而不是一张贴纸在缩放。
   θ < 90° 看到正面，θ > 90° 看到背面（背面用镜像取样）。 */
function bkDrawSheet(ctx){
  const dark = document.body.classList.contains('dark');
  const cx = bkG.cx, cy = bkG.cy, pw = bkG.pw, ph = bkG.ph, D = bkG.D;
  const th = Math.PI * bkT;
  const cosT = Math.cos(th), sinT = Math.sin(th);
  const sgn = bkDir;
  const iTurn = sgn === 1 ? bkLeaf : bkLeaf - 1;
  const front = (sgn === 1) === (bkT < 0.5);
  const faceIdx = front ? 2 * iTurn : 2 * iTurn + 1;
  const src = bkPage('sheet', faceIdx);
  const NS = Math.max(30, Math.min(64, Math.round(pw / 5.5)));
  const halfH = ph / 2;
  const lift = 0.045 + 0.11 * sinT;
  for(let j = 0; j < NS; j++){
    const r0 = j / NS * pw, r1 = (j + 1) / NS * pw;
    const s0 = D / (D - r0 * sinT), s1 = D / (D - r1 * sinT);
    const X0 = cx + sgn * r0 * cosT * s0;
    const X1 = cx + sgn * r1 * cosT * s1;
    const dx = Math.min(X0, X1), dw = Math.abs(X1 - X0);
    if(dw < 0.06) continue;
    const sc = (s0 + s1) / 2;
    const dy = cy - halfH * sc, dh = ph * sc;
    const sx = (sgn === 1 ? r0 : pw - r1) * bkDpr;
    const sw = (r1 - r0) * bkDpr;
    ctx.drawImage(src, sx, 0, sw, ph * bkDpr, dx, dy, dw, dh);
    const shade = lift + 0.07 * (1 - r1 / pw) + (front ? 0 : 0.06);
    ctx.fillStyle = dark
      ? 'rgba(0,0,0,' + Math.min(0.40, shade).toFixed(3) + ')'
      : 'rgba(26,26,26,' + Math.min(0.17, shade * 0.52).toFixed(3) + ')';
    ctx.fillRect(dx, dy, dw, dh);
  }
}

/* ---------- 主循环 ---------- */
function bkFrame(ts){
  if(!bkOpen_){ bkRaf = 0; return; }
  bkRaf = requestFrame(bkFrame);
  if(!bkLast) bkLast = ts;
  let dt = ts - bkLast; bkLast = ts;
  if(dt > 120) dt = 120;
  if(bkMode === 'flip'){
    bkT += dt / BK_FLIP_MS;
    let guard = 0;
    while(bkT >= 1 && guard < 5){ bkT -= 1; bkAdvance(); guard++; }
  }
  bkDraw();
}

/* 翻完一张就换下一张；翻到头就掉头往回翻 —— 就是钟老师要的那句
   「从前往后翻完了就会自动继续从后往前翻」。 */
function bkAdvance(){
  if(bkDir === 1){
    bkLeaf += 1;
    if(bkLeaf >= BK_LEAF_MAX) bkDir = -1;
  }else{
    bkLeaf -= 1;
    if(bkLeaf <= 1) bkDir = 1;
  }
}

/* ---------- 尺寸 ---------- */
function bkResize(){
  const st = document.querySelector('.bk-stage');
  if(!st || !bkCv) return;
  const r = st.getBoundingClientRect();
  bkDpr = Math.min(2, window.devicePixelRatio || 1);
  bkW = Math.max(160, Math.round(r.width));
  bkH = Math.max(160, Math.round(r.height));
  bkCv.width = Math.round(bkW * bkDpr);
  bkCv.height = Math.round(bkH * bkDpr);
  bkGeom();
  if(bkP){ for(const k in bkP) bkP[k].__idx = null; }
}

function bkSetHint(t, warn){
  const el = bkEl('bkHint');
  if(!el) return;
  el.textContent = t;
  el.classList.toggle('warn', !!warn);
}

/* ---------- 开关 ---------- */
function bkOpen(){
  if(bkOpen_ || !bkCv) return;
  bkOpen_ = true;
  bkEl('book').hidden = false;
  bkMode = 'idle';
  bkResize();
  bkEl('bkQ').value = bkQ;
  bkEl('bkQ').disabled = false;
  bkEl('bkAsk').disabled = false;
  bkEl('bkAnswer').hidden = true;
  bkSetHint('想好了就点 ASK。翻起来以后，按空格让它停下。', false);
  bkLast = 0;
  bkDraw();
  if(!bkRaf) bkRaf = requestFrame(bkFrame);
}

function bkClose(){
  if(!bkOpen_) return;
  bkOpen_ = false;
  bkMode = 'idle';
  bkT = 0;
  bkEnvHide();
  bkEl('book').hidden = true;
  if(bkRaf){ cancelFrame(bkRaf); bkRaf = 0; }
}

/* ---------- ASK ---------- */
function bkStart(){
  const el = bkEl('bkQ');
  const q = String(el.value || '').replace(/\s+/g, ' ').trim();
  if(!q){ bkSetHint('先写下一个问题，再让它去翻。', true); el.focus(); return; }
  bkQ = q;
  bkFirst = false;
  bkMode = 'flip';
  bkT = 0;
  bkEl('bkQ').disabled = true;
  bkEl('bkAsk').disabled = true;
  bkEl('bkAnswer').hidden = false;
  bkSetHint('翻着呢 —— 按空格，或点 ANSWER，让它停在某一页。', false);
  bkEl('bkAnswer').focus();
}

/* ---------- 停：停在眼下正对的那一页 ---------- */
function bkStop(){
  if(bkMode !== 'flip') return;
  const sgn = bkDir;
  const iTurn = sgn === 1 ? bkLeaf : bkLeaf - 1;
  const faceIdx = (sgn === 1) === (bkT < 0.5) ? 2 * iTurn : 2 * iTurn + 1;
  bkHit = bkAt(faceIdx);
  bkLeaf = sgn === 1 ? iTurn + 1 : iTurn;
  if(bkLeaf < 1) bkLeaf = 1;
  if(bkLeaf > BK_LEAF_MAX) bkLeaf = BK_LEAF_MAX;
  bkMode = 'idle';
  bkT = 0;
  bkEl('bkAnswer').hidden = true;
  bkEl('bkAsk').disabled = false;
  bkEl('bkQ').disabled = false;
  bkSetHint('就停在这一页。', false);
  bkDraw();
  bkShowEnv(bkQ, bkHit);
}

/* ---------- 信封 ---------- */
function bkShowEnv(q, a){
  bkEl('envQ').textContent = '你问的是：「' + q + '」';
  bkEl('envA').textContent = a;
  bkEl('envBox').classList.remove('open');
  bkEl('envOpen').hidden = false;
  bkEl('envOk').hidden = true;
  bkEl('envSave').hidden = true;
  bkEl('envHint').textContent = '点 OPEN 拆开。';
  bkEl('env').hidden = false;
}

function bkEnvOpen_(){
  if(bkEl('env').hidden) return;
  bkEl('envBox').classList.add('open');
  bkEl('envOpen').hidden = true;
  bkEl('envOk').hidden = false;
  bkEl('envSave').hidden = false;
  bkEl('envHint').textContent = '想留下就点「保存」，它会被收进今天的手账。';
}

function bkEnvHide(){
  const el = bkEl('env');
  if(!el || el.hidden) return;
  el.hidden = true;
  bkEl('envBox').classList.remove('open');
  bkEl('envOpen').hidden = false;
  bkEl('envOk').hidden = true;
  bkEl('envSave').hidden = true;
  bkEl('envHint').textContent = '';
}

function bkEnvOk_(){
  bkEnvHide();
  bkQ = '';
  bkEl('bkQ').value = '';
  bkEl('bkQ').disabled = false;
  bkSetHint('想好了可以再问一次。', false);
  try{ bkEl('bkQ').focus(); }catch(e){}
}

/* 今天那一格手账的钥匙。用页面自己的口径，没有就退到本地日期。 */
function bkDayKey(){
  try{ if(typeof todayKey === 'function') return todayKey(); }catch(e){}
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
         String(d.getDate()).padStart(2, '0');
}

/* ---------- 保存：真进手账，不造假 ----------
   走的是主流程同一条路：saveRecord 落一条记录 →
   日记本来就是从当天记录长出来的，所以它自然会写进手账。
   接不上模型就如实说「已记下，等接上模型再写」。 */
function bkEnvSave_(){
  const q = bkQ, a = bkHit;
  if(!q || !a){ bkEnvHide(); return; }
  const day = bkDayKey();
  try{
    if (!saveRecord('我问了答案之书一个问题：' + q + '\n书翻到的那一页写着：' + a, day, '', null)) throw new Error('storage');
  }catch(e){
    console.warn('答案之书：写入记录失败', e);
    bkEl('envHint').textContent = '没能记下（浏览器拒绝了本地存储）。';
    return;
  }
  let off = true;
  try{
    const c = (typeof getCfg === 'function') ? getCfg() : null;
    off = !c || c.demo || c.configured === false;
  }catch(e){ off = true; }
  if(off){
    bkEl('envHint').textContent = '已经记下了。等接上模型，它会写进今天的手账。';
  }else{
    bkEl('envHint').textContent = '已经记下了，正在更新今天的手账。';
    try{ ufGenDiary(day, true); }catch(e){}
  }
  setTimeout(function(){
    if(!bkEl('env').hidden) bkEnvOk_();
  }, 1500);
}

/* ---------- 起步 ---------- */
function bkInit(){
  bkCv = document.getElementById('bookcv');
  if(!bkCv) return;
  bkCtx = bkCv.getContext('2d');
  bkGlass = bkMakeGrain(false);
  bkKraft = bkMakeGrain(true);
  bkP = {
    sheet: document.createElement('canvas'),
    left:  document.createElement('canvas'),
    right: document.createElement('canvas')
  };
  for(const k in bkP) bkP[k].__idx = null;

  /* 翻动时用来落字的透明稿纸 + 探一下浏览器认不认 ctx.filter */
  bkTmp = document.createElement('canvas');
  bkTmpCtx = bkTmp.getContext('2d');
  try{
    bkTmpCtx.filter = 'blur(2px)';
    bkCanBlur = (bkTmpCtx.filter === 'blur(2px)');
    bkTmpCtx.filter = 'none';
  }catch(e){ bkCanBlur = false; }

  bkEl('bkX').addEventListener('click', bkClose);
  bkEl('bkAsk').addEventListener('click', bkStart);
  bkEl('bkAnswer').addEventListener('click', bkStop);
  bkEl('envOpen').addEventListener('click', bkEnvOpen_);
  bkEl('envFlap').addEventListener('click', bkEnvOpen_);
  bkEl('envOk').addEventListener('click', bkEnvOk_);
  bkEl('envSave').addEventListener('click', bkEnvSave_);
  bkEl('bkQ').addEventListener('keydown', function(e){
    if(e.key === 'Enter'){ e.preventDefault(); bkStart(); }
  });

  /* 导航栏那一栏 */
  listenToWindow('click', function(e){
    const t = e.target;
    const el = t && t.closest ? t.closest('.nbtn') : null;
    if(!el) return;
    if(el.getAttribute('data-go') === 'book') bkOpen();
  }, true);

  /* 空格停下 / Esc 退一层 */
  listenToWindow('keydown', function(e){
    if(!bkOpen_) return;
    if(e.key === 'Escape'){
      if(!bkEl('env').hidden) bkEnvOk_(); else bkClose();
      return;
    }
    if((e.code === 'Space' || e.key === ' ') && bkMode === 'flip'){
      const a = document.activeElement;
      if(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
      e.preventDefault();
      bkStop();
    }
  }, true);

  listenToWindow('resize', function(){ if(bkOpen_) bkResize(); });
}

export function mountBook() {
  BK_LEAF_MAX = Math.floor(BK_A.length / 2) - 3;

  bkOpen_ = false;

  bkMode = 'idle';

  bkRaf = 0;

  bkLast = 0;

  bkLeaf = 1;

  bkDir = 1;

  bkT = 0;

  bkQ = '';

  bkHit = '';

  bkCv = null;

  bkCtx = null;

  bkW = 0;

  bkH = 0;

  bkDpr = 1;

  bkG = {};

  bkGlass = null;

  bkKraft = null;

  bkP = null;

  bkTmp = null;

  bkTmpCtx = null;

  bkCanBlur = false;

  bkFirst = true;

  bkLastDark = null;

  bkInit();;
}
