export const fields = ['description', 'command', 'ready', 'submit', 'stop', 'paste_gap_ms'];
const configKeys = new Set(['name', 'body', ...fields]);
const control = /[\x00-\x1f\x7f\x85\u{2028}\u{2029}]/u;
const bodyControl = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;
const reserved = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export function validName(name) {
  return typeof name === 'string' && /^[a-z0-9][a-z0-9_-]{0,31}$/.test(name) && !reserved.test(name);
}

function literalSecret(text) {
  // 这是常见凭据的兜底检测，不是凭据扫描器，且不会返回匹配到的值。
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-(?:ant-|proj-)?[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{12,}|github_pat_[A-Za-z0-9_]{12,}|AKIA[A-Z0-9]{16})\b/.test(text)) return true;
  const assignments = /(?:\b[\w-]*(?:api[_-]?key|access[_-]?token|auth[_-]?token|password|secret[_-]?key)\b\s*[:=]\s*|--(?:api-key|access-token|auth-token|token|password|secret-key)(?:=|\s+)|\bAuthorization\s*:\s*Bearer\s+)([\w$<{%"'./+~=-][^\s`;,|&]*)/gi;
  for (const match of text.matchAll(assignments)) {
    const value = match[1].replace(/^["']|["']$/g, '');
    const reference = !match[1].startsWith("'") && /^(?:\$[A-Za-z_]\w*|\$\{[A-Za-z_]\w*\})$/.test(value);
    if (value && !reference && !/^<[A-Z0-9_-]+>$/.test(value)) return true;
  }
  return false;
}

export function checkConfig(config) {
  const errors = [];
  if (!config || typeof config !== 'object' || Array.isArray(config)) return ['配置应是 JSON 对象。'];
  if (Object.keys(config).some((key) => !configKeys.has(key))) errors.push('配置包含未知字段。');
  if (!validName(config.name)) errors.push('name 应为 1–32 位小写字母、数字、下划线或连字符，以字母或数字开头，且不能是系统保留名。');
  for (const key of fields) {
    const value = config[key];
    if (key !== 'command' && !Object.hasOwn(config, key)) continue;
    if (key === 'paste_gap_ms') {
      if (!Number.isSafeInteger(value) || value < 0) errors.push('paste_gap_ms 应为非负安全整数。');
    } else if (typeof value !== 'string' || !value.trim() || control.test(value)) {
      errors.push(`${key} 应为非空单行文本。`);
    } else if (key === 'ready' && value.trim() !== 'quiet') {
      errors.push('ready 仅接受 quiet；需等待 OSC 状态时省略该字段。');
    } else if (key === 'command' && /^(?:[|>&;#!]|[\[\]{]|["']\s*["']\s*$)/.test(value.trim())) {
      errors.push('command 应是有实际启动入口的 shell 命令。');
    }
  }
  if (typeof config.body !== 'string' || !config.body.trim() || bodyControl.test(config.body)) {
    errors.push('body 应为非空角色正文，不含二进制控制字符。');
  }
  if (Object.values(config).some((value) => typeof value === 'string' && literalSecret(value))) {
    errors.push('配置疑似含明文凭据，改用环境变量引用并重试。');
  }
  return errors;
}

export function renderTemplate(config) {
  const header = fields.filter((key) => Object.hasOwn(config, key))
    .map((key) => `${key}: ${String(config[key]).trim()}`);
  return ['---', ...header, '---', config.body.replace(/\r\n?/g, '\n').trimEnd(), ''].join('\n');
}
