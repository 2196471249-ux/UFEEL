import { ufStore } from '../storage';
import { listenToWindow } from './lifecycle';
import { callModel, friendlyError, getCfg } from './model.js';
import { dayKeyOf, ufScheduleMood } from './mood.js';
import { personaBarPaintTag } from './persona-ui.js';
import { ufAppendMemNote, ufPrepareTurn, ufTurn } from './personas.js';
import { pvAgreed, pvOpen } from './privacy.js';
import { logFail, saveRecord } from './records';
import { paintCfg, paintState, setEl, toggleSettings } from './settings.js';
import { dark, liftCloth, spawn } from './surface.js';

let padEl;
let boxEl;
let dayEl;
let tagEl;
let taEl;
const DAY_MS = 86400000;
let storyDay;
const TA_MIN = 24;
const TA_MAX = 120;
let dangoEl;
const ST_SOFT_MS = 3000;
const ST_AVOID_MS = 3000;
let dangoSt;
let dangoTimer;
let dangoHeld;
let queueEl;
let noteEl;
let queue;
let busy;
let seq;
let busyOnce;
let ufRunTask;
let noteTimer;
let replyEl;
let replyStick;
const TYPE_FRAME = 18;
const TYPE_FAST2 = 40;
const TYPE_FAST3 = 140;
const TYPE_PAUSE = '。！？，、；：.!?,';
const SINK_STEP = 22;
const SINK_MS = 380;
let tzBuf;
let tzPos;
let tzLine;
let tzNode;
let tzLines;
let tzTimer;
let tzFeeding;
let tzScrollAt;
let replyLines;
const UF_Q_OPEN = { '\u201c':1, '\u300c':1, '\u300e':1 };
const UF_Q_CLOSE = { '\u201d':1, '\u300d':1, '\u300f':1 };
let tzQSt;
let tzDoneCbs;
const UF_PII = [
  { id:'idcard', name:'身份证号', re:/\b\d{17}[\dXx]\b/ },
  { id:'bank',   name:'银行卡号', re:/\b\d{16,19}\b/ },
  { id:'phone',  name:'手机号',   re:/\b1[3-9]\d{9}\b/ },
  { id:'email',  name:'邮箱',     re:/[\w.+-]+@[\w-]+\.[\w.]+/ }
];
const UF_CRISIS = /(不想活|活不下去|自杀|自残|想死|死了算了|结束生命|没有意义了|撑不下去了)/;

/* Logo 的图片尺寸会在资源加载前预留布局空间。 */
function placePad(){
  const { bottom } = document.getElementById('logo').getBoundingClientRect();
  const gap = Math.max(12, Math.min(22, innerWidth * 0.014));
  padEl.style.top = `${bottom + gap}px`;
}

/* 当前叙事段的开始日（只存 Y-M-D，不存时刻） */
export function todayKey(){ const d = new Date(); return d.getFullYear() + '-' + (d.getMonth()+1) + '-' + d.getDate(); }

/* 本轮恒返回 true。将来接真模型时，把判断放进这里。 */
function isContinuable(prevText, newText){
  return true;
}

/* 午夜检查：页面开着跨过零点，归属日要自己跟上 */
function rollStoryIfNeeded(){
  const now = todayKey();
  if(now === storyDay) return;
  /* 跨过午夜了。默认延续（这轮语义判断恒真）→ 叙事段仍属于 storyDay，
     只是「今天」变了。若将来语义判断为断裂，改为 storyDay = now。 */
  updateDayLabel();
}

export function paintModelTag(){
  if(!tagEl) return;
  const c = getCfg();
  tagEl.textContent = c.demo ? '演示模式' : (c.model || '模型服务');
  tagEl.classList.toggle('demo', c.demo);
  tagEl.title = c.demo ? '使用内置回应 · 点击查看设置' : '查看模型服务设置';
}

function updateDayLabel(){
  const [Y, M, D] = storyDay.split('-').map(Number);
  const t = new Date(); t.setHours(0,0,0,0);
  const s = new Date(Y, M-1, D); s.setHours(0,0,0,0);
  const diff = Math.round((t - s) / DAY_MS);
  if(diff <= 0){
    dayEl.textContent = '记录到 今天';
    dayEl.classList.remove('past');
  }else{
    dayEl.textContent = '记录到 ' + M + '月' + D + '日 · 昨夜';
    dayEl.classList.add('past');
  }
}

