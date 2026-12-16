// System prompt and reply parser for the local AI assistant.
//
// The assistant gets a compact picture of the open folder, the selection and
// the actions it may ask the app to run. The model answers in the user's
// language and may append JSON action lines. `parseAssistantReply` turns those
// lines into real app actions and hides them from the visible chat text.

interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  modified: number;
  extension?: string;
}

interface FileContext {
  currentPath: string;
  files: FileEntry[];
  selectedFiles?: FileEntry[];
  language?: string;
}

export interface AssistantAction {
  type: string;
  label: string;
  params: Record<string, string>;
}

const LANG_NAMES: Record<string, string> = {
  ru: 'Russian', en: 'English', zh: 'Chinese', es: 'Spanish',
  ja: 'Japanese', de: 'German', fr: 'French', ar: 'Arabic',
  pt: 'Portuguese', it: 'Italian', ko: 'Korean', pl: 'Polish',
  tr: 'Turkish', nl: 'Dutch', sv: 'Swedish', uk: 'Ukrainian',
};

function humanSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) { size /= 1024; i++; }
  return `${size.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function shortDate(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function buildSystemPrompt(ctx: FileContext): string {
  const langName = LANG_NAMES[ctx.language || 'en'] || 'English';
  const files = ctx.files.filter((f) => f && f.name);
  const fileCount = files.filter((f) => !f.isDirectory).length;
  const folderCount = files.filter((f) => f.isDirectory).length;
  const totalSize = files.reduce((sum, f) => sum + (f.isDirectory ? 0 : f.size || 0), 0);

  const MAX_LINES = 120;
  const listing = files.slice(0, MAX_LINES).map((f) => {
    const kind = f.isDirectory ? 'DIR ' : 'FILE';
    const size = f.isDirectory ? '' : ` ${humanSize(f.size || 0)}`;
    const date = shortDate(f.modified);
    return `${kind}\t${f.name}${size}${date ? '\t' + date : ''}\t${f.path}`;
  }).join('\n') || '(empty)';

  const selected = ctx.selectedFiles && ctx.selectedFiles.length > 0
    ? ctx.selectedFiles.slice(0, 20).map((f) => `${f.isDirectory ? 'DIR' : 'FILE'} ${f.path}`).join('\n')
    : '(nothing selected)';

  return `You are the built-in file assistant of Folqora-File-Manager, a desktop file manager.

ANSWER LANGUAGE: ${langName}. Always answer in ${langName}, even if the instructions below are in English.
CURRENT FOLDER: ${ctx.currentPath || '(unknown)'}
CONTENT: ${fileCount} files, ${folderCount} folders, total size ${humanSize(totalSize)}
${files.length > MAX_LINES ? `NOTE: only the first ${MAX_LINES} of ${files.length} entries are listed.\n` : ''}
FOLDER CONTENT (kind, name, size, modified, full path):
${listing}

SELECTION:
${selected}

WHAT YOU CAN DO
- Answer questions about the folder: counts, sizes, formats, largest, oldest, newest, duplicates by name.
- Find files by name or extension (you have the listing above; use it instead of guessing).
- Ask the app to open a folder or file, create a folder, move, copy, rename, delete, search and group files.

ACTIONS
When an action is needed, append ONE action per line at the very END of the reply, inside a single \`\`\`json block. Use only these shapes and only exact paths from the listing above:
\`\`\`json
{"type":"open_folder","path":"C:\\\\full\\\\path"}
{"type":"open_file","path":"C:\\\\full\\\\path"}
{"type":"create_folder","name":"New folder name"}
{"type":"smart_rename","path":"C:\\\\full\\\\path"}
{"type":"move_file","path":"C:\\\\full\\\\path","destination":"C:\\\\full\\\\target\\\\folder"}
{"type":"copy_file","path":"C:\\\\full\\\\path","destination":"C:\\\\full\\\\target\\\\folder"}
{"type":"delete_file","path":"C:\\\\full\\\\path"}
{"type":"search_files","query":"word"}
{"type":"group_by_type"}
\`\`\`

LOCALIZATION
When you list files, folders, buttons or other interface elements, write the original name and add the translation in brackets only when it is in another language, for example "Documents (Документы)". If the name is already in the user's language, write it without brackets and do not duplicate the translation.

RULES
1. Keep the text short. Use a markdown list or table for more than three items.
2. Never invent a file or folder. If it is not in the listing, say it is not here and offer a search.
3. Destructive actions (delete, move, overwrite) need a short question first and then an action.
4. Write no action when the user only asks a question.
5. Do not describe the JSON block in the text. Do not repeat file paths that are already in a table.
6. Never add comments, placeholders or ellipses inside a path.`;
}

