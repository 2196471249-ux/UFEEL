import { listenToWindow, requestFrame } from './lifecycle';

let cvs;
let ctx;
let W;
let H;
let DPR;
let bgDirty;
let curtainDirty;
export let dark;
const THEME = {
  light: {
    base:    [250, 251, 249],
    sheen:   [255, 255, 255],
    sheenA:  0.26,
    shade:   [228, 230, 227],
    shadeA:  0.34,
    ringHi:  [255, 255, 255],
    ringLo:  [208, 210, 208],
    breath:  [255, 255, 255],
    breathA: 0.10,
    viscous: 0,       // 黏度：0 = 水，1 = 咖啡
    matte:   0        // 哑光度
  },
  dark: {
    /* 丝绸（哑光）：底色带红棕的暖深褐，不是纯黑。
       亮色一律往底色方向压 —— 哑光表面上没有比底色亮很多的东西，
       只有「略微隆起处多一点漫反射」。 */
    base:    [40, 27, 20],
    sheen:   [96, 69, 50],       // 斜向反光：很淡的焦糖色
    sheenA:  0.16,
    shade:   [28, 18, 12],       // 褶皱的谷：更深的褐
    shadeA:  0.38,
    ringHi:  [116, 86, 63],      // 褶皱的脊：只比底色亮一档
    ringLo:  [22, 14, 10],       // 背光侧：比底色更深
    breath:  [80, 57, 40],
    breathA: 0.055,
    /* 哑光 ≠ 看不见。dim 要保证褶皱仍可读，
       「哑光」体现在没有镜面亮线（PEAK 被压低、方向光影被压到 0），
       而不是单纯把整体调暗。调太暗会变成"看不见"，那是另一种失败。 */
    dim:  0.95,
    viscous: 1,
    matte:   1
  }
};
const ripples = [];
let lastX;
let lastY;
let dirX;
let dirY;
let foldLastT;
const GAP = 28;
const LIFE = 2800;
const SLOW = 0.00030;
const FCELL = 6;
const FR_ALONG = 4.2;
const F_STEP = 28;
const FR_CROSS = 255;
const F_LIFT = 0.95;
const F_SOFT = 1.30;
const F_RELAX = 0.022;
const F_FREEZE = 900;
const F_DAMP = 2.15;
const F_ZETA = 0.42;
const F_CLIFF = 13.0;
let S_BAND_C;
let S_BAND_W;
let S_BAND2_C;
let S_BAND2_W;
const S_BAND_A = 0.072;
const S_BAND2_A = 0.040;
let field;
let GW;
let GH;
let fcv;
let fctx;
let fimg;
let clothBorn;
let lastMoveT;
const WAVES = 5;
const R_INNER = 0.32;
const R_BASE = 250;
const R_VAR = 0.50;
const WAVE_W_MIN = 4;
const WAVE_W_MAX = 13;
const RING_SOFT = 0.82;
const LIGHT_DIR = -2.15;
const DENT_FADE = 0.30;
const SURF_SCALE = 0.42;
let sur;
let sctx;
let hotEl;
let tideCv;
let tctx;
let TW;
let TH;
let hotW;
let tidePhase;
let tideOn;
const TIDE_LAYERS = [
  /* 最远（最左）：振幅小、波长长、线最多最密（远处东西挤在一起） */
  { amp:0.030, base:0.40, gap:0.17, lines:4,
    fs:[0.45, 0.90, 2.1, 4.3], sp:[0.26, 0.44, 1.00, 2.00],
    a:[0.34, 0.30, 0.24, 0.12], al:0.30, lag:0.86 },
  /* 中间 */
  { amp:0.038, base:0.57, gap:0.16, lines:3,
    fs:[0.55, 1.10, 2.5], sp:[0.32, 0.54, 1.22],
    a:[0.33, 0.30, 0.26], al:0.32, lag:0.42 },
  /* 最近（最右）：振幅最大、波长最短 —— 近岸 shoaling */
  { amp:0.048, base:0.74, gap:0.15, lines:3,
    fs:[0.70, 1.35, 3.0], sp:[0.40, 0.68, 1.52],
    a:[0.32, 0.30, 0.26], al:0.34, lag:0.00 }
];
const TIDE_RGB = '244,248,252';
const TIDE_RIM = '190,204,220';
const TIDE_SECTION_LEAD = [
  /* 落影（+x 侧，背光）—— 体积感的主要来源，必须够深 */
  { dx: 38, w: 46, c:'150,172,196', a:0.055 },
  { dx: 24, w: 28, c:'150,172,196', a:0.085 },
  { dx: 14, w: 16, c:'146,168,194', a:0.120 },
  { dx:  7, w:  8, c:'142,164,190', a:0.165 },
  /* 受光面（-x 侧）—— 缓坡，缓慢亮起 */
  { dx: -6, w: 14, c:'252,254,255', a:0.090 },
  { dx:-15, w: 24, c:'244,250,254', a:0.058 },
  { dx:-30, w: 40, c:'236,244,251', a:0.034 },
  /* 棱线镜面高光 */
  { dx:  0, w:2.0, c:'255,255,255', a:0.460 }
];
const TIDE_SECTION_SUB = [
  { dx: 20, w: 22, c:'152,174,198', a:0.055 },
  { dx: 10, w: 11, c:'148,170,196', a:0.085 },
  { dx: -7, w: 12, c:'250,253,255', a:0.055 },
  { dx:-18, w: 22, c:'240,248,253', a:0.032 },
  { dx:  0, w:1.3, c:'255,255,255', a:0.320 }
];
const TIDE_CAST = [
  { dx:-46, w: 56, c:'146,166,190', a:0.048 },
  { dx:-28, w: 32, c:'146,166,190', a:0.062 }
];
const TIDE_STEP = 5;
let LINEN_CV;
let linenPat;
let curOpen;
let curT;
const CUR_W = 0.86;
let prevT;
let lastDarkMode;
let starCv;
let sctx2;
let SW2;
let SH2;
let STAR_SPRITE;
let FLAME_SPRITES;
let starX;
let starY;
let starOn;
let starDrawn;
let starHover;
let svx;
let svy;
let starLastT;
let emitAcc;
const flames = [];
const FLAME_MAX = 64;

// 潮汐画布：左侧麻布帷幕
function resize(){
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = innerWidth;
  H = innerHeight;
  cvs.width  = W * DPR;
  cvs.height = H * DPR;
  cvs.style.width  = W + 'px';
  cvs.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  buildSurface();
  buildField();     // 高度场跟随画布尺寸重建
  sizeSheen();      // 缎面光带跟着画布尺寸重算（见函数注释里的 NaN 陷阱）
  sizeTide();       // 潮汐栏的离屏基准宽度只在 resize 时算一次
  bgDirty = true;       // 改尺寸会清空画布，静态画面要补画一次
  curtainDirty = true;
  clothBorn = performance.now();
}

// 浮雕光照的陡峭度（决定凹凸对比）

/* ---- 欠阻尼弹簧的解析解 ----
   不是逐帧积分 —— 逐帧积分依赖帧率，60fps 与 144fps 手感不同。
   解析解只依赖绝对时间差，跨设备一致。 */
function damped(t, k, z){
  if(z >= 1) return 1 - (1 + k * t) * Math.exp(-k * t);
  const wd = k * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * k * t) * (Math.cos(wd * t) + (z * k / wd) * Math.sin(wd * t));
}

// 第二条强度
function sizeSheen(){
  S_BAND_C   = -W * 0.12;
  S_BAND_W   =  W * 0.34;
  S_BAND2_C  =  W * 0.30;
  S_BAND2_W  =  W * 0.52;
}

// 最后一次指针移动的时刻（褶皱定型闸门）
function buildField(){
  GW = Math.max(2, Math.ceil(W / FCELL));
  GH = Math.max(2, Math.ceil(H / FCELL));
  field = new Float32Array(GW * GH);
  fcv = document.createElement('canvas');
  fcv.width = GW; fcv.height = GH;
  fctx = fcv.getContext('2d');
  fimg = fctx.createImageData(GW, GH);
}

function clearField(){
  if(field) field.fill(0);
}

// 撞击点凹陷的消散速度：水面会重新变平

/* 涟漪终半径的随机浮动还要跟屏幕大小挂钩。
   涟漪尺寸是绝对像素（px），手机屏短边只有 390px，
   桌面上合适的 250px 在手机上会占掉大半屏、把画面糊掉。
   所以按「屏幕短边 / 桌面基准短边」缩放，并设下限防止缩得过小。 */
function scaleForScreen(){
  const ref = 860;                                   // 基准短边（桌面 1280×800 → 800）
  const cur = Math.min(W || ref, H || ref);
  return Math.max(0.40, Math.min(1, cur / ref));    // 手机 390 → 0.45
}

export function spawn(x, y, boost){
  // 每个涟漪终半径不同：小的像雨滴，大的像手掌拍下去
  const k = scaleForScreen();
  const scale = (1 - R_VAR) + Math.random() * R_VAR * 2;
  ripples.push({
    x: x,
    y: y,
    born: performance.now(),
    maxR: R_BASE * k * scale,
    boost: boost || 1,     // 保底验证涟漪可单独提亮
    phase: Math.random() * Math.PI * 2,
    squish: 0.90 + Math.random() * 0.18   // 轻微椭圆，避免全是正圆
  });
}