function autoGrow(){
  taEl.style.height = 'auto';
  const contentH = taEl.scrollHeight;          // ← 内容全高（此刻 height 是 auto）
  const h = Math.min(TA_MAX, Math.max(TA_MIN, contentH));
  taEl.style.height = h + 'px';
  taEl.style.overflowY = contentH > TA_MAX ? 'auto' : 'hidden';
  /* 有内容 = 边框与阴影加深。这是唯一的「我写了东西」提示，
     没有「发送成功」弹窗，也不需要。 */
  boxEl.classList.toggle('has', taEl.value.trim().length > 0);
}

/* 温柔中点团子 → 计时暂停 */
function setDango(st, ms){
  dangoSt = st;
  dangoEl.setAttribute('data-st', st);
  clearTimeout(dangoTimer);
  dangoTimer = 0;
  dangoHeld = false;
  if(st === 'soft')   dangoTimer = setTimeout(function(){ if(!dangoHeld) setDango('want'); }, ST_SOFT_MS);
  if(st === 'avoid')  dangoTimer = setTimeout(function(){ if(!dangoHeld) setDango('want'); }, ST_AVOID_MS);
  /* think 的时长 = 模型真实返回时长 → 由任务5/6 的模型回调推进，不设上限 */
}

/* 温柔中点它 → 计时停在那。不点它就一直停着，直到下次提交。 */
function holdDango(){
  clearTimeout(dangoTimer);
  dangoTimer = 0;
  dangoHeld = true;
}

/* 空点击的临时反应：眨眼 + 轻轻歪头。
   独立的 class，播完摘掉 —— 不进状态机、不打断呼吸。 */
function dangoReact(){
  if(dangoEl.classList.contains('blink')) return;
  dangoEl.classList.add('blink');
  setTimeout(function(){
    dangoEl.classList.remove('blink');
    dangoEl.classList.add('tilt');
    setTimeout(function(){ dangoEl.classList.remove('tilt'); }, 640);
  }, 380);
}

/* 空点击时在团子位置泛一圈极轻的涟漪。
   按主题分流：浅色是水 → spawn 一圈涟漪；深色是丝 → 轻轻推一下布面。 */
function padRipple(){
  const r = dangoEl.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top  + r.height / 2;
  if(dark) liftCloth(x, y, 0, 1, 0.10);
  else    spawn(x, y, 0.30);
}

/* fn(text, day) → Promise<void> */
function queueRender(){
  const n = queue.length;
  queueEl.classList.toggle('on', n > 0);
  if(n === 0){ queueEl.innerHTML = ''; return; }

  let html = '';
  for(let i = 0; i < n; i++){
    const it = queue[i];
    html +=
      '<div class="q-row" data-id="' + it.id + '">' +
        '<span class="q-idx">' + (i+1) + '</span>' +
        '<div class="q-text"></div>' +
        '<textarea class="q-edit-box" rows="1"></textarea>' +
        '<span class="q-acts">' +
          '<button class="q-act" data-op="edit" title="编辑">' +
            '<svg viewBox="0 0 12 12"><path class="s" d="M2 10 L2 7.6 L8 1.6 L10.4 4 L4.4 10 Z"/></svg>' +
          '</button>' +
          '<button class="q-act" data-op="up" title="上移"' + (i===0?' disabled':'') + '>' +
            '<svg viewBox="0 0 12 12"><path class="s" d="M3 7.6 L6 4.4 L9 7.6"/></svg>' +
          '</button>' +
          '<button class="q-act" data-op="down" title="下移"' + (i===n-1?' disabled':'') + '>' +
            '<svg viewBox="0 0 12 12"><path class="s" d="M3 4.4 L6 7.6 L9 4.4"/></svg>' +
          '</button>' +
          '<button class="q-act" data-op="del" title="删除">' +
            '<svg viewBox="0 0 12 12"><path class="s" d="M3 3 L9 3 M6 3 L6 9.4 M4.4 3 L4.4 9.4 M7.6 3 L7.6 9.4"/></svg>' +
          '</button>' +
        '</span>' +
      '</div>';
  }
  queueEl.innerHTML = html;

  /* 🔴 文本必须用 textContent 写入，不能拼进 innerHTML：
     用户写的内容会变成 HTML 执行。这是注入，不是细节。 */
  const rows = queueEl.children;
  for(let i = 0; i < rows.length; i++){
    rows[i].querySelector('.q-text').textContent = queue[i].text;
  }
}

