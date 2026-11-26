import { requestModel } from '../model-client';
import { ufStore } from '../storage';
import { friendlyError, getCfg, modelResponseError, pickReply } from './model.js';
import { histEl, renderHistory } from './panels.js';
import { pvAgreed } from './privacy.js';
import { logFail, modelRecords, ufMemories } from './records';
import { ufUse } from './usage.js';

const UF_MOODS = [
  /* —— 明亮的那一侧 —— */
  {n:'喜悦',   v: 0.95}, {n:'幸福',  v: 0.93}, {n:'爱意',  v: 0.90}, {n:'欣喜',  v: 0.88},
  {n:'兴奋',   v: 0.85}, {n:'雀跃',  v: 0.82}, {n:'感激',  v: 0.81}, {n:'亲密',  v: 0.79},
  {n:'温暖',   v: 0.78}, {n:'温柔',  v: 0.77}, {n:'希望',  v: 0.76}, {n:'感动',  v: 0.75},
  {n:'自豪',   v: 0.74}, {n:'自信',  v: 0.73}, {n:'满足',  v: 0.72}, {n:'动力',  v: 0.71},
  {n:'被理解', v: 0.70}, {n:'安心',  v: 0.69}, {n:'释然',  v: 0.68}, {n:'踏实',  v: 0.66},
  {n:'敬佩',   v: 0.65}, {n:'顿悟',  v: 0.64}, {n:'松弛',  v: 0.62}, {n:'期待',  v: 0.60},
  {n:'好奇',   v: 0.58}, {n:'平静',  v: 0.55}, {n:'专注',  v: 0.50}, {n:'清醒',  v: 0.48},
  {n:'轻快',   v: 0.44},
  /* —— 说不清的那一侧 —— */
  {n:'怀念',   v: 0.22}, {n:'想念',  v: 0.12}, {n:'惊讶',  v: 0.02}, {n:'平淡',  v: 0.00},
  {n:'出神',   v:-0.04}, {n:'分心',  v:-0.08}, {n:'麻木',  v:-0.14}, {n:'犹豫',  v:-0.16},
  {n:'困惑',   v:-0.20}, {n:'忙碌',  v:-0.24}, {n:'疲惫',  v:-0.34},
  /* —— 沉的那一侧 —— */
  {n:'空虚',   v:-0.60}, {n:'烦躁',  v:-0.52}, {n:'慌乱',  v:-0.58}, {n:'紧张',  v:-0.60},
  {n:'迷茫',   v:-0.62}, {n:'嫉妒',  v:-0.64}, {n:'焦虑',  v:-0.66}, {n:'委屈',  v:-0.68},
  {n:'失望',   v:-0.69}, {n:'厌恶',  v:-0.70}, {n:'低落',  v:-0.71}, {n:'无力',  v:-0.72},
  {n:'难过',   v:-0.73}, {n:'内疚',  v:-0.74}, {n:'后悔',  v:-0.75}, {n:'羞耻',  v:-0.76},
  {n:'愤怒',   v:-0.78}, {n:'孤独',  v:-0.80}, {n:'压抑',  v:-0.82}, {n:'害怕',  v:-0.84},
  {n:'悲伤',   v:-0.86}, {n:'痛苦',  v:-0.88}, {n:'窒息',  v:-0.90}, {n:'崩溃',  v:-0.93},
  {n:'绝望',   v:-0.95}
];
const UF_MOOD_MAP = {};
const UF_GRAY_LO = [212, 206, 195];
const UF_GRAY_HI = [54, 49, 42];
const UF_MOOD_KEYS = {
  '喜悦':'开心|高兴|快乐|愉快|真好|太好了',
  '幸福':'幸福|圆满|值得',
  '爱意':'喜欢|心动|心软|爱上',
  '欣喜':'惊喜|欣喜|开心坏',
  '兴奋':'兴奋|激动|睡不着|太棒',
  '雀跃':'雀跃|忍不住笑|哼歌|蹦',
  '感激':'谢谢|感谢|感激|多亏',
  '亲密':'陪我|抱着|在一起|黏',
  '温暖':'温暖|暖|热乎|被照顾',
  '温柔':'温柔|轻声|很软',
  '希望':'希望|会好的|还有机会|明天再',
  '感动':'感动|眼眶|破防|泪目',
  '自豪':'做到了|搞定了|完成了|骄傲',
  '自信':'我可以|没问题|有把握|擅长',
  '满足':'满足|够了|充实',
  '动力':'想做|要开始|干劲|冲一把',
  '被理解':'你懂|说到点上|就是这样|被看见',
  '安心':'安心|放心|稳了|踏实下来',
  '释然':'释然|放下了|想开了|算了',
  '踏实':'踏实|一步步|按部就班',
  '敬佩':'厉害|佩服|敬佩|真牛',
  '顿悟':'原来|明白了|懂了|想通',
  '松弛':'放松|松弛|躺一会|闲下来',
  '期待':'期待|等不及|想快点|倒计时',
  '好奇':'好奇|想知道|为什么|有意思',
  '平静':'平静|还好|没什么事',
  '专注':'专注|沉浸|一口气|进入状态',
  '清醒':'清醒|清楚|明白自己',
  '轻快':'轻快|轻松|松了口气',
  '怀念':'怀念|以前|当年|那时候',
  '想念':'想你|想念|想见|好久没',
  '惊讶':'没想到|居然|竟然|吓一跳|意外',
  '平淡':'平淡|普通|照常|没什么特别',
  '出神':'走神|发呆|出神|愣住',
  '分心':'分心|没法集中|刷手机',
  '麻木':'麻木|没感觉|无所谓|都行',
  '犹豫':'犹豫|要不要|不确定|纠结',
  '困惑':'困惑|搞不清|迷糊|怎么回',
  '忙碌':'很忙|赶|来不及|一堆事',
  '疲惫':'好累|好困|疲惫|撑不住|没力气',
  '空虚':'空|没意思|无聊|空洞',
  '烦躁':'烦躁|烦死|躁|别烦我',
  '慌乱':'慌|手忙脚乱|乱了',
  '紧张':'紧张|紧绷|心跳|手抖',
  '迷茫':'迷茫|没方向|没目标|不知道干嘛',
  '嫉妒':'嫉妒|羡慕|凭什么|有点酸',
  '焦虑':'焦虑|担心|不安|压力',
  '委屈':'委屈|不公平|被冤枉',
  '失望':'失望|落空|白等|又没',
  '厌恶':'讨厌|恶心|受不了',
  '低落':'低落|提不起|没劲|蔫',
  '无力':'无力|没办法|做不到|使不上劲',
  '难过':'难过|难受|伤心|想哭|心里堵',
  '内疚':'内疚|对不起|是我不好|亏欠',
  '后悔':'后悔|早知道|不该',
  '羞耻':'丢人|羞|脸红|没脸',
  '愤怒':'生气|愤怒|气死|火大|忍不了',
  '孤独':'孤独|一个人|没人|没人懂',
  '压抑':'压抑|憋|喘不过|压着',
  '害怕':'害怕|恐惧|好怕|吓人',
  '悲伤':'悲伤|悲痛|失去|走了',
  '痛苦':'痛苦|好痛|熬着|折磨',
  '窒息':'窒息|喘不上|透不过',
  '崩溃':'崩溃|崩了|全完了',
  '绝望':'绝望|没希望|看不到头'
};
let UF_MOOD_SYS;
export let rvMoodBusy;
export let rvAutoTried;
let ufMoodTimer;

