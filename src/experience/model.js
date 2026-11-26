import { requestModel } from '../model-client';
import { ufStore } from '../storage';
import { ufBuildMessages } from './personas.js';
import { ufUse } from './usage.js';

const UF_API_KEY = 'api';
export const UF_DEMO_KEY = 'demo';
const UF_MODEL_DEFAULT = 'deepseek-flash';
const MAX_SSE_LINE_CHARS = 256 * 1024;
export const modelState = {
  modelStatus: { configured:null, model:UF_MODEL_DEFAULT },
  modelStatusError: '',
};
const DEMO_REPLIES = [
  '这件事我听见了。',
  '不用急着说清楚。',
  '我记得了。',
  '这个先放这儿。',
  '慢慢来。',
  '今天就到这里吧。',
  '要歇一歇吗。',
  '嗯，在。'
];

export function cleanApi(value){
  return String(value == null ? '' : value).replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim();
}

export function ufModelOf(value){ return cleanApi(value) || UF_MODEL_DEFAULT; }

function ufThinkState(hide){ return { hide: !!hide, inTag:false, carry:'' }; }

// Model providers may split the opening and closing tags across chunks.
function pendingThinkTagLength(text, closing) {
  const start = text.lastIndexOf('<');
  if (start === -1) return 0;
  const tail = text.slice(start).toLowerCase();
  const tags = closing ? ['</think', '</thinking'] : ['<think', '<thinking'];
  return tags.some(tag =>
    tag.startsWith(tail) || (tail.startsWith(tag) && /^\s*$/.test(tail.slice(tag.length)))
  ) ? tail.length : 0;
}

function ufFeedThink(st, chunk){
  const s0 = String(chunk == null ? '' : chunk);
  if(!st.hide) return s0;
  let s = st.carry + s0;
  st.carry = '';
  let out = '';
  for(;;){
    if(st.inTag){
      const m = s.match(/<\/think(?:ing)?\s*>/i);
      if(!m){
        st.carry = s.slice(s.length - pendingThinkTagLength(s, true));
        return out;
      }
      st.inTag = false;
      s = s.slice(s.indexOf(m[0]) + m[0].length);
      continue;
    }
    const mm = s.match(/<think(?:ing)?\s*>/i);
    if(!mm){
      const keep = pendingThinkTagLength(s, false);
      st.carry = s.slice(s.length - keep);
      return out + s.slice(0, s.length - keep);
    }
    out += s.slice(0, s.indexOf(mm[0]));
    s = s.slice(s.indexOf(mm[0]) + mm[0].length);
    st.inTag = true;
  }
}

/* 收尾：扣下的那段如果不是标签开头，它就还是正文，得还回去 */
function ufFlushThink(st){
  if(!st.hide) return '';
  const c = st.carry;
  st.carry = '';
  if(!c) return '';
  return st.inTag ? '' : c;
}

/* 非流式：整段删掉 <think>…</think>（含只有开头、没闭合的） */
function ufStripThink(t){
  let s = String(t == null ? '' : t);
  s = s.replace(/<think(?:ing)?\s*>/gi, '<think>')
       .replace(/<\/think(?:ing)?\s*>/gi, '</think>');
  s = s.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '');
  return s;
}

export function getCfg(){
  const preferences = ufStore.get(UF_API_KEY, {});
  return {
    model: ufModelOf(modelState.modelStatus.model),
    configured: modelState.modelStatus.configured,
    demo: ufStore.get(UF_DEMO_KEY, import.meta.env.DEV) === true,
    hideThink: preferences?.hideThink !== false
  };
}

export function setCfg({ hideThink }){
  ufStore.set(UF_API_KEY, { hideThink: hideThink !== false });
}

function demoSplit(text){
  return String(text || '')
    .split(/[。！？!?；;\n]+/)
    .map(function(s){ return s.trim(); })
    .filter(function(s){ return s.length > 0; });
}

function demoReply(text){
  const pts = demoSplit(text);
  if (!pts.length) return DEMO_REPLIES[0];
  const n = pts.length;
  const lines = [];
  for(let i = 0; i < n; i++){
    /* 逐点回应：第 i 个点配第 i 句，不重复 */
    lines.push('关于「' + pts[i].slice(0, 8) + '」—— ' + DEMO_REPLIES[i % DEMO_REPLIES.length]);
  }
  return lines.join('\n');
}

function trimmedText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function pickReply(data, hide = true) {
  const choice = Array.isArray(data?.choices) ? data.choices[0] : undefined;
  const message = choice?.message;
  const reasoning = trimmedText(message?.reasoning_content);
  const text = trimmedText(message?.content)
    || trimmedText(choice?.text)
    || trimmedText(choice?.delta?.content)
    || trimmedText(data?.output_text)
    || trimmedText(data?.output?.[0]?.content?.[0]?.text)
    || (hide ? '' : reasoning);
  const reply = hide ? ufStripThink(text).trim() : text;
  return {
    text: reply,
    diag: !reply && hide && reasoning ? '模型只返回了推理内容。' : '',
  };
}