/* 队列里按 id 找下标。找不到返回 -1（说明这行已被删/移走，忽略该次操作）。 */
function qIndexOf(id){
  for(let i = 0; i < queue.length; i++) if(queue[i].id === id) return i;
  return -1;
}

function qMove(from, to){
  if(to < 0 || to >= queue.length) return;
  const it = queue.splice(from, 1)[0];
  queue.splice(to, 0, it);
}

/* 原地编辑：textarea 高度跟着内容长，避免出现内部滚动条 */
function toggleEdit(row, item){
  if(row.classList.contains('editing')){ commitEdit(row); return; }
  /* 只允许一行同时编辑 */
  const other = queueEl.querySelector('.q-row.editing');
  if(other) commitEdit(other);

  row.classList.add('editing');
  const ta = row.querySelector('.q-edit-box');
  ta.value = item.text;
  ta.style.height = 'auto';
  ta.style.height = Math.min(96, Math.max(20, ta.scrollHeight)) + 'px';
  /* 不自动聚焦到末尾之前 —— 用户点哪个图标就是哪个意图 */
  setTimeout(function(){ ta.focus(); }, 0);
}

function commitEdit(row){
  const id = parseInt(row.getAttribute('data-id'), 10);
  const i  = qIndexOf(id);
  if(i < 0) return;
  const ta = row.querySelector('.q-edit-box');
  const v  = ta.value.trim();
  row.classList.remove('editing');
  /* 编辑后为空 = 想删掉这一条 */
  if(v) queue[i].text = v;
  else  queue.splice(i, 1);
  queueRender();
}

function exitEdit(row){
  row.classList.remove('editing');
}

export function padNote(msg, ms){
  noteEl.textContent = msg;
  noteEl.classList.add('on');
  clearTimeout(noteTimer);
  noteTimer = setTimeout(function(){ noteEl.classList.remove('on'); }, ms || 3000);
}

/* true = 跟着最新一行走 */
function replySyncScroll(){
  const over = replyEl.scrollHeight - replyEl.clientHeight > 2;
  replyEl.classList.toggle('rep-scroll', over);
  return over;
}

/* 当前显示的行元素（供外部判空 / 清场） */

/* 把旧回应收走。
   🔴 装进一个 absolute 的 .r-old 里再沉：
      否则旧行要到 380ms 后才从 DOM 移除，这期间新行被顶在下面，
      移除的瞬间整段新回应会往上跳一下 —— 那一下比「一行行出现」更突兀。
      absolute 让旧行立刻脱离文档流，新回应从第一帧就占住正确的位置。 */
function tzClear(){
  const kids = Array.prototype.slice.call(replyEl.children);
  const stale = [];
  for(let i = 0; i < kids.length; i++){
    if(kids[i].className.indexOf('r-old') < 0) stale.push(kids[i]);
  }
  if(!stale.length) return;
  const box = document.createElement('div');
  box.className = 'r-old';
  const top = stale[0].offsetTop;
  for(let i = 0; i < stale.length; i++) box.appendChild(stale[i]);
  replyEl.insertBefore(box, replyEl.firstChild);
  box.style.top = top + 'px';
  stale.forEach(function(el, i){
    setTimeout(function(){ el.classList.add('sink'); }, i * SINK_STEP);
  });
  setTimeout(function(){ if(box.parentNode === replyEl) box.remove(); }, SINK_MS + 80);
}

/* 开新一轮：旧的沉下去，打字状态归零 */
function tzStart(){
  tzClear();
  tzBuf = ''; tzPos = 0;
  tzLine = null; tzNode = null;
  tzLines = [];
  replyLines = [];
  tzFeeding = true;
  tzQSt = { d:0, hold:'' };     /* AI 自称双引号：每轮状态归零 */
}

/* d=引号嵌套深度；hold=片末挂账的「我」 */

