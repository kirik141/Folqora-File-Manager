import fs from 'fs';
import path from 'path';
import { app } from 'electron';

// ==================== CONFIG ====================

interface OllamaConfig {
  url: string;
  model: string;
  /** Model that can look at pictures, for example moondream or llava. */
  visionModel?: string;
}

const DEFAULT_CONFIG: OllamaConfig = {
  url: 'http://127.0.0.1:11434',
  model: 'qwen2.5:1.5b',
};

// ==================== LICENSE WHITELIST ====================

interface ModelLicense {
  license: string;
  free: boolean;
  size: string;
  description: string;
}

const FREE_MODELS: Record<string, ModelLicense> = {
  // Qwen 2.5 series (Apache 2.0)
  'qwen2.5:0.5b': { license: 'Apache 2.0', free: true, size: '0.5B', description: 'Small, fast, ideal for basic tasks' },
  'qwen2.5:1.5b': { license: 'Apache 2.0', free: true, size: '1.5B', description: 'Good balance of speed and quality' },
  'qwen2.5:3b': { license: 'Apache 2.0', free: true, size: '3B', description: 'Recommended for best results' },
  'qwen2.5:7b': { license: 'Apache 2.0', free: true, size: '7B', description: 'High quality, requires more RAM' },
  'qwen2.5:14b': { license: 'Apache 2.0', free: true, size: '14B', description: 'Very high quality' },
  'qwen2.5:32b': { license: 'Apache 2.0', free: true, size: '32B', description: 'Maximum quality, requires GPU' },
  'qwen2.5:72b': { license: 'Apache 2.0', free: true, size: '72B', description: 'Largest Qwen model' },

  // Llama 3.2 (Llama 3.2 Community License)
  'llama3.2:1b': { license: 'Llama 3.2 Community', free: true, size: '1B', description: 'Meta lightweight model' },
  'llama3.2:3b': { license: 'Llama 3.2 Community', free: true, size: '3B', description: 'Meta balanced model' },

  // Phi-3 (MIT License)
  'phi3:mini': { license: 'MIT', free: true, size: '3.8B', description: 'Microsoft compact model' },

  // Gemma 2 (Gemma Terms of Use)
  'gemma2:2b': { license: 'Gemma Terms', free: true, size: '2B', description: 'Google lightweight model' },

  // Mistral (Apache 2.0)
  'mistral:7b': { license: 'Apache 2.0', free: true, size: '7B', description: 'Mistral AI model' },

  // DeepSeek (MIT License)
  'deepseek-r1:1.5b': { license: 'MIT', free: true, size: '1.5B', description: 'DeepSeek reasoning model' },
};

/**
 * Check if a model is in the free/open-source whitelist
 */
export function isModelLicenseFree(modelName: string): { free: boolean; info?: ModelLicense } {
  const normalized = modelName.toLowerCase().trim();
  // Check exact match first
  if (FREE_MODELS[normalized]) {
    return { free: true, info: FREE_MODELS[normalized] };
  }
  // Check prefix match (e.g., "qwen2.5:3b-q4_0" matches "qwen2.5:3b")
  for (const [key, value] of Object.entries(FREE_MODELS)) {
    if (normalized.startsWith(key)) {
      return { free: true, info: value };
    }
  }
  return { free: false };
}

/**
 * Get all whitelisted models for display
 */
export function getWhitelistedModels(): Record<string, ModelLicense> {
  return { ...FREE_MODELS };
}

/**
 * Get license warning message for non-whitelisted models
 */
export function getModelLicenseWarning(modelName: string, lang: string = 'ru'): string | null {
  const check = isModelLicenseFree(modelName);
  if (check.free) return null;

  const warnings: Record<string, string> = {
    ru: `⚠️ Модель «${modelName}» не в списке свободных моделей. Лицензия не проверена. Используйте только модели с подтверждённой свободной лицензией (Apache 2.0, MIT, Llama Community).`,
    en: `⚠️ Model "${modelName}" is not in the free models list. License not verified. Only use models with confirmed free licenses (Apache 2.0, MIT, Llama Community).`,
    zh: `⚠️ 模型"${modelName}"不在免费模型列表中。许可证未验证。请仅使用已确认的自由许可证模型（Apache 2.0、MIT、Llama Community）。`,
  };
  return warnings[lang] || warnings.en;
}

