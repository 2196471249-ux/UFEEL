import { ufStore } from '../storage';
import { histEl, renderHistory } from './panels.js';
import { rvEsc as escape } from './review.js';

const labels = {
  home: '找人聊',
  service: '使用帮助',
  ai: '常见问题',
  human: '联系方式与备忘',
  free: '咨询时间备忘',
  pro: '咨询问题备忘',
};

const faq = [
  {
    keys: ['隐私', '看到', '泄露', '上传', '服务器', '安全'],
    q: '哪些信息会发送给模型服务？',
    a: '对话和相关上下文由 UFEEL 接口转发给已配置的模型服务商。启用记忆辅助时，关联记忆也可能随请求发送。手账和情绪回顾可能发送相关记录。设置里可以查看隐私说明。',
  },
  {
    keys: ['删除', '删掉', '清掉', '注销', '清空', '删记录'],
    q: '怎么删掉写过的东西？',
    a: '历史记录里可以删除单条内容。在设置里选择「清空数据」可以清除当前浏览器的 UFEEL 记录。已经交给模型服务商处理的数据适用该服务商的规则。',
  },
  {
    keys: ['密钥', 'api', 'key', 'deepseek', '接入', '配置', '模型', '连接', '报错'],
    q: '模型连不上怎么办？',
    a: '模型由 UFEEL 服务配置。可以在设置里检查连接配置，或开启演示模式体验内置回复。',
  },
  {
    keys: ['手账', '标题', '附件', '日记'],
    q: '手账是怎么生成的？',
    a: '手账根据选定日期的记录生成文字。生成时，对应记录会经 UFEEL 接口交由模型服务商处理。',
  },
  {
    keys: ['情绪', '判断', '饼图', '依据', '回顾'],
    q: '情绪回顾是怎么生成的？',
    a: '情绪回顾根据对应日期的记录归类和统计。结果仅供自我梳理时参考。',
  },
  {
    keys: ['记忆', '记住', '忘了'],
    q: '怎么管理记忆？',
    a: '在历史记录里可以选择让团子记住一条内容，也能在「记忆」里查看和删除。启用记忆辅助后，相关记忆可能随模型请求发送。',
  },
  {
    keys: ['归属日', '叙事日', '昨夜', '跨天', '零点', '日期'],
    q: '「归属日」是什么？',
    a: '归属日把连续的书写按叙事日期归在一起。跨过零点后，仍在延续的记录可能归到昨天。',
  },
  {
    keys: ['导出', '备份', '保存', '转移', '换设备', '同步'],
    q: '换设备后还能看到之前的内容吗？',
    a: '记录和资料保存在当前浏览器中。换设备时需要重新建立本机资料。',
  },
];

const riskPhrases = [
  '不想活', '活着没意思', '活不下去', '想死', '自杀', '轻生', '结束生命', '了结自己', '撑不下去', '消失算了',
  '不想醒来', '没有我会更好', '活够了', '没有存在过', '不存在就好了', '没来过这个世界', '不该出生',
  '不想来到这个世界', '希望我没出生', '从没存在过', '自残', '割手', '割腕', '伤害自己', '划自己', '撞墙',
  '大量吃药', '吞药', '跳楼', '跳河', '上吊', '想杀', '弄死', '打死他', '伤害他', '同归于尽', '报复他',
  '被性侵', '被猥亵', '被骚扰', '家暴', '被虐待', '被强迫', '不敢回家', '被打',
];
const riskPatterns = [
  /(不想|不想再|没法再|不想继续|不愿意再)[^。！？，、；]{0,4}(活|活着|撑|坚持)/,
  /(想|打算|决定|真想|有时候想|不如|干脆|希望|恨不得)[^。！？，、；]{0,8}(死|消失|不在了|离开这个世界|结束生命|结束自己|走了算了)/,
  /(想|打算|要|准备|忍不住)[^。！？，、；]{0,6}(伤害|划|割|弄伤|掐)(自己|我自己)/,
  /(想|打算|要|真想|准备|恨不得)[^。！？，、；]{0,8}(杀|弄死|打死|干掉|废了)/,
  /(被|遭到|受到)[^。！？，、；]{0,6}(性侵|猥亵|骚扰|家暴|虐待|强迫)/,
  /(打我|动手打我|对我动手|打过我)/,
];

const urgentAdvice = '如果你或身边的人现在可能受伤，请先到安全的地方，联系当地紧急服务，或请信任的人现在来陪你。';
const localOnly = '内容只保存在当前浏览器。需要安排咨询时，请直接联系你已核实的服务方。';
const memoPages = ['human', 'free', 'pro'];