function moodStep(t){
  t = Math.max(0, Math.min(1, t));
  const c = function(i){
    return Math.round(UF_GRAY_LO[i] + (UF_GRAY_HI[i] - UF_GRAY_LO[i]) * t);
  };
  return 'rgb(' + c(0) + ',' + c(1) + ',' + c(2) + ')';
}

function moodGray(v){
  return moodStep((0.95 - Math.max(-0.95, Math.min(0.95, v))) / 1.9);
}

/* 🔴 占几份 —— 用最大余数法分配整数百分比，保证加起来正好是 100。
      各块各自四舍五入会出现 33+33+33=99、34+33+34=101：
      总和差 1，饼图上就露出一道豁口，或者最后一块压到别人身上。
      而且扇形的角度也用这个整数算 —— 图上画的，跟旁边写的数字，是同一个数。 */
function ufPct(items){
  const n = items.length;
  if(!n) return items;
  let sum = 0;
  for(let i = 0; i < n; i++) sum += items[i].w;
  if(!(sum > 0)){ for(let i = 0; i < n; i++) items[i].w = 1 / n; sum = 1; }
  const base = [], rest = [];
  let used = 0;
  for(let i = 0; i < n; i++){
    const x = items[i].w / sum * 100;
    const b = Math.floor(x);
    items[i].w = items[i].w / sum;
    base.push(b); used += b;
    rest.push({ i:i, f:x - b });
  }
  let left = 100 - used;
  rest.sort(function(a, b){ return b.f - a.f; });
  for(let k = 0; k < n && left > 0; k++, left--) base[rest[k].i]++;
  if(left > 0) base[rest[0].i] += left;      /* 兜底：真有剩余就归给最大的一块 */
  for(let i = 0; i < n; i++) items[i].pct = base[i];
  return items;
}