/* 整段文本一次性处理（存档用，状态从 0 开始，与流式结果逐字一致） */
function ufQuoteSelf(s){
  const st = { d:0, hold:'' };
  let out = ufQuoteChunk(String(s == null ? '' : s), st, true);
  if(st.hold) out += '\u201c\u6211\u201d';                  /* “我” */
  return out;
}

/* 增量处理一片文本。sealing=true 表示后面不会再来字。 */
function ufQuoteChunk(s, st, sealing){
  let out = '';
  if(st.hold){ s = st.hold + s; st.hold = ''; }
  for(let i = 0; i < s.length; i++){
    const ch = s.charAt(i);
    if(UF_Q_OPEN[ch]){ st.d++; out += ch; continue; }
    if(UF_Q_CLOSE[ch]){ if(st.d > 0) st.d--; out += ch; continue; }
    if(ch === '"'){ st.d = st.d ? 0 : 1; out += ch; continue; }
    if(ch === '\u6211' && st.d === 0){                      /* 我 */
      if(s.charAt(i + 1) === '\u4eec'){                     /* 们 */
        out += '\u201c\u6211\u4eec\u201d'; i++; continue;    /* “我们” */
      }
      if(i === s.length - 1 && !sealing){ st.hold = ch; continue; }
      out += '\u201c\u6211\u201d'; continue;                 /* “我” */
    }
    out += ch;
  }
  return out;
}

/* 投喂文本 —— 只管收，不管显示。显示的节奏由打字机自己定。 */
function tzFeed(s){
  if(!s) return;
  tzBuf += ufQuoteChunk(s, tzQSt, false);
  if(tzPos > 8192){ tzBuf = tzBuf.slice(tzPos); tzPos = 0; }   /* 别让字符串无限长 */
  tzKick(TYPE_FRAME);
}

function tzKick(delay){
  if(tzTimer) return;
  tzTimer = setTimeout(tzTick, delay == null ? TYPE_FRAME : delay);
}

function tzNewLine(){
  if(tzLine){ tzLine.classList.remove('live'); tzLine.classList.remove('wait'); }
  const el = document.createElement('span');
  el.className = 'r-line tz live';
  replyEl.appendChild(el);
  tzLines.push(el);
  replyLines = tzLines;
  tzLine = el;
  tzNode = null;
}

function tzPut(ch){
  if(!tzLine) tzNewLine();
  if(!tzNode){ tzNode = document.createTextNode(''); tzLine.appendChild(tzNode); }
  tzNode.appendData(ch);      /* 只改文本节点，不动整行的 innerHTML */
}

function tzScroll(){
  if(!replyStick) return;     /* 用户手动往上翻过 —— 不把他正在读的段落拖走 */
  const now = (window.performance && performance.now) ? performance.now() : Date.now();
  if(now - tzScrollAt < 60) return;   /* 节流：每帧读 scrollHeight 太浪费 */
  tzScrollAt = now;
  try{ replyEl.scrollTop = replyEl.scrollHeight; }catch(e){}
  replySyncScroll();
}

function tzTick(){
  tzTimer = null;
  if(tzPos >= tzBuf.length){
    /* 队列空了 */
    if(tzLine){
      if(tzFeeding){
        tzLine.classList.add('wait');       /* 还在等模型 → 光标硬闪 */
      }else{
        tzLine.classList.remove('live'); tzLine.classList.remove('wait');
        tzLine = null; tzNode = null;       /* 收工 → 光标收掉 */
        tzFireDone();                        /* 全部打完 → 触发挂起的回调 */
      }
    }
    replySyncScroll();
    return;
  }
  if(tzLine) tzLine.classList.remove('wait');

  const left = tzBuf.length - tzPos;
  const n = left > TYPE_FAST3 ? 3 : (left > TYPE_FAST2 ? 2 : 1);
  let last = '';
  for(let i = 0; i < n && tzPos < tzBuf.length; i++){
    const ch = tzBuf.charAt(tzPos++);
    last = ch;
    if(ch === '\n') tzNewLine();
    else tzPut(ch);
  }
  tzScroll();
  /* 句读处多停一帧半 —— 真实打字节奏，长句也有个换气的地方 */
  tzKick(TYPE_PAUSE.indexOf(last) >= 0 ? Math.round(TYPE_FRAME * 1.7) : TYPE_FRAME);
}