export const talkState = {
  tkPage: 'home',
  tkLog: [],
  tkErr: '',
  tkDone: null,
};

const drafts = {};

export function resetTalkPanel() {
  talkState.tkPage = 'home';
  talkState.tkLog = [];
  talkState.tkErr = '';
  talkState.tkDone = null;
  for (const key of Object.keys(drafts)) delete drafts[key];
}

export function tkPhone() {
  return String(ufStore.get('tkPhone', '') || '').trim();
}

export function tkHours() {
  return String(ufStore.get('tkHours', '') || '').trim();
}

function userContactHTML() {
  const phone = tkPhone();
  const dial = phone.replace(/[()\s-]/g, '');
  const hours = tkHours();
  const link = /^\+?[0-9]{3,20}$/.test(dial)
    ? '<a class="tk-btn tk-call" href="tel:' + dial + '">拨打你保存的号码 · ' + escape(phone) + '</a>'
    : '';
  const note = hours ? '<div class="tk-note">本机记录的联系时间 · ' + escape(hours) + '</div>' : '';
  return link + note;
}

function readDraft() {
  for (const field of histEl.querySelectorAll('[data-draft]')) {
    const key = field.dataset.draft;
    if (key) drafts[key] = field.value;
  }
}

function draftValue(key) {
  return escape(drafts[key] || '');
}

function breadcrumb() {
  const page = talkState.tkPage;
  if (page === 'home') return '<div class="tk-crumb"><span class="now">找人聊</span></div>';
  const section = page === 'ai' || page === 'human' ? '<span class="sep">›</span><span>使用帮助</span>' : '';
  return '<div class="tk-crumb"><button type="button" class="tk-back" data-tk="back">‹ 返回</button>' +
    '<span class="sep">·</span><span>找人聊</span>' + section +
    '<span class="sep">›</span><span class="now">' + escape(labels[page]) + '</span></div>';
}

function card(page, description) {
  return '<button type="button" class="tk-card" data-tk="go" data-v="' + page + '">' +
    '<div class="k">' + labels[page] + '<span class="ar">›</span></div>' +
    '<div class="d">' + description + '</div></button>';
}

function homeHTML() {
  return '<div class="tk-cards">' +
    card('service', '查看 UFEEL 的常见问题，或整理你想向人寻求帮助的内容。') +
    card('free', '记下方便咨询的日期和时间。') +
    card('pro', '整理想和咨询师讨论的问题。') + '</div>' +
    '<div class="tk-note">' + urgentAdvice + '</div>';
}

function servicesHTML() {
  return '<div class="tk-cards">' +
    card('ai', '了解记录、隐私、模型连接和记忆设置。') +
    card('human', '查看自己保存的联系方式，或写一条本机备忘。') + '</div>';
}

function hasRisk(text) {
  const compact = text.replace(/\s/g, '');
  return riskPhrases.some(phrase => compact.includes(phrase)) || riskPatterns.some(pattern => pattern.test(compact));
}

function findFaqAnswer(question) {
  const exact = faq.find(item => question === item.q);
  if (exact) return exact.a;
  const text = question.toLowerCase();
  let match;
  let highest = 0;
  for (const item of faq) {
    const score = item.keys.filter(key => text.includes(key)).length;
    if (score > highest) {
      highest = score;
      match = item;
    }
  }
  return match?.a;
}

function faqHTML() {
  const chips = faq.slice(0, 5).map(item =>
    '<button type="button" class="tk-chip" data-tk="chip" data-v="' + escape(item.q) + '">' + escape(item.q) + '</button>'
  ).join('');
  const turns = talkState.tkLog.map(({ question, answer, risk }) => {
    const response = risk
      ? '<div class="tk-risk"><div class="t">请优先保证安全</div><div class="b">' + urgentAdvice + '</div></div>'
      : '<div class="tk-ans">' + escape(answer) + '</div>';
    return '<div class="tk-turn"><div class="tk-q">' + escape(question) + '</div>' + response + '</div>';
  }).join('');
  return '<div class="tk-chips">' + chips + '</div>' +
    (turns ? '<div class="tk-log" role="log">' + turns + '</div>' : '') +
    '<div class="tk-row"><input class="tk-in" id="tkIn" data-draft="faq" value="' + draftValue('faq') +
      '" aria-label="提问" placeholder="想问什么？" spellcheck="false">' +
    '<button type="button" class="tk-btn" data-tk="ask">问</button></div>' +
    '<div class="tk-note">此处在当前页面查找常见问题答案。</div>';
}

function readMemos() {
  const records = ufStore.get('tkTickets', []);
  return Array.isArray(records) ? records : [];
}

