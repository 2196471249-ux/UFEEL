import { requestModel } from '../model-client';
import { ufStore } from '../storage';
import { friendlyError, getCfg, modelResponseError, pickReply } from './model.js';
import { dayKeyOf } from './mood.js';
import { fmtDay, histEl, renderHistory } from './panels.js';
import { pvAgreed } from './privacy.js';
import { logFail, modelRecords } from './records';
import { ufUse } from './usage.js';

let UF_DIARY_SYS;
const UF_ITEM_RE = /^\s*(?:\d{1,3}\s*[.、)．]|[（(]\d{1,3}[）)]|[-—–•·*※]|[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]|[一二三四五六七八九十]{1,3}\s*[、.])\s*\S/;
let UF_TTL_SYS;
let ufDiaryWhy;
let dyBusy;

/* 🔴 同一个字符连着出现 4 次以上（wwwwwwww、。。。。、！！！！！、55555），
      折叠成 3 个再喂给模型。
      两个原因：一，那一串的长度只是他打字时的状态，不是内容，
      留着只会诱导模型照抄；二，省 token。
      只折「单字符连重复」，不碰正常的词 —— 「好好好」这种是强调，折成 3 个也还在。 */
function ufSquash(s){
  return String(s).replace(/(.)\1{3,}/g, function(m, c){ return c + c + c; });
}

/* 取一段文本里最长的那一段「连续列表」 */
function ufListBlock(str){
  const lines = String(str || '').split('\n');
  let best = null, cur = null;
  for(let i = 0; i < lines.length; i++){
    const t = lines[i].trim();
    if(t && UF_ITEM_RE.test(t)){
      if(!cur) cur = { lines:[] };
      cur.lines.push(t);
    }else if(cur){
      if(!best || cur.lines.length > best.lines.length) best = cur;
      cur = null;
    }
  }
  if(cur && (!best || cur.lines.length > best.lines.length)) best = cur;
  if(!best || best.lines.length < 3) return null;
  const body = best.lines.join('\n');
  /* 🔴 门槛是 20 个非空白字符，不能再高。
     实测 40 会把「1. 先深呼吸三次 / 2. 喝一口温水 / 3. 把手机放远一点」
     这种真实的三条建议漏掉 —— 短建议恰恰是最常见的那种。
     20 挡得住的是「1. 嗯 / 2. 哦 / 3. 好」这种凑出来的三行。 */
  if(body.replace(/\s/g, '').length < 20) return null;
  return { n:best.lines.length, body:body };
}

/* 某叙事日里收到的那份清单（条目最多的一段），连着他当时的问句一起带出来 */
export function ufDayTips(day){
  const all = modelRecords();
  let best = null, ask = '';
  for(let i = 0; i < all.length; i++){
    const r = all[i];
    const k = r.story || r.day || dayKeyOf(r.t);
    if(k !== day) continue;
    const b = ufListBlock(r.reply || '');
    if(!b) continue;
    if(!best || b.n > best.n || (b.n === best.n && b.body.length > best.body.length)){
      best = b; ask = r.text || '';
    }
  }
  if(!best) return null;
  return { n:best.n, body:best.body, ask:ask };
}

/* 取某个叙事日里他自己写下的全部文字（回应不在内） */
function ufDayText(day){
  const all = modelRecords();
  let s = '';
  for(let i = 0; i < all.length; i++){
    const r = all[i];
    const k = r.story || r.day || dayKeyOf(r.t);
    if(k !== day) continue;
    const t = (r.text || '').trim();
    if(!t) continue;
    s += t + '\n';
  }
  return ufSquash(s.slice(0, 6000));
}

export function ufDiaryOf(day){
  return (ufStore.get('diaries', {}) || {})[day] || null;
}

/* 那天最近一次生成是否失败了（10 分钟内有效，过期不再吓人）。
   返回失败记录对象（含 why），没失败返回 null。 */
function ufDiaryFailed(day){
  const e = ufStore.get('diaryErr', null);
  return (e && e.day === day && (Date.now() - e.at) < 600000) ? e : null;
}