/* 流关闭：不再有字进来。队列里剩下的继续打完，打完打字机自己收光标。
   🔴 不能在这里立刻清 .live —— 字还没打完，
      清早了后半段就是一路不带光标地冒出来。 */
function tzSeal(){
  tzFeeding = false;
  /* 片末挂账的「我」后面不会再有字了 —— 冲成“我”再收工 */
  if(tzQSt.hold){ tzBuf += ufQuoteChunk('', tzQSt, true); }
  tzKick(0);
}

function tzWhenDone(cb){
  if(typeof cb !== 'function') return;
  if(!tzFeeding && tzPos >= tzBuf.length){ setTimeout(cb, 0); return; }
  tzDoneCbs.push(cb);
}

function tzFireDone(){
  if(tzFeeding || tzPos < tzBuf.length || !tzDoneCbs.length) return;
  const cbs = tzDoneCbs;
  tzDoneCbs = [];
  for(let i = 0; i < cbs.length; i++){ try{ cbs[i](); }catch(e){} }
}

/* 立刻清空（用于温柔中提交、回避） */
function clearReply(){
  tzStart();
  tzFeeding = false;      /* 没有后续内容了，队列空时光标直接收掉 */
}

/* 非流式一次性显示（网关不支持 stream 时走这里）。
   🔴 同样交给打字机，观感与流式一致。
   🔴 一个字都不许动：只按 \n 切行 —— 不 trim、不 filter、不排序、不合并。
      模型的分段、缩进、空行原样保留（「是什么内容就是什么内容」）。 */
function showReply(lines){
  const raw = Array.isArray(lines) ? lines.join('\n') : String(lines == null ? '' : lines);
  if(!raw.replace(/\s/g, '').length) return;
  replyStick = true;              /* 新的一轮回应，重新跟随底部 */
  tzStart();
  tzFeed(raw);
  tzSeal();                       /* 一次性给完：打完就收光标 */
}

function StreamOut(){
  let full = '';         /* 累积的完整文本（给上层存档 / 生成日记用） */

  /* 开新一轮。
     🔴 必须**按 DOM 清**，不能只清 replyLines。
        replyLines 只是「我记得我建过哪些行」，
        流式被中断、或者中途抛错时它会和真实 DOM 失同步——
        实测残留的半透明旧行会和新回应同时出现在面板上。 */
  function begin(){
    replyStick = true;          /* 新一轮回应，重新跟随底部 */
    tzStart();
    full = '';
  }

  /* 🔴 只管把字交进打字机的队列，**不直接上屏**。
       原来这里收到 delta 就立刻写 DOM，
       结果显示的节奏被网络的抖动牵着走 —— 模型一卡界面就一顿一顿。
       现在显示的节奏只由 TYPE_FRAME 决定，网络只负责「还有没有字」。 */
  function push(d){
    if(!d) return;
    full += d;
    tzFeed(d);
  }

  /* 流结束：队列里剩下的字继续打完，打完打字机自己收光标。
     🔴 返回的是**完整文本**，不等打字机 ——
        打字是显示层的事，跟存档、日记、情绪标注都无关。
     🔴 也**不能**在这里清 .live：字还没打完，
        清早了后半段就是一路不带光标地冒出来。 */
  function end(){ tzSeal(); return full; }

  /* 流失败：已经收到的部分是真的，留着打完 */
  function abort(){ tzSeal(); return full; }

  return { begin:begin, push:push, end:end, abort:abort,
           get text(){ return full; },
           get count(){ return tzLines.length; } };
}

/* padNote 的可读时长：危机提示要停久一点，一闪而过等于没写 */
function ufGate(text){
  const t = String(text || '');

  if(UF_CRISIS.test(t)){
    return {
      crisis:true, blocked:false, hits:[],
      note:'谢谢你说出来。如果你现在可能伤害自己，请尽量和信任的人待在一起。若危险就在眼前，请联系当地紧急服务，或请身边的人帮你联系。'
    };
  }

  const hits = UF_PII.filter(function(p){ return p.re.test(t); })
                    .map(function(p){ return p.name; });
  if(hits.length){
    return {
      crisis:false, blocked:true, hits:hits,
      note:'这段里像是含了' + hits.join('、') + '。发出去就收不回来了 —— 要先发出去吗？'
    };
  }
  return { crisis:false, blocked:false, hits:[], note:'' };
}

