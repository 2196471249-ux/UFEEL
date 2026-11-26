import { ufStore } from '../storage';
import { padNote } from './composer.js';
import { ufDayTips, ufDiaryHTML, ufDiaryOf, ufGenDiary, ufTipsTitleLocal } from './diary.js';
import { dayKeyOf, ufDaySeries, ufSmoothPath, ufStats } from './mood.js';
import { UF_LAYERS, ufMemories, ufRemoveMemory, ufSetRemember } from './records';
import { relaxState, rxStop, ufRelaxHTML } from './relax.js';
import { reviewState, rvEnsureMoods, rvEsc, rvGearBoxHTML, rvMount, rvStop } from './review.js';
import { toggleSettings } from './settings.js';
import { resetTalkPanel, ufTalkHTML } from './talk.js';

export let histEl;
let curSect;
const UF_SECT_NAME = { review:'回顾', history:'历史记录', memory:'记忆', diary:'手账', talk:'找人聊', relax:'放松一下' };
let ufLayerPick;

export function fmtDay(key){
  const p = String(key).split('-');
  return p.length === 3 ? (parseInt(p[1],10) + '月' + parseInt(p[2],10) + '日') : key;
}

export function renderHistory(){
  const all = ufStore.get('records', []);
  const st = ufStats(30);
  const parts = [];
  /* 与 DOM 里 .h-turn .h-txt 一一对应的文本，渲染完按同一个顺序回填。
     🔴 现在是「我说的 + 团子回的」交错，不能再用「all 里第 i 条」去对 ——
        有的记录没有回应，序号会整体错位。 */
  const hFill = [];

  /* ---- 面板标题：说明现在看的是哪一个板块 ---- */
  const sect = curSect || 'review';
  parts.push('<div class="rv-title">' + (UF_SECT_NAME[sect] || '') + '</div>');

  /* ---- 【回顾】齿轮轮系：一天一个轮子，点开看那天的情绪 ---- */
  if(sect === 'review') parts.push(rvGearBoxHTML());

  /* ---- 【手账】那一天的日记 ---- */
  if(sect === 'diary') parts.push(ufDiaryHTML());
  /* ---- 【找人聊】三层：客服 / 免费心理咨询 / 专业咨询 ---- */
  if(sect === 'talk') parts.push(ufTalkHTML());
  /* ---- 【放松一下】呼吸引导 ---- */
  if(sect === 'relax') parts.push(ufRelaxHTML());

  /* ---- 【历史记录】统计格 ---- */
  if(sect === 'history') parts.push('<div class="rv-stats">' +
    '<div class="rv-stat"><div class="rv-n">' + st.total + '</div><div class="rv-l">近 30 天</div></div>' +
    '<div class="rv-stat"><div class="rv-n">' + st.streak + '</div><div class="rv-l">连续记录</div></div>' +
    '<div class="rv-stat"><div class="rv-n">' + st.all + '</div><div class="rv-l">一共写下</div></div>' +
    '<div class="rv-stat"><div class="rv-n">' + st.memCount + '</div><div class="rv-l">让它记住</div></div>' +
  '</div>');

  /* ---- 【历史记录】条数曲线 ---- */
  if(sect !== 'history'){
    /* 别的板块不画曲线 —— 它讲的是「写了多少」，属于历史记录 */
  }else if(st.total === 0){
    /* 🔴 一条数据都没有时不画图。
       全是 0 的曲线会渲染成贴底的一条直线，占着一大块空白，
       看起来像「渲染坏了」而不是「还没开始」。直接说话更清楚。 */
    parts.push('<div class="rv-curve"><div class="h-empty">' +
      '还没有可以画的东西。写下的第一句话就会开始有东西长出来。</div></div>');
  }else{
    const W = 600, H = 130, PAD = 14;
    const days = ufDaySeries(30);
    const max = Math.max(1, Math.max.apply(null, days.map(function(d){ return d.n; })));
    const pts = days.map(function(d, i){
      return [ (i/(days.length-1))*W, H - PAD - (d.n/max)*(H - PAD*2) ];
    });
    const line = ufSmoothPath(pts);
    const area = line + 'L' + W + ' ' + H + 'L0 ' + H + 'Z';
    parts.push('<div class="rv-curve">' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="近 30 天每天说几句">' +
        '<defs><linearGradient id="ufRvFill" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="rgba(255,233,168,.40)"/>' +
          '<stop offset="100%" stop-color="rgba(255,233,168,0)"/>' +
        '</linearGradient></defs>' +
        '<line x1="0" y1="' + (H-PAD) + '" x2="' + W + '" y2="' + (H-PAD) + '" ' +
              'stroke="rgba(26,26,26,.10)" stroke-width="1"/>' +
        '<path d="' + area + '" fill="url(#ufRvFill)"/>' +
        '<path d="' + line + '" fill="none" stroke="rgba(26,26,26,.55)" stroke-width="1.4" ' +
              'stroke-linecap="round" stroke-linejoin="round"/>' +
        /* 数据点只点在真有记录的日子上。
           空白日留白本身就是信息 —— 那天没说话，
           不需要被补成一条平滑的线。 */
        days.map(function(d, i){
          if(!d.n) return '';
          return '<circle cx="' + pts[i][0].toFixed(1) + '" cy="' + pts[i][1].toFixed(1) +
                 '" r="2.6" fill="#FFE9A8" stroke="rgba(26,26,26,.55)" stroke-width="1">' +
                 '<title>' + d.key + ' · ' + d.n + ' 句</title></circle>';
        }).join('') +
      '</svg>' +
      '<div class="rv-x"><span>' + days[0].key.slice(5) + '</span>' +
        '<span>每天说几句 —— 不打分，只数说了多少次</span>' +
        '<span>' + days[days.length-1].key.slice(5) + '</span></div>' +
    '</div>');
  }

  /* ---- 【记忆】团子到底记住了什么 ---- */
  const mems = ufMemories();
  const remembered = new Set(mems.map(memory => memory.sourceId));
  if(sect === 'memory'){
    parts.push('<div class="rv-sec"><div class="rv-sh">它记住的</div>');
    if(!mems.length){
    parts.push('<div class="h-empty">还没让它记住任何事。' +
      '在下面每条记录右边点「让它记住」，它才会知道。</div>');
  }else{
    for(let li = 0; li < UF_LAYERS.length; li++){
      const L = UF_LAYERS[li];
      const inL = mems.filter(function(m){ return m.layer === L.id; });
      if(!inL.length) continue;
      parts.push('<div class="rv-layer"><div class="rv-layer-n">' + L.name + '</div>');
      for(let i = 0; i < inL.length; i++){
        parts.push('<div class="rv-mem" data-id="' + inL[i].id + '">' +
          '<div class="rv-mem-t"></div>' +
          '<button class="rv-x-del" title="让它忘掉这一条">忘掉</button></div>');
      }
      parts.push('</div>');
    }
  }
  parts.push('</div>');
  }

  /* ---- 【历史记录】那时的你 ---- */
  const old = all.filter(function(r){ return Date.now() - r.t > 7 * 86400000; });
  if(sect === 'history'){
    parts.push('<div class="rv-sec"><div class="rv-sh">那时的你</div>');
    if(!old.length){
    parts.push('<div class="h-empty">还没有七天前写下的东西。' +
      '攒得久一点再回来，这里会把当时写的翻给你看。</div>');
  }else{
    for(let i = old.length - 1; i >= 0 && i >= old.length - 4; i--){
      parts.push('<div class="rv-then"><div class="rv-then-t"></div>' +
        '<div class="rv-then-d"></div></div>');
    }
  }
  parts.push('</div>');
  }

  /* ---- 【历史记录】写过的：按叙事段分组 ---- */
  if(sect === 'history' && all.length){
    const segs = [];
    const idx = {};
    for(let i = 0; i < all.length; i++){
      const r = all[i];
      const k = r.story || r.day || '';
      if(!(k in idx)){ idx[k] = segs.length; segs.push({ key:k, items:[] }); }
      segs[idx[k]].items.push(r);
    }
    parts.push('<div class="rv-sec"><div class="rv-sh">写过的</div>');
    for(let s = 0; s < segs.length; s++){
      parts.push('<div class="h-seg"><div class="h-seg-head">' + fmtDay(segs[s].key) + '</div>');
      for(let i = 0; i < segs[s].items.length; i++){
        const r = segs[s].items[i];
        parts.push('<div class="h-turn me" data-t="' + r.t + '">' +
          '<span class="h-who">' + (r.flag ? '·' : '我') + '</span>' +
          '<span class="h-txt"></span>' +
          (r.flag ? '' : '<button class="rv-remember' + (remembered.has(r.t) ? ' on' : '') + '">' +
            (remembered.has(r.t) ? '已让它记住' : '让它记住') + '</button>') + '</div>');
        hFill.push(r.text || '');

        /* ---- 团子的回应（2026-10-11 加）----
           原来这一页只放他写下的。现在连回应一起放，
           一问一答才读得出「那句话是接着什么说出来的」。
           🔴 闸门拦下的记录没有回应（r.reply 是空），自然也就没有这一行。
           🔴 回应**不给**「让它记住」—— 记忆只记他自己的话，
              记下团子说的话，等于让他以为那是自己讲过的。
           🔴 长回应先收成 4 行：一次 60 条的清单会把「写过的」整页撑爆。
              全文在手账的附件里，那一页才是它该待的地方。 */
        const rep0 = String(r.reply || '');
        if(rep0){
          const long0 = rep0.length > 150 || rep0.split('\n').length > 4;
          parts.push('<div class="h-turn ai' + (long0 ? ' clamp' : '') + '">' +
            '<span class="h-who">团</span>' +
            '<span class="h-txt"></span>' +
            (long0 ? '<button class="h-more" data-act="more">展开</button>' : '') +
          '</div>');
          hFill.push(rep0);
        }

        if(r.flag){
          parts.push('<div class="h-note">' +
            (r.flag.crisis ? '这段触发了紧急提示，没有发送出去。'
                           : '这段含疑似' + rvEsc((r.flag.pii || []).join('、')) + '，没有发送出去。') +
            '</div>');
        }
      }
      parts.push('</div>');
    }
    parts.push('</div>');
  }

  histEl.innerHTML = parts.join('');

  /* 🔴 文本一律 textContent 写入 —— 记录来自用户输入、回应来自模型，都不可信。
     顺序与 hFill 一致：一条「我说的」后面紧跟着它的回应。 */
  const rows = histEl.querySelectorAll('.h-turn .h-txt');
  for(let i = 0; i < rows.length && i < hFill.length; i++) rows[i].textContent = hFill[i];

  const memEls = histEl.querySelectorAll('.rv-mem-t');
  for(let i = 0; i < memEls.length; i++){
    const mid = memEls[i].parentNode.getAttribute('data-id');
    const m = mems.filter(function(x){ return x.id === mid; })[0];
    if(m) memEls[i].textContent = m.text;
  }
  const thenT = histEl.querySelectorAll('.rv-then-t');
  const thenD = histEl.querySelectorAll('.rv-then-d');
  const oldAsc = old.slice().sort(function(a,b){ return a.t - b.t; });
  for(let i = 0; i < thenT.length && i < oldAsc.length; i++){
    thenT[i].textContent = oldAsc[i].text;
    thenD[i].textContent = fmtDay(dayKeyOf(oldAsc[i].t));
  }

  /* 日记正文一样走 textContent —— 它来自模型，同样不可信 */
  const dyPages = histEl.querySelectorAll('.dy-page');
  for(let i = 0; i < dyPages.length; i++){
    const el = dyPages[i].querySelector('.dy-body[data-role="txt"]');
    if(!el) continue;
    const rec = ufDiaryOf(dyPages[i].getAttribute('data-day'));
    if(rec && rec.text) el.textContent = rec.text;
  }

  /* 手账附件：标题与清单正文同样走 textContent —— 清单来自模型，不可信 */
  const dyAtts = histEl.querySelectorAll('.dy-att');
  for(let i = 0; i < dyAtts.length; i++){
    const page = dyAtts[i].closest('.dy-page');
    if(!page) continue;
    const d = page.getAttribute('data-day');
    const tips = ufDayTips(d);
    if(!tips) continue;
    const rec = ufDiaryOf(d);
    const ttl = (rec && rec.ttl) || ufTipsTitleLocal(tips);
    const th = dyAtts[i].querySelector('[data-role="att-t"]');
    const tb = dyAtts[i].querySelector('[data-role="att-b"]');
    if(th) th.textContent = '附 · ' + (ttl || (tips.n + ' 条'));
    if(tb) tb.textContent = tips.body;
  }

  /* 齿轮的 DOM 每次都重建，这里重新挂动画与事件 */
  rvMount();
}

