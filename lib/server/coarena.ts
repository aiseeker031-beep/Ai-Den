import OpenAI from 'openai';
import type { CoarenaModel } from '../types';
import { loadStore, updateSettings } from './store';

const DEFAULT_BASE_URL = 'https://coarena.ai/api/v1';
const PREFERRED_FREE_MODEL = 'deepseek-v4-1-flash-1017';
const REQUEST_TIMEOUT_MS = 45_000;
const MODELS_CACHE_TTL_MS = 5 * 60 * 1000;

export interface ProviderStatus {
  configured: boolean;
  connected: boolean;
  baseUrl: string;
  selectedModel: string;
  preferredModel: string;
  availableModelsCount: number;
  freeModelsCount: number;
  lastCheckedAt: string | null;
  error?: string;
}

export interface ChatCompletionResult {
  text: string;
  requestId: string | null;
  model: string;
  latencyMs: number;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

class ConcurrencySemaphore {
  private active = 0;
  private queue: Array<() => void> = [];

  constructor(private getLimit: () => number) {}

  async acquire(): Promise<void> {
    const limit = Math.max(1, this.getLimit());
    if (this.active < limit) {
      this.active += 1;
      return;
    }
    await new Promise<void>((resolve) => {
      this.queue.push(resolve);
    });
    this.active += 1;
  }

  release(): void {
    this.active = Math.max(0, this.active - 1);
    const next = this.queue.shift();
    if (next) next();
  }
}

const globalForCoarena = globalThis as unknown as {
  __coarenaModelsCache?: { models: CoarenaModel[]; fetchedAt: number; error?: string };
  __coarenaSemaphore?: ConcurrencySemaphore;
};

function getSemaphore(): ConcurrencySemaphore {
  if (!globalForCoarena.__coarenaSemaphore) {
    globalForCoarena.__coarenaSemaphore = new ConcurrencySemaphore(
      () => loadStore().settings.maxConcurrency || 2,
    );
  }
  return globalForCoarena.__coarenaSemaphore;
}

export function getCoarenaBaseUrl(): string {
  const raw = (process.env.COARENA_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_BASE_URL;
    }
    return raw;
  } catch {
    return DEFAULT_BASE_URL;
  }
}

export function isCoarenaConfigured(): boolean {
  const key = process.env.COARENA_API_KEY?.trim();
  return Boolean(key && key.length > 4 && key !== 'YOUR_NEW_API_KEY');
}

export function redactSecrets(input: string): string {
  const key = process.env.COARENA_API_KEY?.trim();
  let safe = input;
  if (key && key.length > 4) {
    safe = safe.split(key).join('[REDACTED_KEY]');
  }
  return safe.replace(/(sk-[a-zA-Z0-9_-]{8,}|Bearer\s+[a-zA-Z0-9._-]{8,})/gi, '[REDACTED_TOKEN]');
}

function createClient(): OpenAI {
  const apiKey = process.env.COARENA_API_KEY?.trim();
  if (!apiKey || apiKey === 'YOUR_NEW_API_KEY') {
    throw new Error(
      'COARENA_API_KEY is not configured on the server. Add it to your environment secrets to execute live AI orchestration.',
    );
  }
  return new OpenAI({
    baseURL: getCoarenaBaseUrl(),
    apiKey,
    timeout: REQUEST_TIMEOUT_MS,
    maxRetries: 0, // Managed by our rate-limit-aware bounded backoff
  });
}

