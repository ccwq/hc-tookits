import { readFile, readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { args, required, runCli } from './cli.mjs';

const HELP = `用法：node discover-models.mjs [--worker <name>] [--agents-dir <dir>] [--claude-md <file>] [--json]

只读发现本地 Claude Code Agent 配置，默认输出 JSON。没有运行时模型探测。
默认来源：~/.claude/agents/*.md、~/.claude/CLAUDE.md。
退出码：0 成功或降级；1 两个来源均不可读；2 参数错误。`;

const agentName = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const fields = new Set(['name', 'model', 'description']);
const linesOf = (text) => text.replace(/^﻿/, '').split(/\r?\n/);

// 只读取所需的 YAML 字符串字段，不解释标签、别名或其它 YAML 类型。
function scalar(raw) {
  if (!raw || raw.startsWith('#') || /^(?:~|null)$/i.test(raw.split(/\s+#/)[0])) return null;
  if (raw.startsWith('"')) {
    const quoted = raw.match(/^("(?:[^"\\]|\\.)*")(?:\s+#.*)?$/)?.[1];
    return quoted ? JSON.parse(quoted) : null;
  }
  if (raw.startsWith("'")) return raw.match(/^'((?:[^']|'')*)'(?:\s+#.*)?$/)?.[1].replaceAll("''", "'") ?? null;
  if (/^[&*!|>{[%@`]/.test(raw)) return null;
  const value = raw.split(/\s+#/)[0].trimEnd();
  return /^(?:true|false|[+-]?\d+(?:\.\d+)?)$/i.test(value) ? null : value;
}

function agentFrontmatter(text) {
  const lines = linesOf(text);
  const end = lines.findIndex((line, i) => i > 0 && line.trimEnd() === '---');
  if (lines[0]?.trimEnd() !== '---' || end < 0) return null;
  const result = {};
  const seen = new Set();
  for (let i = 1; i < end; i += 1) {
    const key = lines[i].match(/^([\w-]+):(?:[ \t]+|$)(.*)$/);
    if (!key || !fields.has(key[1])) continue;
    const [, field, raw] = key;
    if (seen.has(field)) return null;
    seen.add(field);
    if (field === 'description' && /^[|>][-+]?(?:\s+#.*)?$/.test(raw.trim())) {
      const block = [];
      while (i + 1 < end && /^(?:\s*$|[ \t])/.test(lines[i + 1])) block.push(lines[++i].trim());
      result.description = block.join(raw.startsWith('>') ? ' ' : '\n').trim() || null;
    } else {
      try { result[field] = scalar(raw.trim()); } catch { result[field] = null; }
    }
  }
  if (!agentName.test(result.name ?? '')) return null;
  return result;
}

function workerDefinitions(text) {
  const definitions = new Map();
  let section = 0;
  let fence = null;
  for (const line of linesOf(text)) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = null;
      continue;
    }
    if (marker) {
      fence = marker[1];
      continue;
    }
    const heading = line.match(/^ {0,3}(#{1,6})[ \t]+(.+?)\s*#*\s*$/);
    if (heading) {
      if (heading[2].replace(/\s/g, '') === 'Worker定义') section = heading[1].length;
      else if (heading[1].length <= section) section = 0;
      continue;
    }
    if (!section) continue;
    const match = line.match(/^\s*(\/\/\s*)?-\s+`([^`]+)`\s*→\s*(.*)$/);
    if (!match || !agentName.test(match[2])) continue;
    const [, paused, name, description] = match;
    const definition = { paused: Boolean(paused), capabilities: description.trim() || null };
    definitions.set(name, definitions.has(name) ? null : definition);
  }
  return definitions;
}

async function readText(file) {
  if (!(await stat(file)).isFile()) throw new Error('not a regular file');
  return readFile(file, 'utf8');
}

export async function discoverModels({
  agentsDir = join(homedir(), '.claude', 'agents'),
  claudeMd = join(homedir(), '.claude', 'CLAUDE.md'),
  worker,
} = {}) {
  const agentsPath = resolve(agentsDir);
  const policyPath = resolve(claudeMd);
  const [agents, policy] = await Promise.all([
    readdir(agentsPath, { withFileTypes: true }).catch(() => null),
    readText(policyPath).catch(() => null),
  ]);
  const warnings = [];
  if (!agents) warnings.push({ code: 'agents-unreadable' });
  if (policy === null) warnings.push({ code: 'claude-md-unreadable' });
  const definitions = workerDefinitions(policy ?? '');
  if (policy !== null && !definitions.size) warnings.push({ code: 'worker-definitions-missing' });

  const models = new Map();
  for (const entry of (agents ?? []).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    if (!/\.md$/i.test(entry.name) || (!entry.isFile() && !entry.isSymbolicLink())) continue;
    const file = join(agentsPath, entry.name);
    const text = await readText(file).catch(() => null);
    const agent = text === null ? null : agentFrontmatter(text);
    if (!agent) {
      warnings.push({ code: text === null ? 'agent-unreadable' : 'agent-frontmatter-invalid', file: entry.name });
      continue;
    }
    const { name, description = null } = agent;
    if (worker !== undefined && name !== worker) continue;
    const definition = definitions.get(name);
    if (definition === null) warnings.push({ code: 'worker-definition-ambiguous', worker: name });
    // assignable 仅表示配置给出了可显式传递的参数，不表示启用或运行时可用。
    const model = agent.model?.trim() && !/[\u0000-\u001F\u007F]/.test(agent.model) && agent.model.trim().toLowerCase() !== 'inherit' ? agent.model : null;
    const previous = models.get(name);
    if (previous) {
      if (previous.source.agents.length === 1) warnings.push({ code: 'agent-name-ambiguous', worker: name });
      previous.source.agents.push(file);
      continue;
    }
    models.set(name, {
      name,
      model,
      description,
      capabilities: definition?.capabilities ?? description,
      paused: definition?.paused ?? null,
      assignable: model !== null,
      source: { agents: [file], workerDefinition: definition ? policyPath : null },
    });
  }
  if (worker !== undefined && !models.has(worker) && agents) warnings.push({ code: 'worker-not-found', worker });
  const unavailable = !agents && policy === null;
  return {
    status: unavailable ? 'failed' : warnings.length ? 'degraded' : 'ok',
    exitCode: unavailable ? 1 : 0,
    workers: [...models.values()].sort((a, b) => a.name.localeCompare(b.name, 'en')).map((item) =>
      item.source.agents.length === 1 ? item : { ...item, model: null, description: null, capabilities: null, paused: null, assignable: false }),
    warnings,
  };
}

await runCli(import.meta.url, async () => {
  const values = args({
    worker: { type: 'string' },
    'agents-dir': { type: 'string' },
    'claude-md': { type: 'string' },
    json: { type: 'boolean' },
  });
  if (values.help) return HELP;
  return discoverModels({
    worker: values.worker === undefined ? undefined : required(values.worker, '--worker'),
    agentsDir: values['agents-dir'] === undefined ? undefined : required(values['agents-dir'], '--agents-dir'),
    claudeMd: values['claude-md'] === undefined ? undefined : required(values['claude-md'], '--claude-md'),
  });
});