// ==================== MODEL DETECTION ====================

interface DetectedModel {
  name: string;
  source: 'ollama' | 'lmstudio' | 'system';
  path?: string;
  size?: number;
  available?: boolean; // Is model currently accessible
}

/**
 * Detect locally installed AI models (Ollama, LM Studio, and running instances)
 */
export async function detectLocalModels(): Promise<DetectedModel[]> {
  const models: DetectedModel[] = [];

  // 1. Check running Ollama instance (most reliable)
  try {
    const config = loadConfig();
    const connCheck = await checkConnection(config.url);
    if (connCheck.ok) {
      const liveModels = await listModels(config.url);
      for (const m of liveModels) {
        models.push({
          name: m.name,
          source: 'ollama',
          size: m.size,
          available: true,
        });
      }
    }
  } catch {}

  // 2. Detect Ollama models from filesystem
  try {
    const ollamaModels = await detectOllamaModels();
    for (const m of ollamaModels) {
      if (!models.find(x => x.name === m.name)) {
        models.push(m);
      }
    }
  } catch {}

  // 3. Detect LM Studio models
  try {
    const lmstudioModels = await detectLMStudioModels();
    for (const m of lmstudioModels) {
      if (!models.find(x => x.name === m.name)) {
        models.push(m);
      }
    }
  } catch {}

  // 4. Check LM Studio running instance (default port 1234)
  try {
    const lmstudioUrl = 'http://127.0.0.1:1234';
    const res = await fetch(`${lmstudioUrl}/v1/models`, { signal: AbortSignal.timeout(2000) });
    if (res.ok) {
      const data = await res.json() as { data?: Array<{ id: string }> };
      if (data.data) {
        for (const m of data.data) {
          if (!models.find(x => x.name === m.id)) {
            models.push({
              name: m.id,
              source: 'lmstudio',
              available: true,
            });
          }
        }
      }
    }
  } catch {}

  return models;
}

/**
 * Detect Ollama models from ~/.ollama/models and other locations
 */
async function detectOllamaModels(): Promise<DetectedModel[]> {
  const models: DetectedModel[] = [];
  const username = process.env.USERNAME || '';

  // Common Ollama model paths on Windows
  const possiblePaths = [
    path.join('C:', 'Users', username, '.ollama', 'models'),
    path.join(process.env.USERPROFILE || '', '.ollama', 'models'),
    path.join(process.env.APPDATA || '', 'Ollama', 'models'),
    path.join(process.env.LOCALAPPDATA || '', 'Ollama', 'models'),
  ];

  for (const modelsDir of possiblePaths) {
    try {
      if (!fs.existsSync(modelsDir)) continue;

      // Ollama stores models in: manifests/registry.ollama.ai/library/<model-name>
      const manifestPath = path.join(modelsDir, 'manifests', 'registry.ollama.ai', 'library');
      if (fs.existsSync(manifestPath)) {
        const modelDirs = fs.readdirSync(manifestPath, { withFileTypes: true });
        for (const dir of modelDirs) {
          if (dir.isDirectory()) {
            // Check if this model has version directories (indicates it's downloaded)
            const modelPath = path.join(manifestPath, dir.name);
            const versions = fs.readdirSync(modelPath, { withFileTypes: true });
            if (versions.length > 0) {
              models.push({
                name: dir.name,
                source: 'ollama',
                path: modelPath,
                available: true,
              });
            }
          }
        }
      }
    } catch {}
  }

  return models;
}

/**
 * Detect LM Studio models from various locations
 */
