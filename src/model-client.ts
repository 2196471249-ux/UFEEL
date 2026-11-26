export type ModelPurpose = 'chat' | 'mood' | 'title' | 'diary';

export interface ModelMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ModelRequest {
  purpose: ModelPurpose;
  messages: ModelMessage[];
  showReasoning?: boolean;
}

export interface ModelStatus {
  configured: boolean;
  model: string;
}

const endpoint = '/api/chat';

export function requestModel({
  purpose,
  messages,
  showReasoning,
  signal,
}: ModelRequest & { signal?: AbortSignal }): Promise<Response> {
  const timeout = AbortSignal.timeout(purpose === 'chat' ? 100_000 : 55_000);
  return fetch(endpoint, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    body: JSON.stringify({ purpose, messages, showReasoning }),
  });
}

export async function getModelStatus(signal?: AbortSignal): Promise<ModelStatus> {
  const timeout = AbortSignal.timeout(8_000);
  const response = await fetch(endpoint, {
    cache: 'no-store',
    credentials: 'same-origin',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('无法读取模型服务状态，请确认 Pages Function 已运行。');
  }
  const status: unknown = await response.json();
  if (
    !status || typeof status !== 'object' ||
    !('configured' in status) || typeof status.configured !== 'boolean' ||
    !('model' in status) || typeof status.model !== 'string'
  ) {
    throw new Error('模型服务状态格式异常。');
  }
  return { configured: status.configured, model: status.model };
}
