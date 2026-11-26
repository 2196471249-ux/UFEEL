import type { ModelMessage, ModelPurpose, ModelRequest } from '../../src/model-client';

interface Env {
  MODEL_API_KEY?: string;
  MODEL_BASE_URL?: string;
  MODEL_NAME?: string;
}

interface Context {
  request: Request;
  env: Env;
}

const DEFAULT_BASE_URL = 'https://api.deepseek.com';
const DEFAULT_MODEL_NAME = 'deepseek-flash';

const MAX_BODY_BYTES = 192 * 1024;
const MAX_MESSAGE_CHARS = 12_000;
const MAX_TOTAL_CHARS = 32_000;

const MODEL_OPTIONS = {
  chat: { stream: true, max_tokens: 8192, stream_options: { include_usage: true } },
  mood: { stream: false, max_tokens: 600, temperature: 0 },
  title: { stream: false, max_tokens: 60, temperature: 0.3 },
  diary: { stream: false, max_tokens: 1500, temperature: 0.3 },
} satisfies Record<ModelPurpose, { stream: boolean; max_tokens: number; temperature?: number; stream_options?: { include_usage: boolean } }>;

const responseHeaders = {
  'Cache-Control': 'no-store, no-transform',
  'X-Content-Type-Options': 'nosniff',
};

function problem(status: number, code: string, message: string, headers?: Record<string, string>): Response {
  return Response.json({ error: { code, message } }, {
    status,
    headers: { ...responseHeaders, ...headers },
  });
}

function configuration(env: Env): { endpoint: URL; model: string } | null {
  const model = env.MODEL_NAME?.trim() || DEFAULT_MODEL_NAME;
  if (model.length > 160 || /[\r\n]/.test(model)) return null;

  try {
    const endpoint = new URL(env.MODEL_BASE_URL?.trim() || DEFAULT_BASE_URL);
    if (
      endpoint.protocol !== 'https:' || endpoint.username || endpoint.password ||
      endpoint.search || endpoint.hash
    ) return null;
    endpoint.pathname = endpoint.pathname.replace(/\/+$/, '') + '/chat/completions';
    return { endpoint, model };
  } catch {
    return null;
  }
}

async function readPayload(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('缺少请求内容');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const pieces: string[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) throw new RangeError('请求内容过长');
      pieces.push(decoder.decode(value, { stream: true }));
    }
    pieces.push(decoder.decode());
    return JSON.parse(pieces.join(''));
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function modelRequest(value: unknown): ModelRequest | null {
  if (!value || typeof value !== 'object' || !('purpose' in value) || !('messages' in value)) return null;
  const purpose = value.purpose;
  if (purpose !== 'chat' && purpose !== 'mood' && purpose !== 'title' && purpose !== 'diary') return null;
  if (!Array.isArray(value.messages) || !value.messages.length || value.messages.length > 12) return null;

  let totalChars = 0;
  let hasUserMessage = false;
  const messages: ModelMessage[] = [];
  for (const entry of value.messages) {
    if (!entry || typeof entry !== 'object') return null;
    const { role, content } = entry;
    if (role !== 'system' && role !== 'user' && role !== 'assistant') return null;
    if (typeof content !== 'string' || content.length > MAX_MESSAGE_CHARS || !content.trim()) return null;
    if (role === 'user') hasUserMessage = true;
    totalChars += content.length;
    if (totalChars > MAX_TOTAL_CHARS) return null;
    messages.push({ role, content });
  }

  if (!hasUserMessage) return null;
  return { purpose, messages, showReasoning: 'showReasoning' in value && value.showReasoning === true };
}