/* 提交入口（被 submitText 调用）。
   🔴 用函数声明而非 let 赋值 —— submitText 里会调用它，
      若放在后面用 let 声明，调用时落在 TDZ 里直接抛 ReferenceError。 */
function ufOnSubmit(text, day){
  busyOnce = true;
  if(busy){
    /* ① 思考中收到新提交 → 排队，不忽略 */
    queue.push({ id: ++seq, text: text, day: day });
    queueRender();
    return;
  }
  runTask(text, day);
}

/* 执行一个任务；完成后自动投入队列里的下一个
   🔴 `.then(fn, fn)` 两个回调都要给，不能只给一个 ——
      模型调用失败时会 reject，只写 `then(fn)` 的话
      busy 永远卡在 true、队列彻底死锁（后面全进不去）。 */
function runTask(text, day){
  busy = true;
  let p;
  try{
    p = (typeof ufRunTask === 'function') ? ufRunTask(text, day) : Promise.resolve();
  }catch(e){ p = Promise.reject(e); }
  Promise.resolve(p).then(step, step);

  function step(){
    busy = false;
    if(queue.length){
      /* 当前任务完成 → 队列里的下一个被投入执行，并从队列中删除 */
      const it = queue.shift();
      queueRender();
      /* 上一条若因失败进了回避，这条一开始就该回到思考 ——
         相当于规格里「回避中收到新提交 → 立刻结束回避，进入思考」。 */
      setDango('think');
      runTask(it.text, it.day);
    }else{
      /* 队列全部清空 → 温柔（只在真的处理过东西之后） */
      if(busyOnce){ busyOnce = false; dangoSoften(); }
    }
  }
}

/* 提交时的状态流转：把规格的优先级规则集中在一处。
   ② 温柔中提交 → 旧回应立刻消失，进入思考。

   🔴 注意「立刻消失」只针对**温柔态**。
      规格第六节说旧回应是在「新回应到达时」才开始下沉 ——
      思考态下旧回应要一直留到新回应回来为止（规格：「停留：一直显示，
      直到下一次提交后模型返回新回应」）。
      所以这里只在 soft 时清空，think / want 时不动它。 */
function dangoOnSubmit(){
  if(dangoSt === 'soft') clearReply();
  /* ①④⑤ 无论当前是思考/回避/期待，一律进入思考。
     思考中再提交时状态仍是 think（重设成 think 是幂等的），
     新内容进队列而不是被忽略。 */
  setDango('think');
}

/* 失败 / 越界 / Key 没填 → 回避（不显示回应、不弹错误） */
function dangoAvoid(){
  if(typeof clearReply === 'function') clearReply();
  setDango('avoid', ST_AVOID_MS);
}

/* 队列清空 → 温柔 3 秒 → 回到期待 */
function dangoSoften(){
  if(dangoSt !== 'think') return;      /* 队列没跑完就不许温柔 */
  setDango('soft', ST_SOFT_MS);
}

/* 重新可用（期待态）—— 任务5/6 在合适时机调用 */
function dangoWait(){ setDango('want'); }

/* ============================================================
   提交
   ------------------------------------------------------------
   回车提交，Shift+回车换行。

   🔴 中文输入法必须判 `e.isComposing`：
      拼音选词时按回车会先触发 keydown(Enter)，若直接提交，
      用户「shi」选完词要写的事就被吞掉了。
      这是中文输入场景下最容易被漏掉的一处。 */
function submitText(raw){
  if (!pvAgreed()) { pvOpen(); return false; }
  const text = raw.trim();
  if(!text){
    /* 空内容：不发送任何请求，不清空输入框。
       团子给一个轻微反应（眨眼/歪头），水面泛一圈极轻的涟漪。 */
    dangoReact();
    padRipple();
    return false;
  }

  /* 提交前的最后一次叙事判断（本轮恒延续，接口先留好） */
  if(!isContinuable(ufStore.get('lastText', ''), text)){
    storyDay = todayKey();
    ufStore.set('storyDay', storyDay);
  }
  ufStore.set('lastText', text);

  /* 状态流转（团子先动，再交给队列/模型） */
  dangoOnSubmit();

  /* 交给队列/模型处理。ufOnSubmit 用**函数声明**而非 let 赋值：
     声明会提升，下面 submitText 里的调用不会撞上 TDZ。 */
  ufOnSubmit(text, storyDay);

  /* 输入框清空、高度还原 */
  taEl.value = '';
  autoGrow();
  updateDayLabel();
  return true;
}