function ufDiaryFp(s){
  /* 🔴 加盐：prompt 改过一版就换盐，所有旧日记作废重算。
     否则改了 prompt，界面上还挂着上一版味道的旧文字，
     你会以为「改了没用」。
     d1 → d2：这一版从「誊写」改成「归纳」，旧的那批得重来。
     d2 → d3：加了「那天收到过清单的话，用一句收到来写」，旧的那批得重来。 */
  const t = 'd3|' + s;
  let h = 0;
  for(let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  return String(h);
}

/* 指纹要看的东西：他写下的 + 那天收到的清单。
   🔴 清单也得进指纹 —— 只认文字的话，
      后来又收到一份清单，日记里那句「收到了」不会自己长出来。 */
function ufDayFpSrc(day){
  const t = ufDayTips(day);
  return ufDayText(day) + '\n§tips§' + (t ? t.body.slice(0, 300) : '');
}

/* 有记录的叙事日，新的在前 */
function ufDiaryDays(){
  const all = ufStore.get('records', []);
  const seen = {}, out = [];
  for(let i = 0; i < all.length; i++){
    const k = all[i].story || all[i].day || dayKeyOf(all[i].t);
    if(seen[k]) continue;
    seen[k] = 1; out.push(k);
  }
  out.sort(function(a, b){ return a < b ? 1 : (a > b ? -1 : 0); });
  return out.slice(0, 12);
}

async function ufAskTipsTitle(ask, head){
  const c = getCfg();
  try{
    const response = await requestModel({
      purpose:'title',
      messages:[
        { role:'system', content:UF_TTL_SYS },
        { role:'user', content:'他当时说的是：' + ask + '\n\n清单开头几行：\n' + head }
      ]
    });
    if(!response.ok) throw await modelResponseError(response);
    const j = await response.json();
    ufUse(j.model || c.model, j.usage, true, '');
    let t = String(pickReply(j).text || '').trim();
    /* 模型偶尔会自己带上「标题：」或者书名号 —— 剥掉再用，不要整条丢掉 */
    t = t.replace(/^标题\s*[:：]\s*/, '')
         .replace(/[《》〈〉「」『』【】"'']/g, '')
         .replace(/\s+/g, ' ')
         .trim();
    if(t.length > 24) t = t.slice(0, 24);
    return t;
  }catch(error){
    if(!error?.ufNoKey) ufUse(c.model, null, false, friendlyError(error));
    logFail('附件标题生成失败', error);
    return '';
  }
}

/* 标题的本地兜底：拿不到就从他当时的问句里剥一句出来。
   剥不干净就退回「N 条」—— 宁可朴素，不要编。 */
export function ufTipsTitleLocal(tips){
  let t = String((tips && tips.ask) || '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^(帮我|给我|能不能|可不可以|麻烦|请|想要|我想|我要|你来|给我来)/, '')
       .replace(/^(列|写|生成|整理|出|做|给|说|讲|推荐|想)/, '')
       .replace(/[吧呢啊呀嘛。！？?!，,、；;]*$/, '')
       .trim();
  if(t.length >= 4 && t.length <= 24) return t;
  return tips ? (tips.n + ' 条') : '';
}

async function ufAskDiary(day, txt, ttl){
  const c = getCfg();
  const attachment = ttl ? ('\n\n那天他还收到过一份《' + ttl + '》。只需在末尾另起一段提到收到过这份清单。') : '';
  try{
    const response = await requestModel({
      purpose:'diary',
      messages:[
        { role:'system', content:UF_DIARY_SYS },
        { role:'user', content:'日期：' + day + '\n\n他那天写下的：\n' + txt + attachment }
      ]
    });
    if(!response.ok) throw await modelResponseError(response);
    const data = await response.json();
    const result = String(pickReply(data).text || '').trim();
    ufUse(data.model || c.model, data.usage, true, '');
    ufDiaryWhy = result ? '' : '模型没有返回日记正文。';
    return result || null;
  }catch(error){
    if(!error?.ufNoKey) ufUse(c.model, null, false, friendlyError(error));
    ufDiaryWhy = friendlyError(error);
    logFail('日记生成失败', error);
    return null;
  }


























































































}

export async function ufGenDiary(day, force){
  const c = getCfg();
  if (c.demo || c.configured === false || !pvAgreed()) return;
  if(dyBusy[day]) return;
  const txt = ufDayText(day);
  if(!txt.replace(/\s/g, '')) return;
  const fp = ufDiaryFp(ufDayFpSrc(day));
  const cached = ufDiaryOf(day);
  if(!force && cached && cached.fp === fp) return;

  dyBusy[day] = 1;
  renderHistory();

  /* 先给附件起名 —— 正文里那句「收到了一份…」要用到它 */
  const tips = ufDayTips(day);
  let ttl = '';
  if(tips) ttl = (await ufAskTipsTitle(tips.ask, tips.body.slice(0, 300))) || ufTipsTitleLocal(tips);

  const body = await ufAskDiary(day, txt, ttl);
  dyBusy[day] = 0;
  if(body){
    const all = ufStore.get('diaries', {});
    all[day] = { at:Date.now(), fp:fp, text:body, ttl:ttl };
    ufStore.set('diaries', all);
    ufStore.set('diaryErr', null);          /* 成功了，上一次的失败提示不再挂 */
  }else{
    /* 🔴 生成失败不能静默：按钮恢复原样、日记却没出来，
       用户只会觉得「按了没反应」。原因一起存，提示里直接给人看。 */
    ufStore.set('diaryErr', { day:day, at:Date.now(), why:(ufDiaryWhy || '未知原因') });
  }
  if(histEl.classList.contains('on')) renderHistory();
}

export function ufDiaryHTML(){
  const days = ufDiaryDays();
  if(!days.length){
    return '<div class="h-empty">还没有可以写成日记的东西。' +
      '写下的第一句话就会开始有东西长出来。</div>';
  }
  const c = getCfg();
  const off = c.demo || c.configured === false;
  let h = '';
  /* 🔴 没接上模型就说没接上。不生成，也不拿别的东西冒充日记。 */
  if(off){
    h += '<div class="rv-src-warn"><b>还没接上模型，写不出日记。</b><br>' +
      '日记只能由模型来写 —— 这一块没有本地兜底。' +
      '凑出来的「日记」是假的，不如空着。' +
      '请在设置里检查连接配置和演示模式。' +
      '<div><button class="dy-btn" data-act="cfg" style="margin-top:10px">去设置</button></div></div>';
  }
  for(let i = 0; i < days.length; i++){
    const d = days[i];
    const rec = ufDiaryOf(d);
    const busy = !!dyBusy[d];
    /* 🔴 写法换过一版之后，旧日记的 fp 就对不上了。
       这时不能闷声把旧文字当新的挂着 —— 你会以为「改了没用」。
       如实标出来，并且把按钮说清楚是按新写法重来。 */
    const stale = !!(rec && rec.text && rec.fp !== ufDiaryFp(ufDayFpSrc(d)));
    h += '<div class="dy-page" data-day="' + d + '">';
    h += '<div class="dy-date">' + fmtDay(d) + '</div>';
    if(busy){
      h += '<div class="dy-body dy-wait">正在写……</div>';
    }else if(rec && rec.text){
      if(stale){
        h += '<div class="dy-stale">这一篇是上一版写法写的。' +
          '按下面重来一遍，会按现在的写法重写。</div>';
      }
      /* 正文走 textContent 写，不在这里拼 */
      h += '<div class="dy-body" data-role="txt"></div>';
    }else if(ufDiaryFailed(d)){
      const __derr = ufDiaryFailed(d);
      h += '<div class="dy-body dy-wait">日记没写成 —— ' + __derr.why +
        '。再按一次试试；总不行就把这行字发给帮你的人。</div>';
    }else{
      h += '<div class="dy-body dy-wait">这一天还没写成日记。</div>';
    }
    /* ---- 附件：那天收到的清单，原文照附 ----
       🔴 没有日记也照样挂 —— 那是那天真实发生过的「收到了什么」，
          不该等日记写出来才存在。 */
    const tips = ufDayTips(d);
    if(tips){
      h += '<div class="dy-att">' +
             '<div class="dy-att-h" data-role="att-t"></div>' +
             '<div class="dy-att-src">那天团子给的，原文照附，一个字没改。</div>' +
             '<div class="dy-att-b" data-role="att-b"></div>' +
           '</div>';
    }

    h += '<div class="dy-foot">';
    if(!off && !busy){
      const has = !!(rec && rec.text);
      h += '<button class="dy-btn" data-act="' + (has ? 're' : 'gen') + '">' +
        (has ? (stale ? '按新写法重写' : '重写') : '写成日记') + '</button>';
    }
    h += '</div></div>';
  }
  return h;
}

export function initializeDiary() {
  UF_DIARY_SYS = '你要把一个人某一天里自己写下的一段段话，整理成一则日记。\n\n' +
    '这些文字全部出自他本人，没有别人的回复。\n\n' +
    '【最重要的一条】这是他的日记，不是你的作文。你是在替他把那天说过的话整理通顺，不是在替他创作。\n\n' +
    '要做的：\n' +
    '1. **先归纳，再落笔**。他那天的话是零散的、来回说的、有的地方写得急：\n' +
    '   同一件事来回说了几遍的，并成一次说清；顺序颠倒的，理顺；重复的字句，删掉；\n' +
    '   「那个」「就是那个」「然后就是」这类口头词，该省就省。\n' +
    '   读完要像一篇写好了的日记，不是聊天记录拼在一起。\n' +
    '2. **归纳的是说法，不是内容**。具体细节一个都不能丢：人名、地名、店名、数字、时间、东西的名字，\n' +
    '   全都留着，不许泛化成「某个人」「某个地方」「一些事」。\n' +
    '3. **他的用词和语气要保住**。他说「烦死了」你就写「烦死了」，不许改成「心情有些烦躁」；\n' +
    '   他说「还行吧」你就写「还行吧」，不许改成「还算平静」。\n' +
    '   能整句沿用的原话就整句沿用，只在接不上时补最少的连接词。\n' +
    '4. **【拖长的重复字符，不要照抄】**原文里那些一长串的字符\n' +
    '   （wwww、www、哈哈哈哈哈、555、啊啊啊、呜呜呜呜、。。。。、！！！！、……）\n' +
    '   不是内容，是他打字时的状态。先判断它在表达什么 —— 哭、笑、喊、叹气、无语、话说一半停住了 ——\n' +
    '   再用一两个词的中文口语写下来：「呜呜呜」「我哭了」「笑死」「啊」「唉」「说到这儿说不下去」。\n' +
    '   **不要保留那一串的长度，也不要把原样的字符抄进日记。**\n' +
    '5. **没内容的应答就删掉**：只有语气没有内容的「嗯」「哦」「好吧」「在吗」「在不在」，不要写进日记。\n' +
    '6. 那天讲了不止一件事，就写不止一段。一件事一段，段间空一行。\n' +
    '   不要把几件事揉成一件事，也不要因为某件看起来不重要就删掉。\n' +
    '7. 顺序跟着他原本讲的先后走。\n' +
    '8. 人称用「我」。\n' +
    '9. **那天他收到过一份清单、建议、办法、步骤的话，就写「收到」。**\n' +
    '   在日记最后另起一段，用一件发生过的事的口气写一句就好：\n' +
    '   「今天我收到了一份『…』的清单，先放在这儿，以后可以慢慢试。」\n' +
    '   他原话里夸过的，就照他夸的写；他没评价过，你不要替他夸。\n' +
    '   **不许抄条目，不许列点，不许展开讲这些建议，不许写「清单里写着」。**\n\n' +
    '绝对不许做：\n' +
    '1. 不许提炼、不许升华。不写「今天真是充实的一天」「这让我意识到」「生活就是这样」「一切都值得」这类收尾。\n' +
    '2. 不许加他没说过的心理活动、感受和评价。他没写开心，你不能替他开心；他没写释然，你不能替他释然。\n' +
    '3. 不许用这些词：温暖、治愈、小确幸、正能量、充满希望、弥足珍贵、值得铭记、不禁、感慨、悄然、缓缓、静静、满满、终究。\n' +
    '4. 不许排比，不许对仗，不许「虽然……但是……」式的强行转折。\n' +
    '5. 不许加标题，不许写「今日小记」之类。\n' +
    '6. 不许分点，不许用 1. 2. 3.，不许用 markdown，不许用 emoji，不许用破折号做抒情。\n' +
    '7. 不许加括号里的补充说明、旁白、注释。\n' +
    '8. 不许安慰他，不许鼓励他，不许给建议，不许提问。\n' +
    '9. 不许写「总的来说」「总而言之」「无论如何」「回过头看」这类总结句。\n\n' +
    '长度跟着内容走：他写得多你就留得多，他写得少你就别注水。宁可短，不要空。\n\n' +
    '只输出日记正文，不要任何开头结尾的客套话。';

  UF_TTL_SYS = '你要给一份清单起一个名字，用来挂在日记下面当附件标题。\n' +
    '只输出标题本身，12 个字以内。\n' +
    '不要书名号，不要引号，不要序号，不要解释，不要多说一个字。\n' +
    '用他自己的说法，不要概括。';

  ufDiaryWhy = '';

  dyBusy = {};
}