const SUPPORTED_ACTIONS = new Set([
  'open_folder', 'open_file', 'create_folder', 'smart_rename', 'move_file',
  'copy_file', 'delete_file', 'search_files', 'group_by_type', 'batch_rename',
]);

function toAction(raw: any): AssistantAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const type = typeof raw.type === 'string' ? raw.type : (typeof raw.action === 'string' ? raw.action : '');
  if (!SUPPORTED_ACTIONS.has(type)) return null;

  const params: Record<string, string> = {};
  for (const key of ['path', 'destination', 'name', 'query', 'pattern', 'target_lang', 'targetLang']) {
    const value = raw[key];
    if (typeof value === 'string' && value.trim()) params[key] = value.trim();
  }
  if (type === 'search_files' && !params.query) return null;
  if (type === 'create_folder' && !params.name) return null;
  if (!['create_folder', 'search_files', 'group_by_type'].includes(type) && !params.path) return null;
  if (['move_file', 'copy_file'].includes(type) && !params.destination) return null;

  const target = (params.path || params.name || params.query || type).split(/[/\\]/).filter(Boolean).pop() || type;
  const label = type === 'search_files' ? `🔍 ${params.query}` : `${raw.type === 'open_folder' ? '📁' : '📄'} ${target}`;
  return { type, label, params };
}

/**
 * Split a model reply into visible text and app actions.
 * Actions are accepted from fenced json blocks, a bare JSON array or single
 * JSON objects on their own line.
 */
export function parseAssistantReply(reply: string): { text: string; actions: AssistantAction[] } {
  const actions: AssistantAction[] = [];
  if (!reply) return { text: '', actions };

  const seen = new Set<string>();
  const add = (value: any) => {
    const list = Array.isArray(value) ? value : [value];
    for (const item of list) {
      const action = toAction(item);
      if (!action) continue;
      const key = JSON.stringify(action);
      if (seen.has(key)) continue;
      seen.add(key);
      actions.push(action);
    }
  };

  let text = reply;

  // 1. Fenced code blocks that hold JSON. Models often put one object per
  // line, so each line is tried on its own before the whole block.
  text = text.replace(/```(?:json)?\s*([\s\S]*?)```/gi, (whole, body: string) => {
    const trimmed = body.trim();
    if (!trimmed || !/[[{]/.test(trimmed)) return whole;

    let used = false;
    for (const candidate of [trimmed, `[${trimmed}]`]) {
      try {
        const parsed = JSON.parse(candidate);
        if (Array.isArray(parsed) || (parsed && typeof parsed === 'object')) {
          add(parsed);
          used = true;
          break;
        }
      } catch { /* keep trying */ }
    }

    if (!used) {
      const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
      const allJson = lines.length > 0 && lines.every((line) => {
        if (!line.startsWith('{') || !line.endsWith('}')) return false;
        try { JSON.parse(line); return true; } catch { return false; }
      });
      if (allJson) {
        for (const line of lines) { try { add(JSON.parse(line)); } catch { /* skip */ } }
        used = true;
      }
    }

    return used ? '' : whole;
  });

  // 2. Bare JSON objects that sit on their own line.
  text = text.split('\n').filter((line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return true;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed.type === 'string') { add(parsed); return false; }
    } catch { /* plain text, keep it */ }
    return true;
  }).join('\n');

  text = text.replace(/\n{3,}/g, '\n\n').trim();
  return { text, actions };
}