/* 🔴 颜色不再直接由 valence 换算。
      之前 v 一样的两种情绪算出来是同一个灰 ——
      清单里「空虚 -0.60 / 紧张 -0.60」「难过 -0.73 / 内疚 -0.74」挨得极近，
      饼图上就是两块看不出区别的灰。
      现在先按 valence 从亮到沉排个序，再在整条灰阶上**等距取色**：
      排第几就取第几档。深浅照样表达沉或亮，但任意两块必定差开整整一档。 */
function ufShade(items){
  const n = items.length;
  if(!n) return items;
  if(n === 1){ items[0].c = moodGray(items[0].v); return items; }
  const ord = [];
  for(let i = 0; i < n; i++) ord.push({ i:i, v:items[i].v });
  ord.sort(function(a, b){ return b.v - a.v; });
  for(let k = 0; k < n; k++) items[ord[k].i].c = moodStep(k / (n - 1));
  return items;
}

/* 归一化 → 整数百分比 → 上色。三件事一次做完，省得哪天漏一步。 */
export function ufNorm(items){
  ufPct(items);
  ufShade(items);
  return items;
}

export function ufStats(days){
  const n = days || 30;
  const all = ufStore.get('records', []);
  const now = Date.now();
  const byDay = {};
  let inRange = 0;
  for(let i = 0; i < all.length; i++){
    if(!all[i].flag){ inRange++; }          /* 闸门拦下的不算「说了」 */
    if(now - all[i].t > n * 86400000) continue;
    const k = dayKeyOf(all[i].t);
    (byDay[k] = byDay[k] || []).push(all[i]);
  }
  inRange = all.filter(function(r){ return now - r.t <= n * 86400000 && !r.flag; }).length;

  /* 连续记录天数：从今天往回数，断一天就停。不做补签。 */
  let streak = 0;
  for(let i = 0; i < 400; i++){
    const k = dayKeyOf(Date.now() - i * 86400000);
    if(byDay[k]) streak++;
    else if(i > 0) break;
  }
  return { total: inRange, all: all.length, streak: streak, byDay: byDay,
           memCount: ufMemories().length };
}

export function dayKeyOf(t){
  const d = new Date(t);
  return d.getFullYear() + '-' +
         String(d.getMonth()+1).padStart(2,'0') + '-' +
         String(d.getDate()).padStart(2,'0');
}

/* 近 n 天的每日条数序列（含空白日 —— 空白本身是信息） */
export function ufDaySeries(days){
  const out = [];
  for(let i = days - 1; i >= 0; i--){
    const t = Date.now() - i * 86400000;
    const k = dayKeyOf(t);
    out.push({ key:k, n:(ufStore.get('records', []).filter(function(r){
      return dayKeyOf(r.t) === k && !r.flag;
    }).length) });
  }
  return out;
}

/* 平滑折线：中点做二次贝塞尔过渡。
   不用 Catmull-Rom —— 数据点稀疏时它会在谷底过冲，画出并不存在的低谷。 */
export function ufSmoothPath(pts){
  if(!pts.length) return '';
  if(pts.length < 3) return 'M' + pts.map(function(p){ return p[0] + ' ' + p[1]; }).join('L');
  let d = 'M' + pts[0][0] + ' ' + pts[0][1];
  for(let i = 1; i < pts.length - 1; i++){
    const mx = (pts[i][0] + pts[i+1][0]) / 2;
    const my = (pts[i][1] + pts[i+1][1]) / 2;
    d += 'Q' + pts[i][0] + ' ' + pts[i][1] + ' ' + mx + ' ' + my;
  }
  const last = pts[pts.length-1];
  return d + 'L' + last[0] + ' ' + last[1];
}