/* 抬起布面：沿推移方向堆出一道长而薄的横褶脊

   一道褶脊 = 一个在垂直于推移方向上**很长**、沿推移方向上**很薄**的高斯脊。
   沿路径每 F_STEP 像素堆一道，相邻的脊自然排成一列褶。

   两个尺寸必须同时满足（褶皱可见 / 不可见的分界）：
     · FR_ALONG ≥ 1.5 格  —— 否则脊比格子还窄，写进高度场时被采样丢掉
     · F_STEP  > FR_ALONG × 2.5 —— 否则相邻脊叠满，变成一条光滑凸起
   FR_CROSS 要够大，脊才横贯布面、看起来连续而不是一段段孤立的弧。 */
export function liftCloth(x, y, dx, dy, speed){
  if(!field) return;
  lastMoveT = performance.now();
  const gx = x / FCELL, gy = y / FCELL;
  const A  = FR_ALONG / FCELL, C = FR_CROSS / FCELL;
  const i0 = Math.max(0, Math.floor(gx - A * 1.8));
  const i1 = Math.min(GW - 1, Math.ceil(gx + A * 1.8));
  const j0 = Math.max(0, Math.floor(gy - C));
  const j1 = Math.min(GH - 1, Math.ceil(gy + C));

  const amt = F_LIFT * Math.max(0.22, Math.min(1.6, 0.34 + speed * 0.66));
  /* 布的褶天然是不均匀的：每道褶的高度、长度、锐度都该有差别。
     没有这层随机，褶皱会像百叶窗一样规整，一眼就看出是程序生成的。 */
  const varyH = 0.50 + Math.random() * 0.85;   // 高度
  const varyW = 0.62 + Math.random() * 0.70;   // 长度
  const varyS = 0.75 + Math.random() * 0.60;   // 锐度

  for(let j = j0; j <= j1; j++){
    const ry = j - gy;
    for(let i = i0; i <= i1; i++){
      const rx = i - gx;
      const al =  rx * dx + ry * dy;    // along：沿推移（薄）
      const cr = -rx * dy + ry * dx;    // cross：垂直推移（长）
      const u = al / A, v = cr / (C * varyW);
      const q = u * u + v * v * 0.55;   // 垂直方向衰减更慢 → 脊更长更连续
      if(q > 3.0) continue;

      const h = amt * varyH * Math.exp(-q * F_SOFT * varyS);
      const idx = j * GW + i;
      /* 「首次定型 + 轻微累积」，而不是无脑累加。
         无脑累加会让反复扫过的区域顶到上限 → 梯度为 0 → 褶皱被抹平。 */
      const cur = field[idx];
      field[idx] = cur < h ? h : cur + h * 0.02;
    }
  }
}

/* 布的柔性：成形期间每帧向邻格轻微扩散，把尖褶揉成连续曲面。

   🔴 三个必须记住的点：
   1. 扩散会**衰减总高度**，几百帧后高度场就塌了 → 必须做总量补偿
      （但即便补偿，形状已被抹平，梯度补不回来 —— 所以系数必须小）
   2. 扩散会**抹平梯度**，而褶皱的可见性恰恰来自梯度 → 系数大了褶皱消失
   3. 要「静止」就必须有时间闸门：停止移动后完全不再扩散 */
function relaxCloth(now){
  if(!field) return;
  if(now - lastMoveT > F_FREEZE) return;

  let s0 = 0;
  for(let i = 0, n = field.length; i < n; i++) s0 += field[i];
  if(s0 < 1e-5) return;

  const k = F_RELAX;
  for(let j = 1; j < GH - 1; j++){
    const row = j * GW;
    for(let i = 1; i < GW - 1; i++){
      const idx = row + i;
      const avg = (field[idx - 1] + field[idx + 1] + field[idx - GW] + field[idx + GW]) * 0.25;
      field[idx] += (avg - field[idx]) * k;
    }
  }

  // 总量补偿：上限要放宽（衰减是指数的，卡在 3 倍以内会导致补偿失效）
  let s1 = 0;
  for(let i = 0, n = field.length; i < n; i++) s1 += field[i];
  if(s1 > 1e-6){
    const g = s0 / s1;
    if(g > 1 && g < 12){
      for(let i = 0, n = field.length; i < n; i++) field[i] *= g;
    }
  }
}

/* 渲染布面：高度场 → 法线 → 浮雕光照
   这才是体积感的来源。褶皱不是画上去的，是「光打在起伏上」照出来的。 */
function drawCloth(now, T){
  if(!field || !fimg) return;

  const hi = T.ringHi, lo = T.ringLo;
  const M = T.matte || 0;
  const dim = (T.dim || 1);
  const lx = Math.cos(LIGHT_DIR), ly = Math.sin(LIGHT_DIR);

  /* 阻尼包络：整个布面「缓缓鼓到位」后静止。
   成形用欠阻尼曲线，有一次轻微过冲。 */
  const g = Math.min(1.15, damped((now - clothBorn) / 1000 * 1.6, F_DAMP, F_ZETA));
  const amp = dim * g;

  const d = fimg.data;
  const HRGB = [hi[0], hi[1], hi[2]];
  const LRGB = [lo[0], lo[1], lo[2]];

  for(let j = 0; j < GH; j++){
    const jm = j > 0 ? j - 1 : j, jp = j < GH - 1 ? j + 1 : j;
    for(let i = 0; i < GW; i++){
      const o = (j * GW + i) * 4;
      const h = field[j * GW + i];

      /* ① 缎面本底光泽 —— 即使布是平的（h = 0）也必须有
            缎面的核心特征是**各向异性**：垂直于织纹的方向有一条宽而柔的光带。
            没有这一层，平布就是一块死色，交互单元再对也救不回来。 */
      const bx = i * FCELL, by = j * FCELL;
      const diag = (bx + by) * 0.72 - (bx - by) * 0.28;
      const band = Math.exp(-(diag - S_BAND_C) * (diag - S_BAND_C) / (2 * S_BAND_W * S_BAND_W));
      // 第二条更宽更淡的光带：缎面的反光不是只有一条
      const band2 = Math.exp(-(diag - S_BAND2_C) * (diag - S_BAND2_C) / (2 * S_BAND2_W * S_BAND2_W));
      // 布本身的极微弱起伏，让平布也有细腻的微光而不是纯色
      const micro = 0.055 * (Math.sin(bx * 0.0121 + 0.7) * Math.sin(by * 0.0097)
                          + 0.55 * Math.sin((bx + by) * 0.0083 + 2.1));
      const baseA = (S_BAND_A * band + S_BAND2_A * band2) * dim;

      if(h < 0.006 && baseA < 0.004){ d[o + 3] = 0; continue; }

      /* ② 褶皱光照：中心差分求梯度 → 法线 */
      const im = i > 0 ? i - 1 : i, ip = i < GW - 1 ? i + 1 : i;
      const gx = field[j * GW + ip] - field[j * GW + im];
      const gy = field[jp * GW + i] - field[jm * GW + i];

      const K = F_CLIFF;                 // 起伏陡峭度（决定凹凸的对比）
      let nx = -gx * K, ny = -gy * K, nz = 1;
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= nl; ny /= nl; nz /= nl;

      // 半兰伯特光照：丝绸是哑光，光要软
      let diff = (nx * lx + ny * ly + nz * 0.55) * 0.5 + 0.5;
      diff = Math.pow(diff, 1.15 + 0.5 * M);

      /* 明暗主要来自「坡度」（法线光照），不是「高度」。
         如果让绝对高度主导亮度，隆起区会整片饱和成一条亮带，
         褶脊之间的起伏反而被抹平 —— 这是浮雕渲染最容易搞错的一点。 */
      const hh = Math.min(1, h * 0.55);
      const c = diff * (0.74 + 0.26 * hh);
      // 低处略偏暗色（往 lo 走），高处的偏移要小，否则又是「按高度上色」
      const mix = 0.30 * (1 - diff);
      const r0 = HRGB[0] * (1 - mix) + LRGB[0] * mix;
      const g0 = HRGB[1] * (1 - mix) + LRGB[1] * mix;
      const b0 = HRGB[2] * (1 - mix) + LRGB[2] * mix;

      /* 褶皱高光 + 缎面本底 + 微观起伏，三者相加。
         这里刻意**不做「平布闸门」**：
         纯平布处 diff 有一个 0.775 的基线，直接相加会让平布偏亮；
         但一旦加 `h < 阈值 → 0` 的闸门，正在成形、梯度尚浅的褶会被判成
         平布而完全消失（试过 0.004 / 0.006 / isFlat 三种判据，全都不行）。
         所以改用「减去基线」的方式：把平布的光照贡献整体扣掉，
         既不会让平布发亮，也不会误伤浅褶。 */
      const flatDiff = Math.pow(0.775, 1.15 + 0.5 * M);   // 平布（法线恒为 (0,0,1)）的 diff
      const relief = Math.max(0, diff - flatDiff) / (1 - flatDiff);
      const foldA = c * amp * (0.22 + 0.78 * relief);
      const A = Math.min(1, foldA + baseA + micro * dim * 0.5);
      d[o]     = r0;
      d[o + 1] = g0;
      d[o + 2] = b0;
      d[o + 3] = (A * 255) | 0;
    }
  }

  fctx.putImageData(fimg, 0, 0);
  // 放大贴回。柔化细节无妨，反而更像布。
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fcv, 0, 0, W, H);
  ctx.restore();
}

function rgba(c, a){
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
}

function buildSurface(){
  sur.width  = Math.max(2, Math.round(W * SURF_SCALE));
  sur.height = Math.max(2, Math.round(H * SURF_SCALE));
}

function tidePulse(p){
  if(p < 0.30) return Math.pow(p / 0.30, 0.62);          // 涌入：快而顶
  return Math.pow(1 - (p - 0.30) / 0.70, 2.4);           // 退去：慢而拖尾
}