function providerProblem(status: number): Response {
  switch (status) {
    case 400:
    case 413:
    case 422:
      return problem(400, 'MODEL_INPUT_REJECTED', '模型无法处理这次输入。可以缩短内容后重试。');
    case 429:
      return problem(429, 'MODEL_BUSY', '模型服务请求过多，请稍后再试。');
    case 408:
    case 504:
      return problem(504, 'MODEL_TIMEOUT', '模型服务响应超时，请稍后再试。');
    case 401:
    case 402:
    case 403:
    case 404:
      return problem(502, 'MODEL_CONFIGURATION', '模型服务暂不可用，请联系维护者检查配置。');
    default:
      return problem(502, 'MODEL_UNAVAILABLE', '模型服务暂时不可用，请稍后再试。');
  }
}

export async function onRequest({ request, env }: Context): Promise<Response> {
  const config = configuration(env);
  const key = env.MODEL_API_KEY?.trim();
  if (request.method === 'GET') {
    return Response.json({ configured: Boolean(config && key), model: config?.model ?? '' }, {
      headers: responseHeaders,
    });
  }
  if (request.method !== 'POST') {
    return problem(405, 'METHOD_NOT_ALLOWED', '请求方法不受支持。', { Allow: 'GET, POST' });
  }

  const requestOrigin = request.headers.get('Origin');
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if ((requestOrigin && requestOrigin !== new URL(request.url).origin) || fetchSite === 'cross-site') {
    return problem(403, 'ORIGIN_NOT_ALLOWED', '请从 UFEEL 页面使用模型服务。');
  }
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return problem(415, 'UNSUPPORTED_CONTENT_TYPE', '请以 JSON 提交请求。');
  }
  if (!config || !key) {
    return problem(503, 'MODEL_NOT_CONFIGURED', '模型服务尚未配置，可以先使用演示模式。');
  }
  if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) {
    return problem(413, 'REQUEST_TOO_LARGE', '请求内容过长，请缩短后重试。');
  }

  let input: ModelRequest | null;
  try {
    input = modelRequest(await readPayload(request));
  } catch (error) {
    if (error instanceof RangeError) return problem(413, 'REQUEST_TOO_LARGE', '请求内容过长，请缩短后重试。');
    return problem(400, 'INVALID_JSON', '无法读取提交的内容。');
  }
  if (!input) {
    return problem(400, 'INVALID_REQUEST', '请求内容无效或过长，请检查后重试。');
  }

  const { purpose, messages, showReasoning } = input;
  const payload = { ...MODEL_OPTIONS[purpose], model: config.model, messages };
  const usesDeepSeek = config.endpoint.hostname === 'api.deepseek.com';
  const thinking = usesDeepSeek ? { type: purpose === 'chat' && showReasoning ? 'enabled' : 'disabled' } : undefined;
  const timeout = AbortSignal.timeout(purpose === 'chat' ? 90_000 : 45_000);
  let upstream: Response;
  try {
    upstream = await fetch(config.endpoint, {
      method: 'POST',
      redirect: 'error',
      headers: {
        Accept: purpose === 'chat' ? 'text/event-stream, application/json' : 'application/json',
        'Accept-Encoding': 'identity',
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key,
      },
      signal: request.signal ? AbortSignal.any([request.signal, timeout]) : timeout,
      body: JSON.stringify({ ...payload, thinking }),
    });
  } catch {
    return timeout.aborted
      ? problem(504, 'MODEL_TIMEOUT', '模型服务响应超时，请稍后再试。')
      : problem(502, 'MODEL_UNAVAILABLE', '暂时无法连接模型服务，请稍后再试。');
  }

  if (!upstream.ok) {
    void upstream.body?.cancel().catch(() => {});
    return providerProblem(upstream.status);
  }
  const contentType = upstream.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (!upstream.body || (contentType !== 'application/json' && !(purpose === 'chat' && contentType === 'text/event-stream'))) {
    void upstream.body?.cancel().catch(() => {});
    return problem(502, 'MODEL_RESPONSE_FORMAT', '模型服务返回格式异常。');
  }

  return new Response(upstream.body, {
    headers: { ...responseHeaders, 'Content-Type': contentType + '; charset=utf-8' },
  });
}