function ufPickLayer(recT){
  const L = ufLayerPick || UF_LAYERS[0];
  ufLayerPick = L;
  if (ufSetRemember(recT, true, L.id)) padNote('它会记住这一条 · ' + L.name);
}

/* 🔴 面板是**共用的**：同一个容器，装哪个板块取决于 curSect。
     点另一个板块时换内容而不收起；点当前板块才收起。
     这样「一个导航项 = 一块内容」，不会一路往下堆。 */
export function toggleHistory(on, sect){
  let want;
  if(on !== undefined){
    want = on;
  }else{
    const open = histEl.classList.contains('on');
    if(!open)                       want = true;    /* 没开 → 开 */
    else if(sect && sect !== curSect) want = true;  /* 开着但是别的板块 → 换内容，仍开着 */
    else                            want = false;   /* 同一个板块 → 收起 */
  }
  if(sect && sect !== curSect){
    /* 换板块：清掉上一个板块的遗留状态（比如开着的饼图） */
    reviewState.rvOpenDay = ''; reviewState.rvPage = 0;
    /* 🔴 找人聊要退回第一层。
       上次停在「预约表单」里，下次点进来直接落在半山腰会很莫名。 */
    if(sect === 'talk'){
      resetTalkPanel();
    }
    /* 🔴 换板块就退出呼吸练习。
       圆环的 rAF 是全局的，面板内容换了它还在跑，
       会在后台一直烧 CPU，而且回来时状态对不上。 */
    rxStop(); relaxState.rxDone = 0;
  }
  if(sect) curSect = sect;
  if(want) renderHistory();
  histEl.classList.toggle('on', want);
  if(want) toggleSettings(false);           /* 两者互斥 */
  /* 打开时滚回顶部 —— 上次看的是底部位置，直接展开会停在半截 */
  if(want) histEl.scrollTop = 0;
  /* 收起时停掉齿轮的 rAF —— 看不见了就别烧 CPU */
  if(!want){ rvStop(); reviewState.rvHover = false; rxStop(); }
  else if(curSect === 'review') rvEnsureMoods();
}