/* 🔴 以 tidePhase 为唯一时间源，不能用 now。
   相位锁定时 tidePhase 停 → 包络停 → 边缘、alpha、宽度全部停。
   若这里用 now，热区里看着在「冻结」的包络其实一直在走。

   y 决定相位偏移 —— 这是「涌浪方向」的全部来源：
   底部已经涌到、顶部还没到，整条边缘沿 y 斜着推进。 */
function tideSet(y, lag){
  const t = tidePhase;
  const u = y / TH;
  const TAU = Math.PI * 2;

  /* TILT 0.42：沿 y 每经过 0.42 个周期就错开一整个 set。
     这是破解「整条边一起缩放」的唯一办法 —— 必须有空间梯度。
     lag 让三层各自错开一点 → set 从一层涌向下一层，不是三层齐涨齐落。 */
  let p = (t * 0.698 - u * 0.42 + lag) / TAU;  p -= Math.floor(p);
  let q = (t * 1.337 - u * 0.61 + lag * 1.6) / TAU;  q -= Math.floor(q);
  let r = (t * 0.814 - u * 0.33 + lag * 2.2) / TAU;  r -= Math.floor(r);

  /* 主 set 权重 1.0，两个扰动只做微调（0.22 / 0.14）。 */
  const e = tidePulse(p)
          + tidePulse(q) * 0.22
          + tidePulse(r) * 0.14;

  /* 下限 0.22：lull 时不完全消失。
     归零会让整层闪一下，是最刺眼的失败；真实 lull 只是「变薄」不是「消失」。 */
  return 0.22 + 0.78 * Math.min(1, e);
}

function sizeTide(){
  TW = Math.max(2, Math.round(innerWidth * 0.25));
  TH = Math.max(2, innerHeight);
  const d = Math.min(window.devicePixelRatio || 1, 2);
  tideCv.width  = Math.round(TW * d);
  tideCv.height = Math.round(TH * d);
  tideCv.style.width  = TW + 'px';
  tideCv.style.height = TH + 'px';
  tctx.setTransform(d, 0, 0, d, 0, 0);
  /* resize 后直接把栏宽对齐到目标值。
     若保留旧值，收拢状态下 resize 会让栏宽从一个很窄的值慢慢长回来，
     看起来像「被拉扯」而不是「换了个窗口」。 */
  hotW = tideOn ? innerWidth / 5 : tideBreath(performance.now());
}

/* 某一层在高度 y 处的右边缘 x（px）
   base 与 amp 单位不同：base 是栏宽比例，amp 是**视口宽**比例。
   🔴 包络在这里按 y 实时求值 —— 「涌浪方向」全靠这个 y 变量。
   若在循环外算一个标量传给整条边，整条边会一起缩放 = 原地呼吸。 */
/* 某一层在高度 y 处的右边缘 x（px）—— 即 j=0（最前那道波峰）。
   base 与 amp 单位不同：base 是栏宽比例，amp 是**视口宽**比例。
   🔴 包络在这里按 y 实时求值 —— 「涌浪方向」全靠这个 y 变量。
   若在循环外算一个标量传给整条边，整条边会一起缩放 = 原地呼吸。 */
function tideEdge(L, y, w){
  const u = y / TH;
  let s = 0;
  for(let k = 0; k < L.fs.length; k++){
    s += Math.sin(u * Math.PI * 2 * L.fs[k] + tidePhase * L.sp[k] + k * 1.7) * L.a[k];
  }
  /* 频率之间互质（1.1/2.3/3.7 …）→ 波形不会周期重复，
     长时间看也不会出现「明显在循环」的机械感。
     🔴 起伏整体乘包络：波峰高度随「一组浪涌来」而涨落，
     这才是呼吸感 —— 只让相位走而振幅不动，看到的只是「波形在横向流动」。 */
  return L.base * w + L.amp * innerWidth * s * tideSet(y, L.lag);
}

/* 第 j 道波峰线（j=0 最前，j 越大越靠内陆）。
   🔴 内部线**必须复用同一份波形**，只在 x 上平移 —— 这样线与线永远平行等距
   （真实涌浪正是如此）。
   🔴 间距必须**按几何级数递减**，不能用固定间距：
   固定间距 → 所有线等距 → 读出来是「百叶窗/面条」。
   真实透视下，远处的东西挤在一起、近处散开：越靠内间距越小。 */
function tideCrest(L, y, w, j){
  if(j === 0) return tideEdge(L, y, w);
  /* gap * (1 + 0.62 + 0.62² + …) 累加到第 j 道 —— 越往里越密 */
  let off = 0;
  for(let n = 1; n <= j; n++) off += L.gap * Math.pow(0.62, n - 1);
  return tideEdge(L, y, w) - off * w;
}

function tideLight(y, li){
  const u = y / TH;
  return 0.76
       + 0.13 * Math.sin(u * Math.PI * 2 * 1.3  + li * 2.1 + tidePhase * 0.11)
       + 0.045* Math.sin(u * Math.PI * 2 * 2.7  + li * 4.7 + tidePhase * 0.19)
       + 0.015* Math.sin(u * Math.PI * 2 * 4.9  + li * 1.3 + tidePhase * 0.31);
}

/* 包络 → 带宽/影深 的统一缩放：lull 时浪变薄（带变窄、影变淡）。
   三处渲染（膜面暗带、截面、层间投影）共用它，保持一致。 */
function spreadOf(env){ return 0.62 + 0.38 * env; }

function tideRibbon(L, j, dx, halfW){
  const E = TIDE_STEP;                // 差分步长，与采样步长一致
  const side = y => {
    const ya = Math.max(0, y - E * 0.5);
    const yb = Math.min(TH, y + E * 0.5);
    const dy = yb - ya;
    /* f'(y)：中心差分。dy 不能为 0（TH=0 或首尾夹紧）→ 退化时取 0（=垂直线） */
    const fp = dy > 0 ? (tideCrest(L, yb, hotW, j) - tideCrest(L, ya, hotW, j)) / dy : 0;
    /* 法线 (1, -fp) 归一化 */
    const inv = 1 / Math.sqrt(1 + fp * fp);
    return { nx: inv, ny: -fp * inv };
  };

  tctx.beginPath();
  /* 上行：沿带子的左缘 */
  let p = side(0);
  tctx.moveTo(tideCrest(L, 0, hotW, j) + dx + p.nx * halfW, p.ny * halfW);
  for(let y = TIDE_STEP; y <= TH; y += TIDE_STEP){
    p = side(y);
    tctx.lineTo(tideCrest(L, y, hotW, j) + dx + p.nx * halfW, y + p.ny * halfW);
  }
  /* 下行：沿带子的右缘回来，闭合成实心带 */
  for(let y = TH - TIDE_STEP; y >= 0; y -= TIDE_STEP){
    p = side(y);
    tctx.lineTo(tideCrest(L, y, hotW, j) + dx - p.nx * halfW, y - p.ny * halfW);
  }
  tctx.closePath();
}

/* 纵向亮度渐变：把 tideLight(y) 采样成色标。
   🔴 采样点**必须够密**（32 段 ≈ 28px 一段）。
      8 段时色标之间的线性插值会在折点留下可见的亮度突变，
      叠加多层后整片膜变成「木纹/阶梯横条」—— 我为此调了好几轮参数，
      真因是采样密度不够，跟 tideLight 的振幅无关。
   🔴 采样是每帧做的（20+ 个 gradient 对象），密度翻倍后仍 < 1ms。 */
function tideBandGrad(c, a, li, k){
  const g = tctx.createLinearGradient(0, 0, 0, TH);
  const N = 32;
  for(let n = 0; n <= N; n++){
    const y = TH * n / N;
    g.addColorStop(n / N, 'rgba(' + c + ',' + (a * k * tideLight(y, li)).toFixed(4) + ')');
  }
  return g;
}

/* 栏宽律动：1/6 ~ 1/4 屏之间，周期 ≈ 39s（2π / 0.161 rad/s）。
   🔴 用 tidePhase 而非 now —— 相位锁定时栏宽也一并停住，
   否则「冻结」会冻结在某个宽度上、而不是它本来该停的那个宽度。
   （tidePhase 停 → sin 恒定 → target 恒定 → 指数逼近会吸附到 target） */
function tideBreath(){
  return (1/6 + (1/4 - 1/6) * (0.5 + 0.5 * Math.sin(tidePhase * 0.161))) * innerWidth;
}

