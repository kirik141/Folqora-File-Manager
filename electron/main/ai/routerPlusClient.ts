// RouterPlus gateway client (OpenAI-compatible surface).
// Base URL: https://api.routerplus.com/v1. Key: ROUTERPLUS_API_KEY, read from the
// process environment only and never sent to the renderer or written to a file.

export const ROUTERPLUS_BASE_URL = 'https://api.routerplus.com/v1';
export const ROUTERPLUS_BILLING_URL = 'https://app.routerplus.com/console/billing';
export const ROUTERPLUS_MIN_CREDIT_USD = 25;

// Model ids live in one place. Override with ROUTERPLUS_MODEL.
const DEFAULT_MODEL = 'gpt-4o-mini';
const DEFAULT_MAX_TOKENS = 1024;

export interface RouterPlusMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface RouterPlusChatOptions {
  model?: string;
  maxTokens?: number;
  timeoutMs?: number;
}

export class RouterPlusError extends Error {
  errorType: string;
  status: number;
  requestId?: string;
  addCreditRequired: boolean;

  constructor(
    message: string,
    info: { errorType: string; status?: number; requestId?: string; addCreditRequired?: boolean }
  ) {
    super(message);
    this.name = 'RouterPlusError';
    this.errorType = info.errorType;
    this.status = info.status ?? 0;
    this.requestId = info.requestId;
    this.addCreditRequired = !!info.addCreditRequired;
  }
}

export function getRouterPlusApiKey(): string {
  return (process.env.ROUTERPLUS_API_KEY || '').trim();
}

export function isRouterPlusConfigured(): boolean {
  return getRouterPlusApiKey().length > 0;
}

export function getRouterPlusModel(): string {
  return (process.env.ROUTERPLUS_MODEL || '').trim() || DEFAULT_MODEL;
}

export const ROUTERPLUS_CREDIT_PROMPT =
  `RouterPlus has no free credit. Before any test call, add at least $${ROUTERPLUS_MIN_CREDIT_USD} ` +
  `yourself at ${ROUTERPLUS_BILLING_URL}, then set ROUTERPLUS_CREDIT_CONFIRMED=1.`;

function isCreditConfirmed(): boolean {
  return (process.env.ROUTERPLUS_CREDIT_CONFIRMED || '').trim() === '1';
}

function requireReady(): { apiKey: string; model: string } {
  const apiKey = getRouterPlusApiKey();
  if (!apiKey) {
    throw new RouterPlusError(
      'RouterPlus is not configured: set ROUTERPLUS_API_KEY in the environment.',
      { errorType: 'missing_api_key' }
    );
  }
  if (!isCreditConfirmed()) {
    throw new RouterPlusError(ROUTERPLUS_CREDIT_PROMPT, {
      errorType: 'credit_not_confirmed',
      addCreditRequired: true,
    });
  }
  return { apiKey, model: getRouterPlusModel() };
}

function buildHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'HTTP-Referer': 'https://github.com/folqora-file-manager',
    'X-Title': 'Folqora-File-Manager',
  };
}

function normalizeMaxTokens(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_MAX_TOKENS;
  return Math.min(32768, Math.max(1, Math.floor(value)));
}

async function toRouterPlusError(res: Response): Promise<RouterPlusError> {
  const requestId = res.headers.get('x-request-id') || undefined;
  let errorType = res.headers.get('x-tm-error-code') || '';
  let message = '';
  try {
    const body = await res.json() as {
      error?: { message?: string; metadata?: { error_type?: string } };
    };
    errorType = body?.error?.metadata?.error_type || errorType;
    if (typeof body?.error?.message === 'string') message = body.error.message;
  } catch {}

  // A 429 insufficient_quota means money or a spend cap. A retry cannot help:
  // ask the developer to add credit instead.
  if (res.status === 429 && errorType === 'insufficient_quota') {
    return new RouterPlusError(
      `RouterPlus: insufficient quota. Add at least $${ROUTERPLUS_MIN_CREDIT_USD} at ${ROUTERPLUS_BILLING_URL} ` +
      `and try again.${requestId ? ` Request ID: ${requestId}` : ''}`,
      { errorType: 'insufficient_quota', status: res.status, requestId, addCreditRequired: true }
    );
  }

  return new RouterPlusError(
    `RouterPlus error (${errorType || 'unknown'}, HTTP ${res.status})` +
    `${requestId ? `, request ${requestId}` : ''}: ${message || res.statusText}`,
    { errorType: errorType || 'unknown', status: res.status, requestId }
  );
}

export async function routerPlusChat(
  messages: RouterPlusMessage[],
  options?: RouterPlusChatOptions
): Promise<{ text: string; costUsd?: number; requestId?: string }> {
  const { apiKey, model } = requireReady();
  const res = await fetch(`${ROUTERPLUS_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(apiKey),
    body: JSON.stringify({
      model: options?.model || model,
      max_tokens: normalizeMaxTokens(options?.maxTokens),
      messages,
    }),
    signal: AbortSignal.timeout(options?.timeoutMs ?? 60000),
  });

  if (!res.ok) throw await toRouterPlusError(res);

  const data = await res.json() as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { cost?: number };
  };
  return {
    text: data?.choices?.[0]?.message?.content || '',
    costUsd: typeof data?.usage?.cost === 'number' ? data.usage.cost : undefined,
    requestId: res.headers.get('x-request-id') || undefined,
  };
}

export async function* routerPlusChatStream(
  messages: RouterPlusMessage[],
  options?: RouterPlusChatOptions,
  abortSignal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  const { apiKey, model } = requireReady();
  const timeoutSignal = AbortSignal.timeout(options?.timeoutMs ?? 90000);
  const signal = abortSignal ? AbortSignal.any([abortSignal, timeoutSignal]) : timeoutSignal;

  const res = await fetch(`${ROUTERPLUS_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(apiKey),
    body: JSON.stringify({
      model: options?.model || model,
      max_tokens: normalizeMaxTokens(options?.maxTokens),
      stream: true,
      messages,
    }),
    signal,
  });

  if (!res.ok) throw await toRouterPlusError(res);
  if (!res.body) {
    throw new RouterPlusError('RouterPlus returned no response body', { errorType: 'empty_response', status: res.status });
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload) continue;
        if (payload === '[DONE]') return;
        try {
          const chunk = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const content = chunk.choices?.[0]?.delta?.content;
          if (content) yield content;
        } catch {}
      }
    }
  } finally {
    reader.releaseLock();
  }
}