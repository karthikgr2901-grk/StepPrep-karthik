export const DEFAULT_AI_APPS = [
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com', promptUrl: 'https://chatgpt.com/?q=', builtIn: true },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com', builtIn: true },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai/new', promptUrl: 'https://claude.ai/new?q=', builtIn: true },
  { id: 'grok', name: 'Grok', url: 'https://grok.com', builtIn: true },
  { id: 'perplexity', name: 'Perplexity', url: 'https://www.perplexity.ai', promptUrl: 'https://www.perplexity.ai/search?q=', builtIn: true },
  { id: 'copilot', name: 'Microsoft Copilot', url: 'https://copilot.microsoft.com', builtIn: true },
  { id: 'deepseek', name: 'DeepSeek', url: 'https://chat.deepseek.com', builtIn: true },
];

const PROMPT_URLS = Object.fromEntries(
  DEFAULT_AI_APPS.filter((a) => a.promptUrl).map((a) => [a.id, a.promptUrl])
);

/** The user's saved list (or defaults). Re-attaches prefilled-prompt URLs for built-in apps. */
export function resolveAiApps(user) {
  const saved = Array.isArray(user?.aiApps) && user.aiApps.length ? user.aiApps : DEFAULT_AI_APPS;
  return saved.map((a) => ({ ...a, promptUrl: a.builtIn ? PROMPT_URLS[a.id] : undefined }));
}

export function stripForSave(apps) {
  return apps.map(({ id, name, url, builtIn }) => ({ id, name, url, ...(builtIn ? { builtIn: true } : {}) }));
}

export function buildAiUrl(app, question) {
  if (app.promptUrl && question.trim()) return `${app.promptUrl}${encodeURIComponent(question.trim())}`;
  return app.url;
}

export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