async function detectLMStudioModels(): Promise<DetectedModel[]> {
  const models: DetectedModel[] = [];
  const username = process.env.USERNAME || '';
  
  // Common LM Studio model paths on Windows
  const possiblePaths = [
    path.join('C:', 'Users', username, '.cache', 'lm-studio', 'models'),
    path.join(process.env.USERPROFILE || '', '.cache', 'lm-studio', 'models'),
    path.join(process.env.APPDATA || '', 'LM Studio', 'models'),
    path.join(process.env.LOCALAPPDATA || '', 'LM Studio', 'models'),
    path.join('C:', 'Users', username, 'AppData', 'Local', 'LM Studio', 'models'),
    path.join('C:', 'Users', username, 'AppData', 'Roaming', 'LM Studio', 'models'),
  ];
  
  for (const modelsDir of possiblePaths) {
    try {
      if (fs.existsSync(modelsDir)) {
        // Scan for model directories
        const entries = fs.readdirSync(modelsDir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory() && !entry.name.startsWith('.')) {
            models.push({
              name: entry.name,
              source: 'lmstudio',
              path: path.join(modelsDir, entry.name),
            });
          }
        }
      }
    } catch {}
  }
  
  return models;
}

/**
 * Get recommended models with installation instructions
 */
export function getRecommendedModels(): Array<{
  name: string;
  license: string;
  free: boolean;
  size: string;
  description: string;
  installCommand: string;
}> {
  return [
    {
      name: 'qwen2.5:0.5b',
      license: 'Apache 2.0',
      free: true,
      size: '0.5B',
      description: 'Small, fast, ideal for basic tasks',
      installCommand: 'ollama pull qwen2.5:0.5b',
    },
    {
      name: 'qwen2.5:3b',
      license: 'Apache 2.0',
      free: true,
      size: '3B',
      description: 'Recommended for best results',
      installCommand: 'ollama pull qwen2.5:3b',
    },
    {
      name: 'llama3.2:3b',
      license: 'Llama 3.2 Community',
      free: true,
      size: '3B',
      description: 'Meta balanced model',
      installCommand: 'ollama pull llama3.2:3b',
    },
    {
      name: 'deepseek-r1:1.5b',
      license: 'MIT',
      free: true,
      size: '1.5B',
      description: 'DeepSeek reasoning model',
      installCommand: 'ollama pull deepseek-r1:1.5b',
    },
    {
      name: 'phi3:mini',
      license: 'MIT',
      free: true,
      size: '3.8B',
      description: 'Microsoft compact model',
      installCommand: 'ollama pull phi3:mini',
    },
    {
      name: 'gemma2:2b',
      license: 'Gemma Terms',
      free: true,
      size: '2B',
      description: 'Google lightweight model',
      installCommand: 'ollama pull gemma2:2b',
    },
    {
      name: 'mistral:7b',
      license: 'Apache 2.0',
      free: true,
      size: '7B',
      description: 'Mistral AI model',
      installCommand: 'ollama pull mistral:7b',
    },
  ];
}

function getConfigPath(): string {
  return path.join(app.getPath('userData'), 'ollama-config.json');
}