export function mountComposer() {
  padEl = document.getElementById('pad');

  boxEl = document.getElementById('box');

  dayEl = document.getElementById('day');

  tagEl = document.getElementById('modelTag');

  taEl = document.getElementById('ta');
}

export function mountComposerControls() {
  storyDay = ufStore.get('storyDay', todayKey());

  tagEl.addEventListener('click', function(){
    toggleSettings(true);
    if(typeof setEl !== 'undefined') setEl.scrollIntoView && setEl.scrollIntoView({ block:'nearest' });
  });;

  taEl.addEventListener('input', autoGrow);;

  dangoEl = document.getElementById('dango');

  dangoSt = 'want';

  dangoTimer = 0;

  dangoHeld = false;

  queueEl = document.getElementById('queue');

  noteEl = document.getElementById('padNote');

  queue = [];

  busy = false;

  seq = 0;

  busyOnce = false;

  ufRunTask = null;

  queueEl.addEventListener('click', function(e){
    const btn = e.target.closest('.q-act');
    if(!btn || btn.disabled) return;
    const row = btn.closest('.q-row');
    const id  = parseInt(row.getAttribute('data-id'), 10);
    const i   = qIndexOf(id);
    if(i < 0) return;

    const op = btn.getAttribute('data-op');
    if(op === 'del'){
      queue.splice(i, 1);
      if(!queue.length) exitEdit(row);
      queueRender();
      return;
    }
    if(op === 'up'  ){ qMove(i, i - 1); queueRender(); return; }
    if(op === 'down'){ qMove(i, i + 1); queueRender(); return; }
    if(op === 'edit'){ toggleEdit(row, queue[i]); return; }
  });;

  queueEl.addEventListener('keydown', function(e){
    if(e.target.classList.contains('q-edit-box')){
      if(e.key === 'Enter' && !e.shiftKey && !(e.isComposing || e.keyCode === 229)){
        e.preventDefault();
        commitEdit(e.target.closest('.q-row'));
      }else if(e.key === 'Escape'){
        /* Esc = 放弃这次编辑，原文不变 */
        const row = e.target.closest('.q-row');
        row.classList.remove('editing');
        queueRender();
      }
    }
  });;

  queueEl.addEventListener('input', function(e){
    if(e.target.classList.contains('q-edit-box')){
      const ta = e.target;
      ta.style.height = 'auto';
      ta.style.height = Math.min(96, Math.max(20, ta.scrollHeight)) + 'px';
    }
  });;

  noteTimer = 0;

  replyEl = document.getElementById('reply');

  replyStick = true;

  replyEl.addEventListener('scroll', function(){
    /* 离底部 24px 以内都算「贴着底」，继续自动跟随 */
    replyStick = (replyEl.scrollHeight - replyEl.scrollTop - replyEl.clientHeight) < 24;
  }, {passive:true});;

  if(window.ResizeObserver){
    new ResizeObserver(function(){ replySyncScroll(); }).observe(replyEl);
  };

  listenToWindow('resize', function(){ replySyncScroll(); });;

  tzBuf = '';

  tzPos = 0;

  tzLine = null;

  tzNode = null;

  tzLines = [];

  tzTimer = null;

  tzFeeding = false;

  tzScrollAt = 0;

  replyLines = [];

  tzQSt = { d:0, hold:'' };

  tzDoneCbs = [];
}