async function readSSE(response, onDelta, hide) {
  if (!response.body) throw modelError('模型服务没有返回数据。');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const think = ufThinkState(hide);
  let buffer = '';
  let finish = null;
  let usage = null;
  let model = '';

  function consumeLine(line) {
    if (!line.startsWith('data:')) return false;
    const payload = line.slice(5).trim();
    if (payload === '[DONE]') return true;
    if (!payload) return false;

    let event;
    try { event = JSON.parse(payload); } catch { return false; }
    if (!event || typeof event !== 'object') return false;
    if (event.error) throw modelError('模型服务在回复过程中出错，请稍后重试。');
    if (typeof event.model === 'string') model = event.model;
    if (event.usage && typeof event.usage === 'object') usage = event.usage;
    const choice = event.choices?.[0];
    if (!choice) return false;
    if (choice.finish_reason) finish = choice.finish_reason;

    const delta = choice.delta;
    const content = typeof delta?.content === 'string' ? delta.content : '';
    const reasoning = !hide && typeof delta?.reasoning_content === 'string'
      ? delta.reasoning_content : '';
    const message = typeof choice.message?.content === 'string' ? choice.message.content : '';
    const text = ufFeedThink(think, content || reasoning || message);
    if (text) onDelta(text);
    return false;
  }

  try {
    let terminal = false;
    while (!terminal) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (line.length > MAX_SSE_LINE_CHARS) throw modelError('模型返回的数据块过长。');
        if (consumeLine(line.trim())) {
          terminal = true;
          break;
        }
      }
      if (terminal) break;
      if (buffer.length > MAX_SSE_LINE_CHARS) throw modelError('模型返回的数据块过长。');
      if (done) {
        if (!consumeLine(buffer.trim()) && !finish) {
          throw modelError('模型连接在回复完成前中断了。');
        }
        break;
      }
    }
    const last = ufFlushThink(think);
    if (last) onDelta(last);
    return { finish, usage, model };
  } finally {
    // Do not wait for a stalled upstream after receiving a terminal event.
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/* 模型请求经由本站 Pages Function，演示回应仍在本地生成。 */
export async function callModel(text, out){
  const c = getCfg();
  if(c.demo){
    const response = demoReply(text);
    out.begin();
    const chunks = response.match(/[\s\S]{1,2}/g) || [];
    for(const chunk of chunks){
      await new Promise(resolve => setTimeout(resolve, 14));
      out.push(chunk);
    }
    return out.end();
  }

  if(c.configured === false) throw modelNotConfigured();
  let model = c.model;
  try {
    const response = await requestModel({
      purpose:'chat', messages:ufBuildMessages(text), showReasoning:!c.hideThink
    });
    if(!response.ok) throw await modelResponseError(response);
    modelState.modelStatus = { configured:true, model };
    modelState.modelStatusError = '';

    if(!response.headers.get('content-type')?.includes('text/event-stream')){
      let data;
      try{ data = await response.json(); }
      catch(error){
        if(error?.name === 'TimeoutError' || error?.name === 'AbortError') throw error;
        throw modelError('模型服务返回了无法读取的内容。');
      }
      if(data?.error) throw modelError('模型服务返回了错误，请稍后重试。');
      const reply = pickReply(data, c.hideThink);
      if(!reply.text) throw modelError(reply.diag || '模型没有返回正文。');
      model = typeof data.model === 'string' ? data.model : model;
      modelState.modelStatus = { configured:true, model };
      const usage = data.usage;
      if(typeof usage?.completion_tokens === 'number'){
        ufStore.set('lastUsage', { n:usage.completion_tokens, at:Date.now() });
      }
      out.begin();
      out.push(reply.text);
      const full = out.end();
      ufUse(model, usage, true, '');
      return full;
    }

    out.begin();
    let meta;
    try{
      meta = await readSSE(response, chunk => out.push(chunk), c.hideThink);
    }catch(error){
      out.abort();
      if(out.text.trim()){
        ufStore.set('lastUsage', { n:null, at:Date.now() });
        ufUse(model, null, false, '流中断');
        return out.text;
      }
      throw error;
    }

    const full = out.end();
    if(!full.trim()){
      throw modelError(meta.finish === 'length' ? '模型达到输出上限，未返回正文。' : '模型没有返回正文。');
    }
    model = meta.model || model;
    modelState.modelStatus = { configured:true, model };
    if(typeof meta.usage?.completion_tokens === 'number'){
      ufStore.set('lastUsage', { n:meta.usage.completion_tokens, at:Date.now() });
    }
    ufUse(model, meta.usage, true, '');
    return full;
  }catch(error){
    if(!error?.ufNoKey) ufUse(model, null, false, friendlyError(error));
    throw error;
  }
}

function modelError(message) {
  return Object.assign(new Error(message), { ufModelError:true });
}

function modelNotConfigured(){
  return Object.assign(modelError('模型服务尚未配置，可以在设置里开启演示模式。'), { ufNoKey:true });
}

export async function modelResponseError(response){
  let code;
  try { code = (await response.json())?.error?.code; } catch {}
  if(code === 'MODEL_NOT_CONFIGURED'){
    modelState.modelStatus = { ...modelState.modelStatus, configured:false };
    return modelNotConfigured();
  }

  switch(response.status){
    case 400:
    case 413:
      return modelError('模型无法处理这次输入。可以缩短内容后重试。');
    case 403:
      return modelError('当前无法访问模型服务。请从 UFEEL 页面重试。');
    case 429:
      return modelError('模型服务请求过多，请稍后再试。');
    case 504:
      return modelError('模型服务响应超时，请稍后重试。');
    default:
      return modelError('模型服务暂时不可用，请稍后重试。');
  }
}

export function friendlyError(error){
  if(error?.ufModelError) return error.message;
  if(error?.name === 'TimeoutError') return '模型服务响应超时，请稍后重试。';
  if(error?.name === 'AbortError') return '模型连接已中断，请稍后重试。';
  if(/Failed to fetch|NetworkError|load failed/i.test(String(error?.message || ''))){
    return '连不上模型服务，请检查网络后重试。';
  }
  return '模型服务暂时不可用，请稍后重试。';
}

export function initializeModelSettings() {
  modelState.modelStatus = { configured:null, model:UF_MODEL_DEFAULT };

  modelState.modelStatusError = '';
}