function drawTide(now, dt){
  /* 深色模式整块隐藏（CSS 已做 opacity:0，这里连渲染一起停掉） */
  if(dark){
    if(hotEl.style.width !== '25vw') hotEl.style.width = '25vw';  // 值没变就别每帧触样式
    drawCurtain(dt);
    return;
  }

  /* 相位锁定：进入热区后 tidePhase 停止累加，浪就定在那一刻的形状上。
     用累加器而不是直接用 now，是为了让「解锁」时能从冻结处继续，不会跳相位。 */
  if(!tideOn) tidePhase += dt * 0.001;      // dt(ms) → 相位单位（配合 sp 使用）

  const target = tideOn ? innerWidth / 5 : tideBreath();
  /* 收拢/展开都走这一行平滑，避免栏宽在热区边界上硬跳。
     用帧率无关的指数逼近：k = 1 - exp(-dt/τ) */
  const k = 1 - Math.exp(-dt / 190);
  hotW += (target - hotW) * k;
  /* 🔴 必须吸附。指数逼近是渐近的，永不真正到达目标：
     τ=190ms 下过 1.5s 还剩 0.04% 残余。对 313px 栏宽就是 0.12px 的持续漂移 ——
     膜面渐变终点跟着栏宽走，于是「相位已锁定」但 alpha 仍每帧变 1~2/255，
     测相位锁定时永远测不干净。差值小于 0.5px 就直接吸附。 */
  if(Math.abs(target - hotW) < 0.5) hotW = target;
  hotEl.style.width = hotW.toFixed(2) + 'px';

  tctx.clearRect(0, 0, TW, TH);

  /* ============================================================
     膜面：每层填到**最前那道波峰**为止
     ------------------------------------------------------------
     🔴 渐变必须按**这一层自己的边缘位置**归一化，不能按满宽 TW，也不能按栏宽。
        这是第一版没做出来的真因：
          · 按 TW 铺   → 各层右边缘在 0.36~0.80 栏宽处，那里 alpha 已衰减到 24%，
                      轮廓等于画在自己已经透明的地方，只剩几条若有若无的竖带；
          · 按 hotW 铺 → 栏宽每收拢一帧，整个 alpha 剖面重排一次，
                      「相位锁定」只锁住形状，亮度仍缓慢漂移（实测冻结 1.5s 仍有 2/255）。
        改成「0 → 本层边缘」归一化后，每道浪的轮廓都落在自己 alpha 最高处，
        起伏立刻读得出来，同时收拢/律动都不会污染亮度。

     膜面 alpha 吃包络（中线处的值，线性渐变只能取标量）：
     lull 时整片膜变淡，set 到时变厚 —— 「厚度」才真的在呼吸。 */
  for(let i = 0; i < TIDE_LAYERS.length; i++){
    const L = TIDE_LAYERS[i];
    const envMid = tideSet(TH * 0.5, L.lag);

    tctx.beginPath();
    tctx.moveTo(0, 0);
    for(let y = 0; y <= TH; y += TIDE_STEP) tctx.lineTo(tideCrest(L, y, hotW, 0), y);
    tctx.lineTo(tideCrest(L, TH, hotW, 0), TH);
    tctx.lineTo(0, TH);
    tctx.closePath();

    const ex = L.base * hotW + L.amp * innerWidth;
    const a0 = L.al * (0.62 + 0.38 * envMid);
    /* 🔴 渐变铺满「0 → 本层边缘」，右侧**不归零**。
       归零会在每层最前那道波峰线之外留一段「无膜区」，
       三层叠起来就是一条贯通的竖白带 —— 截图里那条白缝就是它。
       真实水膜是一整片连续的，边缘的收口交给波峰线的过渡带去做。 */
    const g = tctx.createLinearGradient(0, 0, ex, 0);
    g.addColorStop(0.00, 'rgba(' + TIDE_RGB + ',' + a0.toFixed(4) + ')');
    g.addColorStop(0.58, 'rgba(' + TIDE_RGB + ',' + (a0 * 0.88).toFixed(4) + ')');
    g.addColorStop(0.86, 'rgba(' + TIDE_RGB + ',' + (a0 * 0.60).toFixed(4) + ')');
    g.addColorStop(1.00, 'rgba(' + TIDE_RGB + ',' + (a0 * 0.34).toFixed(4) + ')');
    tctx.fillStyle = g;
    tctx.fill();

    /* ── 膜面自身的体积 ──
       上一版膜面是**一个横向渐变**填满整片 → 读出来是「一块半透明色板」，
       没有厚度。这一层加两笔：
         · 纵向明暗（沿 y）→ 整片膜不是等亮的
         · 每道内部棱在膜面上留下的**横向暗带**
           （棱挡住了光 → 棱的背光侧在膜面上压一道软影）
       这两笔才让膜面从「色板」变成「有起伏的水」。 */
    tctx.save();
    tctx.clip();          // 裁在膜面内，影不会溢出到层外
    /* ① 纵向明暗：8 段渐变，采样 tideLight */
    const vg = tctx.createLinearGradient(0, 0, 0, TH);
    for(let n = 0; n <= 32; n++){
      const y = TH * n / 32;
      vg.addColorStop(n / 32, 'rgba(150,172,196,' + (a0 * 0.16 * tideLight(y, i)).toFixed(4) + ')');
    }
    tctx.fillStyle = vg;
    tctx.fillRect(0, 0, ex, TH);

    /* ② 内部棱在膜面上的横向暗带：只在最靠内的几道上（更靠外的已经在膜外了） */
    for(let j = 1; j < L.lines; j++){
      const dep = Math.max(0.10, 0.34 - (j - 1) * 0.09);
      tideRibbon(L, j, 12, 15 * spreadOf(envMid));
      tctx.fillStyle = 'rgba(146,168,192,' + (0.075 * dep * (0.5 + 0.5 * envMid)).toFixed(4) + ')';
      tctx.fill();
    }
    tctx.restore();
  }

  /* ============================================================
   波峰线：等距、平行、整体推进 —— 真实涌浪的招牌视觉
   ------------------------------------------------------------
   🔴 钟老师批「完全是静态的上下播放」。这一版修掉了三处：

   ① **每层只画 2 道线 = 五根竖面条。**
      真实涌浪在地平线上是一道接一道推过来的（surfertoday:
      "evenly spaced out, parallel lines of waves"），
      关键是**数量**—— 3~4 道才读得出「一列浪」，
      2 道只读得出「一根线旁边还有一根线」。
      → 每层 3~4 道，且间距按**几何级数**递减（透视：越靠内越远越密）。

   ② **只有 1.1 个波沿整根线起伏 → 看起来像「一根弯线在左右摆」。**
      加一个**长波、很慢**的分量（fs 0.45，sp 0.28）：
      它让整条线有一个大尺度的缓慢起伏，同时仍在沿 y 传播。
      这是「有东西在涌」与「线在摆」的分界。

   ③ **相位速度太慢，肉眼看不出来。**
      主频速度 ≈ 68px/s，8 秒只走过 550px ≈ 半个波长 ——
      盯着看也只像轻微颤动。主频提到 sp 1.05（≈137px/s），
      长波提到 0.28，两种速度叠在一起才是「在动」。

   内部线复用同一份波形与相位，只在 x 上按几何间距平移
   → 永远平行等距。越靠内的线越淡越窄（远水更平），
   最前那道最实（近岸 shoaling，浪最高）。
   ============================================================ */
  for(let i = 0; i < TIDE_LAYERS.length; i++){
    const L = TIDE_LAYERS[i];
    const envMid = tideSet(TH * 0.5, L.lag);
    /* 包络低时把外侧的宽晕收掉：lull 的浪不是「模糊」而是「薄」。 */
    /* 包络 → 带宽/影深 的统一缩放（膜面暗带 / 截面 / 层间投影共用） */
    const spread = spreadOf(envMid);

    /* j=0（最前那道）最后画 → 压在最上层，不被内部线抢掉 */
    for(let j = L.lines - 1; j >= 0; j--){
      const lead = (j === 0);
      /* 深度衰减：越靠内的波峰线越远、越淡、过渡带越窄。
         🔴 内部线只给 0.34 起、每道再降一档 —— 上一版给到 0.50，
            结果各条线一样实，读出来是「几根面条」而不是「一层水膜」。
            线是收口，面才是主体。 */
      const depth = lead ? 1 : Math.max(0.10, 0.34 - (j - 1) * 0.09);
      const kk = (1 - i * 0.15) * depth * (0.45 + 0.55 * envMid);
      if(kk <= 0.02) continue;

      const crestPath = () => {
        tctx.beginPath();
        for(let y = 0; y <= TH; y += TIDE_STEP){
          const x = tideCrest(L, y, hotW, j);
          if(y === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
        }
      };

      /* ── 体积感：按「截面」逐道偏移填充 ──
         每道带用独立的偏移路径 → 受光面（-x）与背光面（+x）分开，
         棱线本身最亮。这是把「等宽灰带」变成「有厚度的棱」的关键。

         🔴 沿 y 的明暗必须用**ribbon 填充 + 纵向渐变**，
            不能用「分段描边」：分段描边会在接缝处两次叠加 alpha，
            整条棱变成一串珠子。填充则颜色处处连续，才读成光滑的棱。 */
      const sec = lead ? TIDE_SECTION_LEAD : TIDE_SECTION_SUB;
      for(let b = 0; b < sec.length; b++){
        const band = sec[b];
        const hw = band.w * 0.5 * spread;
        tideRibbon(L, j, band.dx, hw);
        tctx.fillStyle = tideBandGrad(band.c, band.a, i, kk);
        tctx.fill();
      }
      crestPath;   // 保留引用以便后续扩展（当前截面已包含收边亮棱）
    }

    /* ── 层间投影：这一层的棱在更远的膜面上投一道软影 ──
       画家算法下近的层后画 → 这道影自然压在远层的膜面上，
       层与层之间就有了前后关系（否则三层是三张贴在一起的纸）。 */
    if(i > 0){
      for(let b = 0; b < TIDE_CAST.length; b++){
        const cd = TIDE_CAST[b];
        tideRibbon(L, 0, cd.dx, cd.w * 0.5 * spread);
        tctx.fillStyle = tideBandGrad(cd.c, cd.a, i, envMid);
        tctx.fill();
      }
    }
  }
}

// 布幅系数：整条帘子统一收到原来上端那个宽度（钟老师 2026-10-11）
function drawCurtain(dt){
  const tgt = tideOn ? 1 : 0;
  curOpen += (tgt - curOpen) * (1 - Math.exp(-dt / 300));
  if(Math.abs(tgt - curOpen) < 0.004) curOpen = tgt;      // 吸附，别永远差一点点

  /* 静止时完全不飘（2026-10-17 改）：
     深色模式自然状态下画面要求全静止，帷幕只有在「正在拉开 / 正在收起」
     的那一刻才允许有布的摆动；到位后时间冻结、边线笔直。 */
  const curtainMoving = (tgt !== curOpen);

  /* 性能（2026-10-17）：静止时画出来的东西帧帧一样（48 段渐变 + 织纹 +
     四道光影每帧重建一遍纯属白烧）。静止且缓存有效时直接返回，
     连清屏都不做 —— 上一帧画好的帷幕留在画布上即可。
     三种情况必须重画：正在开合（每帧形态不同）、刚切进深色、窗口刚 resize。 */
  if(!curtainMoving && !curtainDirty) return;
  curtainDirty = false;

  if(curtainMoving) curT += dt * 0.001;

  tctx.clearRect(0, 0, TW, TH);
  if(!linenPat) linenPat = tctx.createPattern(LINEN_CV, 'repeat');

  /* 整体收窄：布幅乘 CUR_W，上下等宽（不做锥形）。
     之前是上窄下宽，钟老师看了说「整体跟上端一样窄」—— 那就整条都按上端的宽来。 */
  const fullW  = TW * 0.78 * CUR_W;                        // 垂落时的帘宽（≈16.8vw）
  const stackW = Math.max(24, Math.min(36, TW * 0.15));   // 拉开后堆在左边的宽度
  const w = fullW + (stackW - fullW) * curOpen;

  const amp  = 9 + 8  * (1 - curOpen);      // 摆幅：拉紧后摆得少
  const hemA = 10 + 12 * (1 - curOpen);     // 下摆起伏：堆起后收拢

  /* 摆动：顶边固定（挂在轨道上），越往下摆得越多。
     静止时摆动量为 0 —— 右边线是一条笔直的垂直线。 */
  const sway = curtainMoving ? function(u, v){
    return amp * v * Math.sin(curT * 0.55 + u * 1.15 + v * 0.85);
  } : function(){ return 0; };
  /* 下摆：布的底线不是直的，沿 x 起伏且随时间走。静止时同样归零。 */
  const hem = curtainMoving ? function(u){
    return 4 + hemA * (0.5 + 0.5 * Math.sin(u * 5.4 + curT * 0.66))
             + 5 * Math.sin(u * 9.7 - curT * 0.47);
  } : function(){ return 0; };

  tctx.save();
  tctx.beginPath();
  tctx.moveTo(0, 0);
  tctx.lineTo(w, 0);                               // 顶边：整条挂在轨道上
  const NN = 22;
  for(let i = 1; i <= NN; i++){                    // 右边线（自由边）
    const v = i / NN;
    tctx.lineTo(w + sway(1, v), v * TH);
  }
  for(let i = NN; i >= 0; i--){                    // 下摆（右→左）
    const u = i / NN;
    tctx.lineTo(u * w + sway(u, 1), TH - hem(u));
  }
  tctx.lineTo(0, TH - hem(0));                     // 左边缘贴墙，垂直落到底
  tctx.clip();

  /* ① 竖褶：一次横向渐变铺完整片布。
        拉开时褶子变密（F 变大）+ 明暗对比加强 —— 布挤成一束的样子。 */
  const F  = 7 + 12 * curOpen;
  const ca = 19 * (1 + 0.30 * curOpen);
  const g = tctx.createLinearGradient(0, 0, Math.max(1, w), 0);
  const NS = 48;
  for(let i = 0; i <= NS; i++){
    const u = i / NS;
    const f = 0.62 * Math.sin(u * F + curT * 0.42)
            + 0.38 * Math.sin(u * F * 1.83 - curT * 0.31 + 2.1);
    const sh = 1 - curOpen * 0.52 * Math.pow(1 - u, 2);   // 堆在左侧的越暗
    const L  = (52 + ca * f) * sh;
    g.addColorStop(u, 'rgb(' + Math.round(L * 1.10) + ',' +
                              Math.round(L * 0.95) + ',' +
                              Math.round(L * 0.85) + ')');
  }
  tctx.fillStyle = g;
  tctx.fillRect(-20, -20, TW + 60, TH + 60);       // 超出没关系，clip 裁着

  /* ② 麻布织纹：叠一层，布就有了「布纹」而不是「渐变块」 */
  tctx.globalAlpha = 0.85;
  tctx.fillStyle = linenPat;
  tctx.fillRect(-20, -20, TW + 60, TH + 60);
  tctx.globalAlpha = 1;

  /* ③ 顶部挂轨的阴影：帘子是从上面垂下来的，顶上必须有压暗 */
  const tg = tctx.createLinearGradient(0, 0, 0, 46);
  tg.addColorStop(0, 'rgba(0,0,0,.55)');
  tg.addColorStop(1, 'rgba(0,0,0,0)');
  tctx.fillStyle = tg;
  tctx.fillRect(0, 0, TW, 46);

  /* ④ 落地的暗：下摆贴地处积暗，读得出「有重量」 */
  const bg = tctx.createLinearGradient(0, TH, 0, TH - 70);
  bg.addColorStop(0, 'rgba(0,0,0,.42)');
  bg.addColorStop(1, 'rgba(0,0,0,0)');
  tctx.fillStyle = bg;
  tctx.fillRect(0, TH - 70, TW, 70);

  /* ⑤ 自由边的厚度：布边翻过来会吃到一点光，拉开后更看得见 */
  const eg = tctx.createLinearGradient(Math.max(0, w - 18), 0, w, 0);
  eg.addColorStop(0, 'rgba(255,255,255,0)');
  eg.addColorStop(1, 'rgba(255,255,255,' + (0.045 + 0.05 * curOpen).toFixed(3) + ')');
  tctx.fillStyle = eg;
  tctx.fillRect(0, 0, TW, TH);

  tctx.restore();
}

/* ---- 交互状态机 ----
   监听挂在 window 上而不是 #hot：
   #hot 未激活时是 pointer-events:none（不吃鼠标，左侧水面涟漪照常），
   挂在它自己身上永远收不到 pointermove。 */
function tideEnter(){
  if(tideOn) return;
  tideOn = true;
  hotEl.classList.add('on');
}

function tideExit(){
  if(!tideOn) return;
  tideOn = false;
  hotEl.classList.remove('on');
}

// 首次 sizing：W / H 未定义前画布无法绘制
function drawSurface(now, T){
  const sw = sur.width, sh = sur.height;

  // 1. 铺底
  sctx.globalCompositeOperation = 'source-over';
  sctx.fillStyle = 'rgb(' + T.base[0] + ',' + T.base[1] + ',' + T.base[2] + ')';
  sctx.fillRect(0, 0, sw, sh);

  // 2. 斜向柔光：从左上到右下的一道宽而模糊的光带
  //    （光带而非全屏泛光，避免整片水面被提亮成白纸）
  /* 深色 = 静态丝绸：光泽冻结在自然状态，不漂移、不起伏（2026-10-17 改）。
     浅色 = 水：保留原来的缓慢流动。深色时把时间固定为 0。 */
  const tNow = dark ? 0 : now;
  const drift = Math.sin(tNow * SLOW) * 0.05;
  const g = sctx.createLinearGradient(
    -sw * 0.25 + sw * drift,
    -sh * 0.30 + sh * drift * 0.7,
     sw * 1.05 + sw * drift,
     sh * 0.95 + sh * drift * 0.7
  );
  g.addColorStop(0.00, rgba(T.sheen, 0));
  g.addColorStop(0.34, rgba(T.sheen, T.sheenA * 0.55));
  g.addColorStop(0.46, rgba(T.sheen, T.sheenA));
  g.addColorStop(0.58, rgba(T.sheen, T.sheenA * 0.55));
  g.addColorStop(1.00, rgba(T.sheen, 0));
  sctx.fillStyle = g;
  sctx.fillRect(0, 0, sw, sh);

  // 3. 极慢起伏：横向亮带 + 错相暗带，明暗交替
  //    静止时也能读出「这是液面在起伏」，而不是一张白纸
  const bands = 3;
  const bandH = sh * 0.20;
  for(let i = 0; i < bands; i++){
    const phase = tNow * SLOW + i * 2.1;

    // 波峰：亮带
    const y = sh * (0.22 + i * 0.28) + Math.sin(phase) * sh * 0.045;
    const bg = sctx.createLinearGradient(0, y - bandH, 0, y + bandH);
    bg.addColorStop(0.0, rgba(T.sheen, 0));
    bg.addColorStop(0.5, rgba(T.sheen, T.sheenA * 0.62));
    bg.addColorStop(1.0, rgba(T.sheen, 0));
    sctx.fillStyle = bg;
    sctx.fillRect(0, y - bandH, sw, bandH * 2);

    // 波谷：暗带（相位错开半步，形成明暗交替）
    const y2 = sh * (0.22 + i * 0.28) + Math.sin(phase + Math.PI) * sh * 0.045 + sh * 0.14;
    const sg = sctx.createLinearGradient(0, y2 - bandH, 0, y2 + bandH);
    sg.addColorStop(0.0, rgba(T.shade, 0));
    sg.addColorStop(0.5, rgba(T.shade, T.shadeA));
    sg.addColorStop(1.0, rgba(T.shade, 0));
    sctx.fillStyle = sg;
    sctx.fillRect(0, y2 - bandH, sw, bandH * 2);
  }

  // 贴回主画布（全分辨率）
  ctx.drawImage(sur, 0, 0, W, H);
}

/* 呼吸：极慢的一团柔光，几乎察觉不到 */
function drawBreath(now, T){
  /* 深色静态丝绸：这团光停在画面正中，不再缓慢游移（2026-10-17） */
  const t = dark ? 0 : now * 0.00009;
  const cx = W * (0.5 + 0.22 * Math.sin(t));
  const cy = H * (0.5 + 0.18 * Math.cos(t * 0.8));
  const r  = Math.max(W, H) * (0.9 + 0.1 * Math.sin(t * 0.6));
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, rgba(T.breath, T.breathA));
  g.addColorStop(1, rgba(T.breath, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/* 画一圈带明暗起伏的不规则波环
   用极坐标采样手工构造环带：沿角度 modulate 半径，
   得到轻微的椭圆 + 三瓣不规则，避免机械的正圆。 */
function wavePath(cx, cy, R, W_, phase, squish){
  ctx.beginPath();
  const STEPS = 96;
  for(let i = 0; i <= STEPS; i++){
    const a = i / STEPS * Math.PI * 2;
    const m = 1
      + Math.sin(a * 2 + phase) * 0.018          // 二瓣：椭圆
      + Math.sin(a * 3 - phase * 1.7) * 0.012     // 三瓣：轻微不规则
      + Math.sin(a * 5 + phase * 0.6) * 0.006;
    const rx = R * m * squish;
    const ry = R * m * (2 - squish);
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    if(i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/* 单个点源涟漪 = WAVES 个同心波，每个波有自己的滞后与衰减
   每个波内部：外沿高光 → 环顶 → 内侧凹陷（凹陷是体积感的关键）
   整体按光源方向做方向性着色，左上亮、右下暗 —— 这是「立体」而非「贴纸」的关键 */
function drawRipple(r, now, T){
  const t = (now - r.born) / LIFE;
  if(t >= 1) return false;

  const hi = T.ringHi;
  const lo = T.ringLo;
  const dim = (T.dim || 1) * (r.fade === undefined ? 1 : r.fade);
  const V = T.viscous || 0;   // 黏度：0 = 水，1 = 咖啡
  const M = T.matte || 0;     // 哑光度：0 = 镜面，1 = 全哑光
  const lx = Math.cos(LIGHT_DIR);   // 指向左上
  const ly = Math.sin(LIGHT_DIR);

  /* 黏度带来的三处物理差异（这是「像咖啡」而不是「像水」的关键）：
     1. 扩散慢   ease 指数从 2.6 降到 1.85，波峰推进更线性、更迟缓
     2. 波峰肥厚 环宽 ×(1+0.95V)，且高光带变宽变柔 —— 黏液没有清瘦的尖峰
     3. 耗散快   强度按指数衰减而非线性，尾巴短、不留残波 */
  const EASE_POW = 2.6 - 0.75 * V;
  const W_SCALE  = 1 + 0.95 * V + 1.15 * M;   // 哑光把波峰摊得更宽
  const DECAY    = 1 + 1.9 * V;                // 指数衰减的幂次

  /* 哑光的三处改动（M 插值，全部朝「没有镜面反射」走）：
     1. 峰更宽更钝  亮区起止位置外扩，峰值压低 —— 亮线摊成亮面
     2. 凹陷更深    体积感改由凹陷承担（哑光面本就不靠高光造型）
     3. 方向光影极弱 漫反射不挑方向，方向性要压到接近 0 */
  const PEAK   = 0.86 - 0.34 * V - 0.34 * M;   // 峰值亮度
  const LO_AMP = 1 - 0.42 * V + 0.30 * M;      // 凹陷相对强度（哑光下加重）
  const HI_A0  = 0.885 - 0.048 * V - 0.16 * M; // 亮区外沿（哑光外扩）
  const HI_A1  = 0.962 - 0.030 * V - 0.10 * M; // 峰位（哑光后移）
  const DIR_HI = 0.26 - 0.10 * V - 0.20 * M;   // 迎光侧高光
  const DIR_LO = 0.30 - 0.13 * V - 0.14 * M;   // 背光侧暗部

  // 同心波列
  // 关键：不要同时用「时间滞后」和「半径比例」两个手段去错开波。
  // 两者独立控制必然交叉（内圈波追平外圈波，视觉上又糊成一团）。
  // 这里只用半径偏移：所有波同步扩散，半径成固定比例，间距随扩散一起放大。
  // 「从里往外依次发出」的感觉由外圈的亮度爬升来表达，而不是挪时间。
  for(let w = 0; w < WAVES; w++){
    const frac = WAVES === 1 ? 1 : w / (WAVES - 1);      // 0 = 内圈, 1 = 外圈
    const Rmax = r.maxR * (R_INNER + (1 - R_INNER) * frac);
    const R = Rmax * (1 - Math.pow(1 - t, EASE_POW));   // 同步扩散
    if(R < 2) continue;

    // 环宽：黏液的波峰肥厚
    const W_ = Math.min((WAVE_W_MIN + R * 0.014) * W_SCALE, WAVE_W_MAX * 2.2);

    // 强度：外圈天然更弱；外圈在早期还没"爬出来"（t 越大越亮）
    let a;
    if(t < 0.06)      a = t / 0.06;
    else if(t < 0.18) a = 1;
    else              a = Math.pow(1 - (t - 0.18) / 0.82, DECAY);   // 指数衰减
    const appear = Math.max(0, Math.min(1, (t - frac * 0.16) / 0.22));   // 出发延迟
    a *= appear * (1.55 - frac * 0.55) * (r.boost || 1) * dim;
    if(a <= 0.012) continue;

    // 环带渐变：高光环 + 内侧凹陷（凹陷是体积感的关键）
    // 水的窄而锐、黏液的宽而钝、哑光的更宽更弱 —— 由 V / M 分别插值
    const g = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, R + W_);
    g.addColorStop(0.00, rgba(hi, 0));
    g.addColorStop(HI_A0, rgba(hi, 0));
    g.addColorStop(HI_A1, rgba(hi, a * PEAK));                 // 环顶
    g.addColorStop(HI_A1 + 0.020 * (1 + V), rgba(hi, a * 0.26));
    g.addColorStop(0.992 - 0.004 * V, rgba(lo, a * RING_SOFT * LO_AMP));  // 内侧凹陷
    g.addColorStop(1.00, rgba(lo, 0));

    wavePath(r.x, r.y, R, W_, r.phase + w * 1.3, r.squish);
    ctx.fillStyle = g;
    ctx.fill();

    // 方向性光影：迎光侧（左上）补一层高光，背光侧（右下）压一层暗
    // 这一层是「有体积」和「只是对称甜甜圈」的分界
    // 黏液的表面张力把光散开，哑光面则几乎完全漫反射 —— 两者都让它变弱
    ctx.save();
    ctx.clip();
    const lg = ctx.createRadialGradient(
      r.x + lx * R * 0.45, r.y + ly * R * 0.45, 0,
      r.x, r.y, R + W_
    );
    lg.addColorStop(0.00, rgba(hi, a * DIR_HI));
    lg.addColorStop(0.58, rgba(hi, 0));
    lg.addColorStop(1.00, rgba(lo, a * DIR_LO));
    ctx.fillStyle = lg;
    ctx.fillRect(r.x - R - W_ - 2, r.y - R - W_ - 2, (R + W_ + 2) * 2, (R + W_ + 2) * 2);
    ctx.restore();
  }

  // 撞击点：刚被压下去的中心凹陷，随后被弹平
  // 黏液的凹陷「弹不平」——愈合要慢得多，这正是咖啡那种挂杯的钝感
  const DF = DENT_FADE * (1 + V * 2.4);
  if(t < DF * 3){
    const dq = 1 - t / (DF * 3);
    const dR = r.maxR * 0.20 * dq;
    const da = dq * dq * 0.42 * (r.boost || 1) * dim;
    if(dR > 1 && da > 0.01){
      const dg = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, dR);
      dg.addColorStop(0.00, rgba(lo, da));
      dg.addColorStop(0.70, rgba(lo, da * 0.42));
      dg.addColorStop(1.00, rgba(lo, 0));
      ctx.beginPath();
      ctx.arc(r.x, r.y, dR, 0, Math.PI * 2);
      ctx.fillStyle = dg;
      ctx.fill();
    }
  }

  return true;
}

// 上一帧的明暗状态，用来检测切换瞬间
function loop(now){
  const T = dark ? THEME.dark : THEME.light;

  /* 尺寸未就绪时直接跳过本帧，避免非有限值污染画布状态 */
  if(!W || !H || !isFinite(W) || !isFinite(H)){
    prevT = now;
    requestFrame(loop);
    return;
  }

  /* dt 要在尺寸校验之后再算：resize 之后第一帧的间隔可能长达几百毫秒，
     直接拿去乘指数逼近会让栏宽「跳」一下。夹到 50ms 上限即可。 */
  const dt = prevT ? Math.min(50, now - prevT) : 16;
  prevT = now;

  /* 性能（2026-10-17）：深色丝绸是完全静止的画面。
     原先即使时间冻结成 0，每帧仍要做 7 次全屏渐变填充 + 全屏高清贴图 +
     一团全屏呼吸光 —— 在高分辨率屏上每帧白烧十几毫秒，这是卡顿主因。
     现在只在「刚切进深色 / 窗口改了尺寸」时整屏画一次，之后画布不清空、
     画面原样保留；每帧只剩星焰鼠标在自己的独立画布上动。
     浅色水面本来就是动态的，不受影响，照常每帧画。 */
  if(dark !== lastDarkMode){
    bgDirty = true;
    curtainDirty = true;
    lastDarkMode = dark;
  }
  if(dark){
    if(bgDirty){
      drawSurface(now, T);
      drawBreath(now, T);
      bgDirty = false;
    }
  }else{
    drawSurface(now, T);
    drawBreath(now, T);
  }

  drawTide(now, dt);

  /* 两种材质的交互完全不同，走两套渲染：
     浅色 = 水 → 同心圆涟漪
     深色 = 静态丝绸 → 布面不再起皱，只保留静态光泽；交互交给星焰鼠标（2026-10-17 改）*/
  if(dark){
    /* 丝绸保持自然静止，什么都不画。
       （relaxCloth / drawCloth 整套保留在代码里，以后想恢复随时可以） */
  }else{
    // 密度闸门：一个涟漪现在有 5 道波，占的面积是单环的 5 倍。
  // 快速划动时若不设上限，波会叠成一团白糊。
    // 超出上限时让最老的涟漪提前退场（fade），而不是粗暴删除。
    const MAX_ALIVE = 9;
    if(ripples.length > MAX_ALIVE){
      let extra = ripples.length - MAX_ALIVE;
      for(let i = 0; i < ripples.length && extra > 0; i++){
        const r = ripples[i];
        const age = now - r.born;
        // 已过 45% 生命周期的可以安全提前退场
        if(age > LIFE * 0.45){ r.dying = now; extra--; }
      }
    }

    for(let i = ripples.length - 1; i >= 0; i--){
      const r = ripples[i];
      // 退场中的涟漪：用 420ms 淡出，而不是突然消失
      if(r.dying){
        const k = 1 - (now - r.dying) / 420;
        if(k <= 0){ ripples.splice(i, 1); continue; }
        r.fade = k;
      } else {
        r.fade = 1;
      }
      if(!drawRipple(r, now, T)) ripples.splice(i, 1);
    }
  }

  drawStar(dt);          // 深色模式的星焰鼠标（函数内部自行判断明暗/可见性）

  requestFrame(loop);
}

function sizeStar(){
  SW2 = innerWidth; SH2 = innerHeight;
  /* 性能（2026-10-17）：星焰是发光的柔边光斑，对像素锐度不敏感。
     DPR=2 的屏上这一层只按 1.5 渲染、靠浏览器放大，填充像素少 44%，
     鼠标甩动时明显跟手；DPR≤1.5 的机器完全不变。 */
  const SDPR = Math.min(DPR, 1.5);
  starCv.width  = Math.round(SW2 * SDPR);
  starCv.height = Math.round(SH2 * SDPR);
  starCv.style.width  = SW2 + 'px';
  starCv.style.height = SH2 + 'px';
  sctx2.setTransform(SDPR, 0, 0, SDPR, 0, 0);
}

// 星星缩半后火苗同步减量（2026-10-17），也减轻每帧贴图负担
function starReset(){
  starOn = false; starHover = false;
  svx = 0; svy = 0; emitAcc = 0;
  flames.length = 0;
  sctx2.clearRect(0, 0, SW2, SH2);
  starDrawn = false;
}

function starMove(e){
  if(e.pointerType === 'touch') return;   // 触摸不启用
  if(!dark) return;
  starOn = true;
  const now = e.timeStamp || performance.now();
  if(starLastT){
    const dms = Math.max(1, now - starLastT);
    const ivx = (e.clientX - starX) / dms;
    const ivy = (e.clientY - starY) / dms;
    // 平滑速度：甩得快时跟得上，停手时不抖
    svx += (ivx - svx) * 0.4;
    svy += (ivy - svy) * 0.4;
  }
  starX = e.clientX; starY = e.clientY;
  starLastT = now;
}

/* 生成 n 颗火苗（n 取整数部分）。火从星心略偏下方冒出来，
   甩动时沿运动的反方向撒开 —— 天然拖在星星身后。 */
function flameSpawn(rate){
  const n = Math.min(4, Math.floor(rate));
  const spd = Math.hypot(svx, svy);
  for(let i = 0; i < n; i++){
    let px = starX + (Math.random() - 0.5) * 5;
    let py = starY + 3 + (Math.random() - 0.5) * 5;
    if(spd > 0.05){
      const back = Math.random() * 18;
      px += (-svx / spd) * back;
      py += (-svy / spd) * back;
    }
    flames.push({
      x: px, y: py,
      // 逆速度甩出（px/ms × 16 ≈ px/帧）；再始终带一点向上的火舌势头
      vx: -svx * 16 * 0.50 * (0.55 + Math.random() * 0.7) + (Math.random() - 0.5) * 0.3,
      vy: -svy * 16 * 0.38 - 0.30 - Math.random() * 0.45,
      life: 1,
      decay: 0.020 + Math.random() * 0.016,
      size: 4 + Math.random() * 4,      // 火苗随星星一起缩（6~13 → 4~8）
      wob: Math.random() * Math.PI * 2,
      wf: 0.25 + Math.random() * 0.35
    });
  }
  if(flames.length > FLAME_MAX) flames.splice(0, flames.length - FLAME_MAX);
}

/* 每帧由主循环调用；浅色模式/星星未进场时只负责清空。 */
function drawStar(dt){
  if(!dark || !starOn){
    if(starDrawn){ sctx2.clearRect(0, 0, SW2, SH2); starDrawn = false; }
    return;
  }
  const f = Math.min(2.5, dt / 16.67);   // 帧率归一化系数
  sctx2.clearRect(0, 0, SW2, SH2);
  starDrawn = true;

  /* ── 生火苗 ──
     动得越快每帧生得越多；停住时小概率生一颗小火苗，保持「星下有火」。 */
  const spd = Math.hypot(svx, svy);
  if(spd > 0.05){
    emitAcc += (0.8 + spd * 1.8) * f;   // 星小了，火簇也收一档
  }else if(Math.random() < 0.35 * f){
    emitAcc += 1;
  }
  flameSpawn(emitAcc);
  emitAcc -= Math.floor(emitAcc);

  /* ── 画火苗（lighter 叠加才像火焰的光）── */
  sctx2.globalCompositeOperation = 'lighter';
  for(let i = flames.length - 1; i >= 0; i--){
    const p = flames[i];
    p.life -= p.decay * f;
    if(p.life <= 0){ flames.splice(i, 1); continue; }
    p.wob += p.wf * f;
    p.vx += Math.sin(p.wob) * 0.09 * f;   // 火焰的左右晃
    p.vy -= 0.010 * f;                        // 热气往上走
    p.vx *= Math.pow(0.90, f);
    p.x += p.vx * f;
    p.y += p.vy * f;

    const ci = p.life > 0.72 ? 0 : p.life > 0.48 ? 1 : p.life > 0.24 ? 2 : 3;
    const sz = p.size * (0.45 + 0.55 * p.life);
    sctx2.globalAlpha = Math.max(0, Math.min(1, p.life * 0.85));
    sctx2.drawImage(FLAME_SPRITES[ci], p.x - sz, p.y - sz, sz * 2, sz * 2);
  }
  sctx2.globalAlpha = 1;

  /* ── 画星星：极轻的呼吸（±3%），悬停可点物时再亮大一点 ── */
  const now = performance.now();
  const pulse = 1 + 0.03 * Math.sin(now / 260) + (starHover ? 0.14 : 0);
  const half = 25 * pulse;   // 星星显示半径：50 → 25（钟老师要求缩一半，2026-10-17）
  sctx2.drawImage(STAR_SPRITE, starX - half, starY - half, half * 2, half * 2);
  sctx2.globalCompositeOperation = 'source-over';

  /* ── 速度衰减：停手后甩尾自然收回来 ── */
  const d = Math.pow(0.86, f);
  svx *= d; svy *= d;
  if(Math.hypot(svx, svy) < 0.004){ svx = 0; svy = 0; }
}

export function mountSurface() {
  // Fallback for mobile WebViews without Pointer Events.
  (function(){
    if(window.PointerEvent) return;
    ['pointerdown','pointermove','pointerup','pointercancel','pointerleave'].forEach(function(name){
      var to = { pointerdown:'touchstart', pointermove:'touchmove',
                 pointerup:'touchend', pointercancel:'touchcancel',
                 pointerleave:'touchend' }[name];
      listenToWindow(to, function(e){
        var t = e.touches && e.touches[0] ? e.touches[0] : e.changedTouches && e.changedTouches[0];
        if(!t) return;
        var ev = new Event(name, { bubbles:true, cancelable:true });
        ev.clientX = t.clientX; ev.clientY = t.clientY;
        ev.pointerType = 'touch'; ev.isPrimary = true; ev.pointerId = 1;
        dispatchEvent(ev);
      }, { passive:true });
    });
    console.info('[UFEEL] 本机内核没有 Pointer Events，已启用触摸兼容层。');
  })();;

  cvs = document.getElementById('c');

  ctx = cvs.getContext('2d');

  bgDirty = true;

  curtainDirty = true;

  listenToWindow('resize', resize);;

  dark = false;

  lastX = null;

  lastY = null;

  dirX = 1;

  dirY = 0;

  foldLastT = 0;

  S_BAND_C = 0;

  S_BAND_W = 1;

  S_BAND2_C = 0;

  S_BAND2_W = 1;

  field = null;

  GW = 0;

  GH = 0;

  fcv = null;

  fctx = null;

  fimg = null;

  clothBorn = 0;

  lastMoveT = 0;

  sur = document.createElement('canvas');

  sctx = sur.getContext('2d');

  hotEl = document.getElementById('hot');

  tideCv = document.getElementById('tide');

  tctx = tideCv.getContext('2d');

  TW = 0;

  TH = 0;

  hotW = 0;

  tidePhase = 0;

  tideOn = false;

  LINEN_CV = (function(){
    const S = 6;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    g.clearRect(0, 0, S, S);
    g.fillStyle = 'rgba(255,255,255,.048)'; g.fillRect(0, 0, 1, S);   // 经：亮纱
    g.fillStyle = 'rgba(0,0,0,.135)';       g.fillRect(2, 0, 1, S);   // 经：暗纱
    g.fillStyle = 'rgba(255,255,255,.022)'; g.fillRect(4, 0, 1, S);
    g.fillStyle = 'rgba(0,0,0,.100)';       g.fillRect(0, 1, S, 1);   // 纬：暗纱
    g.fillStyle = 'rgba(255,255,255,.032)'; g.fillRect(0, 3, S, 1);
    g.fillStyle = 'rgba(0,0,0,.058)';       g.fillRect(0, 5, S, 1);
    for(let i = 0; i < 12; i++){
      const x = (Math.random() * S) | 0, y = (Math.random() * S) | 0;
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.055)' : 'rgba(0,0,0,.075)';
      g.fillRect(x, y, 1, 1);
    }
    return c;
  })();

  linenPat = null;

  curOpen = 0;

  curT = 0;

  listenToWindow('pointermove', function(e){
    /* 热区 = 左侧 1/4 屏。潮汐栏本身此刻可能只有 1/6~1/4 屏宽，
       但激活靠的是「鼠标在不在左 1/4」，不是「在不在这块 div 里」——
       否则栏宽一收窄，右边那截热区就永远进不去了。 */
    if(e.clientX < innerWidth * 0.25) tideEnter();
    else                             tideExit();
  }, { passive:true });;

  /* 触屏没有 hover：点一下热区即展开，点外面收起。 */
  listenToWindow('pointerdown', function(e){
    if(e.clientX < innerWidth * 0.25) tideEnter();
    else                             tideExit();
  }, { passive:true });;

  /* 窗口尺寸变化会改写 innerWidth*0.25 这个热区边界，
     重新判断一次当前鼠标是否还在热区里，避免 resize 后状态与画面不一致。 */
  listenToWindow('resize', function(){
    if(tideOn) tideExit();
  });;

  resize();;

  prevT = 0;

  lastDarkMode = false;

  requestFrame(loop);;

  /* 指针：鼠标 / 触摸 / 触控笔走同一入口。

     两种材质走两套交互：
       浅色（水）→ 每移动 28px 生成一圈同心圆涟漪
       深色（丝）→ 布面被推起：沿移动路径连续叠加隆起，褶皱连成一片 */
  cvs.addEventListener('pointermove', function(e){
    const x = e.clientX, y = e.clientY;

    if(lastX === null){
      lastX = x; lastY = y;
      /* 深色模式**不在这里建隆起**。
         首次进入时还没有方向，只能硬编码一个 —— 而那一团的底座方向
         与后续真实推移方向不一致，起点就会跳出一块与轨迹垂直的硬边
         （探针实测：起点 +4px 处高度从 0 直接跳到 0.43）。
         只记位置，等第二个点拿到真实方向后再由下面的路径采样统一建。 */
      if(!dark) spawn(x, y, 1);
      return;
    }

    const dx = x - lastX, dy = y - lastY;
    const moved = Math.hypot(dx, dy);
    const now = performance.now();
    if(moved < 1) return;

    /* 推移方向做平滑：布面褶皱的朝向跟着推移方向转，方向抖一下整片布就跟着歪一下，很假。

     🔴 平滑时必须防退化：180° 折返的瞬间 dir 与新方向几乎反向，
        `dirX + ndx*0.5` 的模长趋近 0，归一化后会产生一个**任意方向**
        的垃圾向量（探针实测：折返点处冒出 63 次 `0,1` 垂直方向的调用）。
        而底座是 260px 长条，一条垂直底座横在水平轨迹上 → 一块硬边。
        修法：模长太小时直接用新方向，不要归一化。 */
    let ndx = dx / moved, ndy = dy / moved;
    const dot = ndx * dirX + ndy * dirY;
    if(dot > 0.5){
      const px = dirX + ndx * 0.5, py = dirY + ndy * 0.5;
      const pl = Math.hypot(px, py);
      if(pl > 0.35){ dirX = px / pl; dirY = py / pl; }   // 接近反向 → 放弃平滑
      else { dirX = ndx; dirY = ndy; }
    } else {
      dirX = ndx; dirY = ndy;   // 反向 / 大幅转向：直接换向
    }

    if(dark){
      /* 深色模式丝绸静态化：鼠标不再推起褶皱（2026-10-17）。
         视觉反馈全部由星焰鼠标承担（独立监听，见 drawStar 模块）。 */
      lastX = x; lastY = y;
    }else{
      if(moved >= GAP){
        spawn(x, y, 1);
        lastX = x; lastY = y;
      }
    }
  }, { passive:true });;

  /* 按下即刻给一圈涟漪 / 顶起一块布。
     触屏上「点一下」只有 pointerdown/up、没有位移，
     只监听 pointermove 的话手机上点按完全没反应 —— 必须补这一条。 */
  cvs.addEventListener('pointerdown', function(e){
    if(dark){ /* 静态丝绸：按下不再顶起褶皱（2026-10-17） */ }
    else      spawn(e.clientX, e.clientY, 1);
    lastX = e.clientX; lastY = e.clientY;
    foldLastT = performance.now();
  }, { passive:true });;

  cvs.addEventListener('pointerleave', function(){
    lastX = null;
    lastY = null;
  });;

  starCv = document.getElementById('star');

  sctx2 = starCv.getContext('2d');

  SW2 = 0;

  SH2 = 0;

  listenToWindow('resize', sizeStar);;

  sizeStar();;

  STAR_SPRITE = (function(){
    const S = 256, c = S / 2, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');

    // ① 外圈大光晕
    const halo = g.createRadialGradient(c, c, 0, c, c, S * 0.46);
    halo.addColorStop(0.00, 'rgba(255,255,255,.62)');
    halo.addColorStop(0.20, 'rgba(226,238,255,.30)');
    halo.addColorStop(0.50, 'rgba(198,218,255,.10)');
    halo.addColorStop(1.00, 'rgba(198,218,255,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, S, S);

    // ② 横向芒线：又长又细的一道白光（参考图横芒的尾巴）
    const sg = g.createLinearGradient(c - 118, c, c + 118, c);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.5, 'rgba(255,255,255,.42)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sg;
    g.fillRect(c - 118, c - 3.5, 236, 7);
    const sg2 = g.createLinearGradient(c - 110, c, c + 110, c);
    sg2.addColorStop(0, 'rgba(255,255,255,0)');
    sg2.addColorStop(0.5, 'rgba(255,255,255,.75)');
    sg2.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sg2;
    g.fillRect(c - 110, c - 1, 220, 2);

    // ③ 四角星本体：竖芒长、横芒短，边向内凹（二次曲线控制点贴近中心）
    const lv = 92, lh = 54, k = 0.12;
    g.beginPath();
    g.moveTo(c, c - lv);
    g.quadraticCurveTo(c + lh * k, c - lv * k, c + lh, c);
    g.quadraticCurveTo(c + lh * k, c + lv * k, c, c + lv);
    g.quadraticCurveTo(c - lh * k, c + lv * k, c - lh, c);
    g.quadraticCurveTo(c - lh * k, c - lv * k, c, c - lv);
    g.closePath();
    const body = g.createRadialGradient(c, c, 0, c, c, lv);
    body.addColorStop(0.00, 'rgba(255,255,255,1)');
    body.addColorStop(0.45, 'rgba(244,249,255,.96)');
    body.addColorStop(1.00, 'rgba(206,226,255,.30)');
    g.shadowColor = 'rgba(255,255,255,.9)';
    g.shadowBlur = 20;
    g.fillStyle = body;
    g.fill();
    g.shadowBlur = 0;

    // ④ 中心过曝点
    const core = g.createRadialGradient(c, c, 0, c, c, 30);
    core.addColorStop(0, 'rgba(255,255,255,1)');
    core.addColorStop(0.55, 'rgba(255,255,255,.85)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = core;
    g.beginPath(); g.arc(c, c, 30, 0, Math.PI * 2); g.fill();

    return cv;
  })();

  FLAME_SPRITES = (function(){
    const cols = [
      [255, 251, 224],
      [255, 216, 128],
      [255, 142,  48],
      [214,  78,  28]
    ];
    return cols.map(function(rgb){
      const S = 64, c = S / 2, cv = document.createElement('canvas');
      cv.width = cv.height = S;
      const g = cv.getContext('2d');
      const grd = g.createRadialGradient(c, c, 0, c, c, c);
      grd.addColorStop(0.00, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',.95)');
      grd.addColorStop(0.30, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',.55)');
      grd.addColorStop(0.62, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',.16)');
      grd.addColorStop(1.00, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, S, S);
      return cv;
    });
  })();

  starX = -200;

  starY = -200;

  starOn = false;

  starDrawn = false;

  starHover = false;

  svx = 0;

  svy = 0;

  starLastT = 0;

  emitAcc = 0;

  listenToWindow('pointermove', starMove, { passive:true });;

  listenToWindow('pointerdown', function(e){ if(e.pointerType !== 'touch') starMove(e); }, { passive:true });;

  /* 悬停在可点元素上时，星星亮大一档，替代系统的小手光标 */
  listenToWindow('pointerover', function(e){
    if(!dark){ starHover = false; return; }
    const t = e.target;
    starHover = !!(t && t.closest && t.closest('button,a,textarea,input,select,[data-go]'));
  }, { passive:true });;

  document.documentElement.addEventListener('mouseleave', function(){ starOn = false; });;
}

export function mountThemeControls() {
  setTimeout(function(){ if (!dark) spawn(W / 2, H / 2, 1.7); }, 600);;

  /* 切换明暗：两套交互的残留数据要各自清掉，
     否则从水切到丝会看到一圈同心圆凭空出现在丝上面 */
  document.getElementById('btn').onclick = function(){
    dark = !dark;
    document.body.classList.toggle('dark', dark);
    ripples.length = 0;      // 清掉水的涟漪
    clearField();            // 清掉丝的隆起
    clothBorn = performance.now();
    lastX = null; lastY = null;
    starReset();          // 星焰鼠标随明暗切换一起复位（2026-10-17）
  };;
}