/* 🔴 只喂「我写的」，团子的回应一个字都不进。
   之前把回应也拼进去，等于让模型去读**团子那天用的词** ——
   回应里满是复述和安抚（「听得出你很难过」「这种委屈」），
   标出来的占比其实是回应的词频，不是写下这些字的人的情绪。
   钟老师明确说过：回顾只认他写的。那判读的输入也该只认他写的。

   🔴 按**叙事日**归堆（r.story），不是自然日。
      之前这里写的是 dayKeyOf(all[i].t)，跟齿轮上的键对不上号：
      跨过午夜还在讲的那一半，压根没被读进去 ——
      而那往往正是同一件事讲到最里面的部分。 */
export function ufStoryKey(r){
  return r.story || r.day || dayKeyOf(r.t);
}

export function ufMoodText(day){
  const all = modelRecords();
  let s = '';
  for(let i = 0; i < all.length; i++){
    if(ufStoryKey(all[i]) !== day) continue;
    const t = (all[i].text || '').trim();
    if(!t) continue;
    s += t + '\n';
  }
  return s.slice(0, 4000);
}

function ufMoodFp(s){
  /* 🔴 加盐：判读的输入改过一版（叙事日 + 不再喂回应 + weight 改成整数百分比），
     改盐能让所有旧缓存作废重算 —— 否则老结果会一直挂着不动。 */
  const t = 'v3|' + s;
  let h = 0;
  for(let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  return String(h);
}

export function ufMoodOf(day){
  return (ufStore.get('moods', {}) || {})[day] || null;
}

/* 解析模型返回的 JSON。
   🔴 清单外的词一律丢掉 —— 表一旦被模型的自由发挥撑开，
      65 种会慢慢长成几百种，饼图之间就没法比了。 */
function ufParseMoods(s){
  const m = String(s || '').match(/\{[\s\S]*\}/);
  if(!m) return null;
  let j = null;
  try{ j = JSON.parse(m[0]); }catch(e){ return null; }
  const arr = j && (j.moods || j.list || j.items);
  if(!arr || !arr.length) return null;
  const out = [], seen = {};
  let sum = 0;
  for(let i = 0; i < arr.length; i++){
    const nm = String(arr[i].name || arr[i].n || '').trim();
    const mo = UF_MOOD_MAP[nm];
    if(!mo || seen[nm]) continue;
    const w = parseFloat(arr[i].weight != null ? arr[i].weight : arr[i].w);
    if(!isFinite(w) || w <= 0) continue;
    seen[nm] = 1; sum += w;
    out.push({ n:nm, v:mo.v, w:w });
  }
  /* 🔴 先截断再归一化。顺序反了的话，被切掉的那一块的占比
      会凭空摊到剩下的几块头上，数字就不是模型给的那个意思了。 */
  const items = out.map(function(o){ return { n:o.n, v:o.v, w:o.w }; });
  items.sort(function(a, b){ return b.w - a.w; });
  return ufNorm(items.slice(0, 8));
}

/* 本地兜底 —— 只在没接上 AI 的时候用。
   🔴 它不等于「AI 的判断」。界面上会如实写「本地估算」，
      不冒充成模型读完之后得出的结论。

   🔴 权重只数「出现了几种说法」，不数「出现了几次」。
      上一版数的是出现次数 —— 把「难过」写三遍，难过就能占到 90%。
      可情绪的占比不是词频：一句话里重复三次，往往是同一件事被反复说，
      不是这一天三分之二都由难过构成。
      上限压到 3：同一个情绪换着说法反复讲，只说明它压得重，不是压倒一切。 */
export function ufLocalMoods(txt){
  const hits = [];
  let total = 0;
  for(const nm in UF_MOOD_KEYS){
    if(!Object.prototype.hasOwnProperty.call(UF_MOOD_KEYS, nm)) continue;
    const parts = UF_MOOD_KEYS[nm].split('|');
    const kinds = {};
    let kindsN = 0;
    for(let i = 0; i < parts.length; i++){
      const p = parts[i];
      if(!p || kinds[p]) continue;
      if(txt.indexOf(p) >= 0){ kinds[p] = 1; kindsN++; }
    }
    if(kindsN > 0){
      const w = Math.min(3, kindsN);
      hits.push({ n:nm, v:UF_MOOD_MAP[nm].v, w:w });
      total += w;
    }
  }
  if(!hits.length || !total) return null;
  const items = hits.map(function(h){ return { n:h.n, v:h.v, w:h.w }; });
  items.sort(function(a, b){ return b.w - a.w; });
  return ufNorm(items.slice(0, 8));
}

async function ufAskMood(day, txt){
  const c = getCfg();
  try{
    const response = await requestModel({
      purpose:'mood',
      messages:[
        { role:'system', content:UF_MOOD_SYS },
        { role:'user', content:'日期：' + day + '\n\n' + txt }
      ]
    });
    if(!response.ok) throw await modelResponseError(response);
    const data = await response.json();
    ufUse(data.model || c.model, data.usage, true, '');
    return ufParseMoods(pickReply(data).text || '');
  }catch(error){
    if(!error?.ufNoKey) ufUse(c.model, null, false, friendlyError(error));
    logFail('情绪标注失败', error);
    return null;
  }
}

export async function ufAnalyzeMood(day, force){
  const txt = ufMoodText(day);
  if(!txt.replace(/\s/g, '')) return null;
  const cache = ufMoodOf(day);
  const fp = ufMoodFp(txt);
  /* 🔴 只有**AI 判读过**的结果才拦得住下一次请求。
     之前把本地词表算出来的东西也存进了 moods，
     于是它自己把自己当成「已经判过了」——
     填了 key 之后，界面上挂着的仍然是本地估算，永远走不到模型那条路上。
     本地估算现在不落盘：模型随时可以接手。 */
  if(!force && cache && cache.src === 'ai' && cache.fp === fp) return cache;

  const c = getCfg();
  if (c.demo || c.configured === false || !pvAgreed()) return null;

  rvMoodBusy = day;
  if(histEl.classList.contains('on')) renderHistory();
  const items = await ufAskMood(day, txt);
  rvMoodBusy = '';
  if(!items){
    if(histEl.classList.contains('on')) renderHistory();
    return null;
  }
  const rec = { at:Date.now(), fp:fp, src:'ai', items:items };
  const all = ufStore.get('moods', {});
  all[day] = rec;
  ufStore.set('moods', all);
  if(histEl.classList.contains('on')) renderHistory();
  return rec;
}

export function ufScheduleMood(day){
  if(ufMoodTimer) clearTimeout(ufMoodTimer);
  ufMoodTimer = setTimeout(function(){
    ufMoodTimer = 0;
    ufAnalyzeMood(day);
  }, 5000);
}

export function initializeMoodAnalysis() {
  for(let i = 0; i < UF_MOODS.length; i++) UF_MOOD_MAP[UF_MOODS[i].n] = UF_MOODS[i];;

  UF_MOOD_SYS = (function(){
    const names = [];
    for(let i = 0; i < UF_MOODS.length; i++) names.push(UF_MOODS[i].n);
    return '你是一个情绪标注器。你会读到一段中文：一个人在某一天里自己写下的东西。\n\n' +
      '这些文字全部出自他本人，里面没有别人的回复。\n\n' +
      '从下面这张固定清单里，挑出这一天里真正出现过的 2 到 6 种情绪。\n' +
      '清单：' + names.join('、') + '\n\n' +
      '规则：\n' +
      '1. 清单里的词一个字都不能改。不在清单里的词不许用，也不许自己造。\n' +
      '2. 只要这天真实存在的情绪。悲喜可以并存 —— 同一天里「难过」和「被理解」同时成立是完全正常的，不要为了让结论看起来整齐而删掉某一侧。\n' +
      '3. 每种给一个 weight，**0 到 100 的整数**，表示它在这一天里占百分之多少。\n' +
      '4. 【硬性要求】所有 weight 加起来**必须正好等于 100**。这是画饼图用的，差 1 都会在图上露出豁口。给完之后自己加一遍验算，不等于 100 就调整到等于 100。\n' +
      '5. 别平均分配。真的压得最重的那个应该明显最大；但也不要给 0 —— 出现了才写进来，没出现的不要写。\n' +
      '6. 唯一的依据是文本本身。不要因为「整体看起来还行」就把沉的那些去掉，也不要因为写了坏消息就把亮的那些去掉。\n' +
      '7. 只输出 JSON，不要解释，不要 markdown 代码块，不要任何多余的话。\n\n' +
      '格式：{"moods":[{"name":"难过","weight":40},{"name":"被理解","weight":35},{"name":"疲惫","weight":25}]}';
  })();

  rvMoodBusy = '';

  rvAutoTried = {};

  ufMoodTimer = 0;
}