export function mountHistoryPanel() {
  histEl = document.getElementById('history');
}

export function initializePanelSelection() {
  curSect = '';
}

export function mountPanelControls() {
  /* 「让它记住」/「忘掉」两个动作 */
  histEl.addEventListener('click', function(e){
    const t = e.target;

    /* 长回应：展开 / 收起全文 */
    const hm = t.closest && t.closest('.h-more');
    if(hm){
      const row = hm.closest('.h-turn.ai');
      if(row){
        const clamped = row.classList.toggle('clamp');
        hm.textContent = clamped ? '展开' : '收起';
      }
      return;
    }

    /* 手账：写成日记 / 重写 */
    const dyb = t.closest && t.closest('.dy-btn');
    if(dyb){
      /* 🔴 「去设置」引导钮在黄条里、不在任何 .dy-page 里，
         必须在 page 判空之前处理，否则永远走不到。 */
      if(dyb.getAttribute('data-act') === 'cfg'){
        toggleSettings(true);
        return;
      }
      const page = dyb.closest('.dy-page');
      if(!page) return;
      dyb.disabled = true;
      ufGenDiary(page.getAttribute('data-day'), dyb.getAttribute('data-act') === 're');
      return;
    }

    const rm = t.closest && t.closest('.rv-remember');
    if(rm){
      const row = rm.closest('.h-turn');
      const recT = parseInt(row.getAttribute('data-t'), 10);
      if (ufMemories().some(memory => memory.sourceId === recT)) ufSetRemember(recT, false);
      else ufPickLayer(recT);
      renderHistory();
      return;
    }
    const del = t.closest && t.closest('.rv-x-del');
    if(del){
      const mid = del.parentNode.getAttribute('data-id');
      ufRemoveMemory(mid);
      renderHistory();
    }
  });;

  ufLayerPick = null;
}
