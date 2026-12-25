#!/usr/bin/env node
/**
 * validate-skill.mjs — 按显式清单校验 Skill 的 argument-hint 字段（只读）
 *
 * 用法：
 *   node scripts/validate-skill.mjs
 *   node scripts/validate-skill.mjs --json
 *   node scripts/validate-skill.mjs --help
 *
 * 退出码：有 FAIL ⇒ 1；否则 0。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

// 显式清单：新增需要客户端参数提示的 Skill 时在此登记。
export const SKILL_ARGUMENT_HINT_MANIFEST = ['hc-helper'];

// 允许的槽位形态：<name>、[name]、--flag、[--flag]、[-a|--all]、[--flag <value>]。
const SLOT_PATTERNS = [
  /^<[a-z][a-z0-9-]*>$/,
  /^\[[a-z][a-z0-9-]*\]$/,
  /^(?:--[a-z][a-z0-9-]*|\[--[a-z][a-z0-9-]*\])$/,
  /^\[-[a-zA-Z][a-zA-Z0-9-]*\|--[a-z][a-z0-9-]*\]$/,
  /^\[--[a-z][a-z0-9-]* <[a-z][a-z0-9-]*>\]$/,
];

/**
 * 按空格切分槽位，但不切开方括号内部（如 `[--flag <value>]` 是一个槽位）。
 * 返回去掉空白的槽位数组；括号不配对时保留原文片段，交给槽位正则报错。
 */
function splitSlots(hint) {
  const tokens = [];
  let current = '';
  let depth = 0;
  for (const ch of hint.trim()) {
    if (ch === '[') depth += 1;
    if (ch === ']' && depth > 0) depth -= 1;
    if (/\s/.test(ch) && depth === 0) {
      if (current) tokens.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

function frontmatter(text) {
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return { lines: null, error: '首行不是 ---' };
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
  if (end === -1) return { lines: null, error: 'frontmatter 未闭合' };
  return { lines: lines.slice(1, end), error: null };
}

/** 校验单个 Skill 的 argument-hint；返回 { ok, hint, errors }。 */
export function validateArgumentHint(skillName, repoRoot = REPO_ROOT) {
  const skillFile = path.join(repoRoot, 'skills', skillName, 'SKILL.md');
  const errors = [];
  let text;
  try {
    text = fs.readFileSync(skillFile, 'utf8');
  } catch {
    return { ok: false, hint: null, errors: [`无法读取 ${skillFile}`] };
  }
  const parsed = frontmatter(text);
  if (parsed.error) return { ok: false, hint: null, errors: [parsed.error] };

  const entries = parsed.lines.filter((line) => /^argument-hint\s*:/.test(line));
  if (entries.length === 0) return { ok: false, hint: null, errors: ['缺少 argument-hint 字段'] };
  if (entries.length > 1) return { ok: false, hint: null, errors: ['argument-hint 重复出现'] };
  const raw = entries[0].slice(entries[0].indexOf(':') + 1).trim();
  if (!/^"[^"]*"$/.test(raw) || raw.length <= 2) {
    return { ok: false, hint: null, errors: ['argument-hint 须为一行非空双引号字符串'] };
  }
  const hint = raw.slice(1, -1);
  const tokens = splitSlots(hint);
  if (tokens.length === 0) return { ok: false, hint, errors: ['argument-hint 槽位为空'] };

  for (const token of tokens) {
    if (!SLOT_PATTERNS.some((pattern) => pattern.test(token))) {
      errors.push(`非法槽位 ${JSON.stringify(token)}（只允许 <name>、[name]、--flag、[--flag]、[-a|--all]、[--flag <value>]）`);
    }
  }
  return { ok: errors.length === 0, hint, errors };
}

export function validateManifest(repoRoot = REPO_ROOT, manifest = SKILL_ARGUMENT_HINT_MANIFEST) {
  const results = [];
  for (const skillName of manifest) {
    results.push({ skillName, ...validateArgumentHint(skillName, repoRoot) });
  }
  return results;
}

function parseCli(argv) {
  const flags = { json: false, help: false };
  for (const arg of argv) {
    if (arg === '--json') flags.json = true;
    else if (arg === '--help' || arg === '-h') flags.help = true;
    else {
      process.stderr.write(`错误：未知参数 ${JSON.stringify(arg)}，--help 查看用法。\n`);
      process.exit(2);
    }
  }
  return flags;
}

const HELP_TEXT = `用法：node scripts/validate-skill.mjs [选项]

按显式清单校验 Skill 的 argument-hint 字段（只读）。
清单：${SKILL_ARGUMENT_HINT_MANIFEST.join('、')}

选项：
      --json    机器可读 JSON 输出
  -h, --help    本帮助

退出码：有 FAIL ⇒ 1，否则 0。
`;

function main() {
  const cli = parseCli(process.argv.slice(2));
  if (cli.help) {
    process.stdout.write(HELP_TEXT);
    process.exit(0);
  }
  const results = validateManifest();
  const ok = results.every((result) => result.ok);
  if (cli.json) {
    process.stdout.write(JSON.stringify({ ok, results }, null, 2) + '\n');
  } else {
    for (const result of results) {
      const tag = result.ok ? '[PASS]' : '[FAIL]';
      const detail = result.ok ? `argument-hint: ${result.hint}` : result.errors.join('；');
      process.stdout.write(`${tag} skills/${result.skillName} — ${detail}\n`);
    }
    process.stdout.write(`总计：${results.filter((r) => r.ok).length} 通过 / ${results.filter((r) => !r.ok).length} 失败\n`);
  }
  process.exit(ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