export function initializeChatRunner() {
  /* 接上模型：这就是队列的执行入口 */
  ufRunTask = async function(text, day){
    if (!pvAgreed()) return;
    /* 🔴 闸门必须在**发送之前**。原文一旦上传，再提示就晚了。 */
    const gate = ufGate(text);
    if(gate.crisis){
      /* 危机：先说人话，再谈别的。这一条不送模型 —— 不是拒绝服务，
         是不让一段需要真人介入的话被一段规则化文本接住。 */
      dangoAvoid();
      padNote(ufQuoteSelf(gate.note), 5200);
      logFail('危机提示（未发送）', gate.note);
      saveRecord(text, day, '', { crisis:true });
      throw { ufCrisis:true, message:gate.note };
    }
    if(gate.blocked){
      /* 敏感信息：提示但不拦。
         🔴 为什么不直接拦下（参考站是拦的）：
            这里是**书写区**，不是倾诉对象。他写「今天去了医院，
            病历号 1234567890123456」是他真实的日常。
            拦死等于告诉他「你的生活里有不能写的东西」。
            正确做法是告诉他「这段发出去就收不回来了」，
            让他自己决定 —— 决定权必须在写的人手里。 */
      dangoAvoid();
      padNote(ufQuoteSelf(gate.note), 5200);
      logFail('脱敏提示（未发送）', gate.note);
      saveRecord(text, day, '', { pii:gate.hits });
      throw { ufPII:true, message:gate.note };
    }

    /* 发送前先定好本轮人格（自动模式在此判场景）与入选记忆；
       演示模式不发请求，但人格条的「自动 · xxx」状态小字照样更新。 */
    ufPrepareTurn(text);
    if(typeof personaBarPaintTag === 'function'){ try{ personaBarPaintTag(); }catch(e){} }

    const out = StreamOut();
    try{
      const r = await callModel(text, out);
      /* 成功：记录保存（流已把内容显示出来了，这里不再调showReply）。
         🔴 存档时同样过一道自称双引号（从完整文本重算，与屏幕逐字一致），
         回顾页里看到的回答才不会和当时不一样。 */
      if (!saveRecord(text, day, ufQuoteSelf(r))) padNote('这次对话未能保存到浏览器。');
      /* 记忆附注：等打字机打完再挂，避免插到回复半截的位置 */
      if(typeof ufAppendMemNote === 'function'){
        try{ tzWhenDone(function(){ ufAppendMemNote(ufTurn); }); }catch(e){}
      }
      /* 这一天的叙事可能到这里就收尾了 —— 排一次情绪标注，
         5 秒内没有新的输入才真的发请求（详见 ufScheduleMood） */
      ufScheduleMood(storyDay || dayKeyOf(Date.now()));
      if(typeof paintCfg === 'function') paintCfg();     /* 让状态行更新 */
      return r;
    }catch(err){
      if(err && err.ufNoKey){
        padNote('模型服务尚未配置，可以在设置里开启演示模式。');
      }else{
        logFail('模型调用失败', err);
        /* 把最近一次失败原因挂到设置面板的状态行上 ——
           不用弹窗、不打断书写流程，但打开设置就能看到。 */
        if(typeof paintState === 'function')
          paintState('bad', '上次调用失败 · ' + friendlyError(err));
      }
      /* 记录不保存（Key 没填 / 闸门拦下时）；网络失败时保存用户写下的部分，
         但不写回应 —— 他写下的东西不该因为网络问题丢掉。 */
      if(!(err && (err.ufNoKey || err.ufCrisis || err.ufPII))) saveRecord(text, day, '');
      dangoAvoid();
      throw err;
    }
  };;
}

export function mountChatInput() {
  dangoEl.addEventListener('click', function(){
    /* ③ 温柔中点它 = 暂停计时，停在那，不提交 */
    if(dangoSt === 'soft'){ holdDango(); return; }
    /* 点它 = 提交，与回车完全等价 */
    submitText(taEl.value);
  });;

  setDango('want');;

  taEl.addEventListener('keydown', function(e){
    if(e.key !== 'Enter') return;
    /*输入法选词中 → 让它选词，不提交 */
    if(e.isComposing || e.keyCode === 229) return;
    /* Shift + 回车 = 换行（textarea 的默认行为） */
    if(e.shiftKey) return;
    e.preventDefault();
    submitText(taEl.value);
  });;

  listenToWindow('resize', placePad);
  placePad();

  updateDayLabel();;

  autoGrow();;

  /* 午夜巡检：每 30 秒看一眼日期，跨零点时自动把归属日切到「昨夜」。
     不写 setInterval(…, 60000) 之外的东西 —— 频率再高只是白跑。 */
  setInterval(rollStoryIfNeeded, 30000);;
}