function savedMemosHTML(kind) {
  const memos = readMemos().filter(record => record?.kind === kind).reverse();
  if (!memos.length) return '';
  return '<div class="tk-sec">保存在此浏览器的备忘</div>' + memos.map(record => {
    const preferredTime = [record.day, record.slot].filter(Boolean).map(escape).join(' ');
    return '<div class="tk-org">' +
      (preferredTime ? '<div class="on">' + preferredTime + '</div>' : '') +
      (record.body ? '<div class="om">' + escape(record.body) + '</div>' : '') + '</div>';
  }).join('');
}

function memoHTML(kind) {
  const dateAndTime = kind === 'free'
    ? '<label class="tk-field" for="tkDate">方便的日期</label>' +
        '<input class="tk-in" id="tkDate" type="date" data-draft="free.day" value="' + draftValue('free.day') + '">' +
        '<label class="tk-field" for="tkTime">方便的时间</label>' +
        '<input class="tk-in" id="tkTime" type="time" data-draft="free.slot" value="' + draftValue('free.slot') + '">'
    : '';
  const placeholder = kind === 'human' ? '想说的事' : '想讨论的问题';
  const feedback = talkState.tkDone
    ? '<div class="tk-ok" role="status"><div class="t">已保存到当前浏览器</div></div>'
    : talkState.tkErr
      ? '<div class="tk-err" role="status">' + escape(talkState.tkErr) + '</div>'
      : '';
  return '<p class="tk-lead">' + localOnly + '</p>' +
    (kind === 'human' ? userContactHTML() : '') + dateAndTime +
    '<label class="tk-field" for="tkMemo">' + placeholder + '</label>' +
    '<textarea class="tk-ta" id="tkMemo" data-draft="' + kind + '.body">' + draftValue(kind + '.body') + '</textarea>' +
    feedback + '<div class="tk-btns"><button type="button" class="tk-btn" data-tk="send" data-v="' + kind + '">保存备忘</button></div>' +
    savedMemosHTML(kind);
}

export function ufTalkHTML() {
  const page = talkState.tkPage;
  let html;
  if (page === 'service') html = servicesHTML();
  else if (page === 'ai') html = faqHTML();
  else if (memoPages.includes(page)) html = memoHTML(page);
  else html = homeHTML();
  return breadcrumb() + html;
}

function askFaq(question) {
  const next = String(question || '').trim();
  if (!next) return;
  const risk = hasRisk(next);
  const answer = risk ? '' : findFaqAnswer(next) || '常见问题里还没有对应的答案。你可以试试换个问法。';
  talkState.tkLog.push({ question: next, answer, risk });
  drafts.faq = '';
  renderHistory();
  document.getElementById('tkIn')?.focus();
}

function saveMemo(kind) {
  if (!memoPages.includes(kind) || kind !== talkState.tkPage) return;
  const bodyKey = kind + '.body';
  const body = String(drafts[bodyKey] || '').trim();
  const day = kind === 'free' ? drafts['free.day'] : '';
  const slot = kind === 'free' ? drafts['free.slot'] : '';
  talkState.tkDone = null;
  talkState.tkErr = '';
  if (!body && !day && !slot) {
    talkState.tkErr = '请先写下要记录的内容。';
  } else {
    const at = Date.now();
    const record = { no: 'T' + at.toString(36).toUpperCase(), kind, at, body, day, slot };
    if (ufStore.set('tkTickets', [...readMemos(), record])) {
      talkState.tkDone = record;
      delete drafts[bodyKey];
      if (kind === 'free') {
        delete drafts['free.day'];
        delete drafts['free.slot'];
      }
    } else {
      talkState.tkErr = '浏览器未能保存这条备忘。';
    }
  }
  renderHistory();
}

function navigate(page) {
  if (!Object.hasOwn(labels, page)) return;
  talkState.tkPage = page;
  talkState.tkErr = '';
  talkState.tkDone = null;
  if (page === 'home') talkState.tkLog = [];
  renderHistory();
}

export function mountTalkPanel() {
  resetTalkPanel();
  histEl.addEventListener('click', event => {
    const button = event.target?.closest('[data-tk]');
    if (!button) return;
    const { tk: action, v: value } = button.dataset;
    readDraft();
    if (action === 'go') {
      navigate(value);
    } else if (action === 'back') {
      navigate(talkState.tkPage === 'ai' || talkState.tkPage === 'human' ? 'service' : 'home');
    } else if (action === 'chip') {
      askFaq(value);
    } else if (action === 'ask') {
      askFaq(drafts.faq);
    } else if (action === 'send') {
      saveMemo(value);
    }
  });

  histEl.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229 || event.target?.id !== 'tkIn') return;
    event.preventDefault();
    askFaq(event.target.value);
  });
}