export function loadConfig(): OllamaConfig {
  try {
    const raw = fs.readFileSync(getConfigPath(), 'utf-8');
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(config: Partial<OllamaConfig>): OllamaConfig {
  const current = loadConfig();
  const merged = { ...current, ...config };
  try {
    fs.writeFileSync(getConfigPath(), JSON.stringify(merged, null, 2), 'utf-8');
  } catch {}
  return merged;
}

// ==================== OLLAMA API ====================

export interface OllamaModel {
  name: string;
  size: number;
  modified_at: string;
  details?: { family?: string; parameter_size?: string; quantization_level?: string };
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  temperature?: number;
  num_predict?: number;
  top_p?: number;
}

// ==================== CHAT HISTORY ====================
const MAX_HISTORY = 10;
const chatHistory: ChatMessage[] = [];

export function addToChatHistory(role: 'user' | 'assistant', content: string): void {
  chatHistory.push({ role, content });
  // Keep only last N messages
  while (chatHistory.length > MAX_HISTORY) {
    chatHistory.shift();
  }
}

export function getChatHistory(): ChatMessage[] {
  return [...chatHistory];
}

export function clearChatHistory(): void {
  chatHistory.length = 0;
}

// Check if Ollama is running
export async function checkConnection(url?: string): Promise<{ ok: boolean; latencyMs?: number; error?: string }> {
  const config = loadConfig();
  const baseUrl = url || config.url;
  const start = Date.now();
  try {
    const res = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      return { ok: true, latencyMs: Date.now() - start };
    }
    return { ok: false, error: `HTTP ${res.status}` };
  } catch (err: any) {
    return { ok: false, error: err.message || 'Connection failed' };
  }
}

// List available models
export async function listModels(url?: string): Promise<OllamaModel[]> {
  const config = loadConfig();
  const baseUrl = url || config.url;
  try {
    const res = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    const data = await res.json() as { models?: OllamaModel[] };
    return data.models || [];
  } catch {
    return [];
  }
}

// Non-streaming chat (simple completion)
export async function chat(
  messages: ChatMessage[],
  options?: ChatOptions & { url?: string; model?: string }
): Promise<string> {
  const config = loadConfig();
  const baseUrl = options?.url || config.url;
  const model = options?.model || config.model;

  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      options: {
        temperature: options?.temperature ?? 0.3,
        num_predict: options?.num_predict ?? 1024,
        top_p: options?.top_p ?? 0.9,
      },
    }),
    signal: AbortSignal.timeout(120000),
  });

  if (!res.ok) throw new Error(`Ollama error: ${res.status}`);
  const data = await res.json() as { message?: { content?: string } };
  return data.message?.content || '';
}

// Streaming chat — yields tokens as they arrive
export async function* chatStream(
  messages: ChatMessage[],
  options?: ChatOptions & { url?: string; model?: string },
  abortSignal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  const config = loadConfig();
  const baseUrl = options?.url || config.url;
  const model = options?.model || config.model;

  // Add earlier turns between the system prompt and the new question. The last
  // history entry is the question itself, so it is left out here.
  const past = chatHistory.slice(0, -1).slice(-6);
  const fullMessages = messages.length > 1
    ? [messages[0], ...past, ...messages.slice(1)]
    : [...past, ...messages];

  // Slow CPU models need more time to finish an answer.
  const timeoutSignal = AbortSignal.timeout(120000);
  const signal = abortSignal 
    ? AbortSignal.any([abortSignal, timeoutSignal])
    : timeoutSignal;

  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: fullMessages,
      stream: true,
      options: {
        temperature: options?.temperature ?? 0.2,
        num_predict: options?.num_predict ?? 768,
        top_p: options?.top_p ?? 0.9,
      },
    }),
    signal,
  });

  if (!res.ok) throw new Error(`Ollama error: ${res.status}`);
  if (!res.body) throw new Error('No response body');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      // Timeout 30s per token read to prevent infinite hangs
      let readTimeout: ReturnType<typeof setTimeout> | null = null;
      let readResult: { done: boolean; value: Uint8Array | undefined };
      try {
        readResult = await Promise.race([
          reader.read(),
          new Promise<{ done: true; value: undefined }>((_, reject) => {
            readTimeout = setTimeout(() => reject(new Error('Stream read timeout')), 90000);
          }),
        ]);
      } finally {
        if (readTimeout) clearTimeout(readTimeout);
      }
      const { done, value } = readResult!;
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const chunk = JSON.parse(line) as { message?: { content?: string }; done?: boolean };
          if (chunk.message?.content) {
            yield chunk.message.content;
          }
          if (chunk.done) return;
        } catch {}
      }
    }

    // Process remaining buffer
    if (buffer.trim()) {
      try {
        const chunk = JSON.parse(buffer) as { message?: { content?: string } };
        if (chunk.message?.content) yield chunk.message.content;
      } catch {}
    }
  } finally {
    reader.releaseLock();
  }
}

// ==================== HELPERS ====================

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) { size /= 1024; i++; }
  return `${size.toFixed(i > 0 ? 1 : 0)} ${units[i]}`;
}