function parseNumericPrice(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function normalizeModelEntry(raw: Record<string, unknown>): CoarenaModel {
  const id = String(raw.id || 'unknown-model');
  const name = String(raw.name || raw.display_name || id);
  const ownedBy = raw.owned_by ? String(raw.owned_by) : undefined;
  const pricing = (raw.pricing && typeof raw.pricing === 'object'
    ? (raw.pricing as Record<string, unknown>)
    : {}) as Record<string, unknown>;

  const promptPrice = parseNumericPrice(pricing.prompt ?? pricing.input ?? raw.prompt_price);
  const completionPrice = parseNumericPrice(
    pricing.completion ?? pricing.output ?? raw.completion_price,
  );

  const isExplicitFree =
    raw.free === true ||
    raw.is_free === true ||
    String(raw.tier || '').toLowerCase() === 'free' ||
    id.toLowerCase().includes(':free');

  const isZeroPriced =
    promptPrice !== null && completionPrice !== null
      ? promptPrice === 0 && completionPrice === 0
      : promptPrice === 0 || completionPrice === 0;

  const isFree = isExplicitFree || isZeroPriced;

  const contextLength = parseNumericPrice(
    raw.context_length ?? raw.context_window ?? raw.max_context_tokens,
  );

  const caps = (raw.capabilities && typeof raw.capabilities === 'object'
    ? (raw.capabilities as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const supportedParams = Array.isArray(raw.supported_parameters)
    ? raw.supported_parameters.map(String)
    : [];

  return {
    id,
    name,
    ownedBy,
    isFree,
    promptPrice,
    completionPrice,
    contextLength,
    capabilities: {
      chat: caps.chat !== false,
      jsonMode:
        caps.json_mode === true ||
        caps.structured_outputs === true ||
        supportedParams.includes('response_format'),
      tools:
        caps.tools === true ||
        caps.function_calling === true ||
        supportedParams.includes('tools'),
      vision: caps.vision === true || caps.image_input === true,
    },
    rawPricing: Object.keys(pricing).length > 0 ? pricing : undefined,
  };
}

/**
 * Pure selection logic (exported for unit tests):
 * 1. Prefer `deepseek-v4-1-flash-1017` when present and listed as free.
 * 2. Otherwise select the first available zero-priced / free model.
 * 3. Otherwise fall back to the configured default or first listed model.
 */
export function selectPreferredModel(
  models: CoarenaModel[],
  currentSelected?: string,
  preferredId = process.env.COARENA_DEFAULT_MODEL || PREFERRED_FREE_MODEL,
): string {
  if (models.length === 0) {
    return currentSelected || preferredId;
  }
  const preferredFree = models.find((m) => m.id === preferredId && m.isFree);
  if (preferredFree) return preferredFree.id;

  const firstFree = models.find((m) => m.isFree);
  if (firstFree) return firstFree.id;

  const preferredAny = models.find((m) => m.id === preferredId);
  if (preferredAny) return preferredAny.id;

  if (currentSelected && models.some((m) => m.id === currentSelected)) {
    return currentSelected;
  }
  return models[0].id;
}

export async function fetchCoarenaModels(forceRefresh = false): Promise<{
  models: CoarenaModel[];
  status: ProviderStatus;
}> {
  const baseUrl = getCoarenaBaseUrl();
  const configured = isCoarenaConfigured();
  const store = loadStore();
  const preferredModel = process.env.COARENA_DEFAULT_MODEL || PREFERRED_FREE_MODEL;

  const cached = globalForCoarena.__coarenaModelsCache;
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < MODELS_CACHE_TTL_MS) {
    const freeCount = cached.models.filter((m) => m.isFree).length;
    return {
      models: cached.models,
      status: {
        configured,
        connected: configured && !cached.error && cached.models.length > 0,
        baseUrl,
        selectedModel: store.settings.globalModel,
        preferredModel,
        availableModelsCount: cached.models.length,
        freeModelsCount: freeCount,
        lastCheckedAt: new Date(cached.fetchedAt).toISOString(),
        error:
          cached.error ||
          (!configured
            ? 'Models loaded, but COARENA_API_KEY is not set for live agent completions.'
            : undefined),
      },
    };
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (configured && process.env.COARENA_API_KEY) {
    headers.Authorization = `Bearer ${process.env.COARENA_API_KEY.trim()}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);

  try {
    const res = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      headers,
      signal: controller.signal,
      cache: 'no-store',
    });

    if (!res.ok) {
      const bodyText = redactSecrets((await res.text().catch(() => '')).slice(0, 240));
      const errMsg = configured
        ? `Coarena /models returned HTTP ${res.status}${bodyText ? `: ${bodyText}` : ''}`
        : `COARENA_API_KEY not configured (HTTP ${res.status} from ${baseUrl}/models)`;
      globalForCoarena.__coarenaModelsCache = { models: [], fetchedAt: Date.now(), error: errMsg };
      return {
        models: [],
        status: {
          configured,
          connected: false,
          baseUrl,
          selectedModel: store.settings.globalModel,
          preferredModel,
          availableModelsCount: 0,
          freeModelsCount: 0,
          lastCheckedAt: new Date().toISOString(),
          error: errMsg,
        },
      };
    }

    const payload = (await res.json()) as { data?: unknown[]; models?: unknown[] } | unknown[];
    const list = Array.isArray(payload)
      ? payload
      : Array.isArray(payload.data)
        ? payload.data
        : Array.isArray(payload.models)
          ? payload.models
          : [];

    const models = list
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(normalizeModelEntry);

    globalForCoarena.__coarenaModelsCache = { models, fetchedAt: Date.now() };

    // Auto-select preferred free model if current global model is unavailable
    if (models.length > 0 && !models.some((m) => m.id === store.settings.globalModel)) {
      const autoModel = selectPreferredModel(models, store.settings.globalModel, preferredModel);
      updateSettings({ globalModel: autoModel });
    }

    const latestModel = loadStore().settings.globalModel;
    const freeCount = models.filter((m) => m.isFree).length;

    return {
      models,
      status: {
        configured,
        connected: configured && models.length > 0,
        baseUrl,
        selectedModel: latestModel,
        preferredModel,
        availableModelsCount: models.length,
        freeModelsCount: freeCount,
        lastCheckedAt: new Date().toISOString(),
        error: configured
          ? undefined
          : 'Models loaded, but COARENA_API_KEY is not set for live agent completions.',
      },
    };
  } catch (err: unknown) {
    const msg = redactSecrets(err instanceof Error ? err.message : 'Failed to reach Coarena API');
    const errMsg = configured
      ? `Coarena connection error: ${msg}`
      : `COARENA_API_KEY not configured (${msg})`;
    globalForCoarena.__coarenaModelsCache = { models: [], fetchedAt: Date.now(), error: errMsg };
    return {
      models: [],
      status: {
        configured,
        connected: false,
        baseUrl,
        selectedModel: store.settings.globalModel,
        preferredModel,
        availableModelsCount: 0,
        freeModelsCount: 0,
        lastCheckedAt: new Date().toISOString(),
        error: errMsg,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

function isRetryableError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return msg.includes('timeout') || msg.includes('rate limit') || msg.includes('econnreset');
}

export async function runCoarenaCompletion(params: {
  model?: string | null;
  systemPrompt: string;
  userPrompt: string;
  expectJson?: boolean;
  temperature?: number;
  maxTokens?: number;
}): Promise<ChatCompletionResult> {
  const store = loadStore();
  const modelId = params.model || store.settings.globalModel || PREFERRED_FREE_MODEL;
  const cachedModels = globalForCoarena.__coarenaModelsCache?.models || [];
  const modelMeta = cachedModels.find((m) => m.id === modelId);

  const semaphore = getSemaphore();
  await semaphore.acquire();

  const maxAttempts = 3;
  let lastError: unknown;

  try {
    const client = createClient();

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const startedAt = Date.now();
      try {
        const useJsonResponseFormat = Boolean(params.expectJson && modelMeta?.capabilities.jsonMode);
        const completion = await client.chat.completions.create({
          model: modelId,
          temperature: params.temperature ?? 0.3,
          max_tokens: params.maxTokens ?? 1800,
          ...(useJsonResponseFormat ? { response_format: { type: 'json_object' } } : {}),
          messages: [
            { role: 'system', content: params.systemPrompt },
            { role: 'user', content: params.userPrompt },
          ],
        });

        const text = completion.choices?.[0]?.message?.content?.trim() || '';
        if (!text) {
          throw new Error('Coarena returned an empty completion response.');
        }

        const requestId =
          completion.id ||
          (completion as unknown as { request_id?: string }).request_id ||
          null;

        return {
          text,
          requestId,
          model: completion.model || modelId,
          latencyMs: Date.now() - startedAt,
          usage: {
            promptTokens: completion.usage?.prompt_tokens ?? 0,
            completionTokens: completion.usage?.completion_tokens ?? 0,
            totalTokens: completion.usage?.total_tokens ?? 0,
          },
        };
      } catch (err: unknown) {
        lastError = err;
        if (attempt < maxAttempts && isRetryableError(err)) {
          const backoffMs = Math.min(8000, 750 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 250));
          await new Promise((r) => setTimeout(r, backoffMs));
          continue;
        }
        break;
      }
    }

    const message = redactSecrets(
      lastError instanceof Error ? lastError.message : 'Unknown Coarena API error',
    );
    throw new Error(message);
  } finally {
    semaphore.release();
  }
}

export async function submitCoarenaFeedback(
  requestId: string,
  rating: 'up' | 'down',
): Promise<{ submitted: boolean; statusText: string }> {
  if (!requestId || requestId.trim().length < 3) {
    return { submitted: false, statusText: 'Missing valid provider request_id' };
  }
  if (!isCoarenaConfigured()) {
    return {
      submitted: false,
      statusText: 'Recorded locally — COARENA_API_KEY not configured to transmit upstream',
    };
  }

  const baseUrl = getCoarenaBaseUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetch(`${baseUrl}/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.COARENA_API_KEY!.trim()}`,
      },
      body: JSON.stringify({
        request_id: requestId,
        rating,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const txt = redactSecrets((await res.text().catch(() => '')).slice(0, 180));
      return { submitted: false, statusText: `Provider HTTP ${res.status}: ${txt || res.statusText}` };
    }
    return { submitted: true, statusText: `Submitted to Coarena (HTTP ${res.status})` };
  } catch (err: unknown) {
    return {
      submitted: false,
      statusText: redactSecrets(err instanceof Error ? err.message : 'Network error sending feedback'),
    };
  } finally {
    clearTimeout(timer);
  }
}
