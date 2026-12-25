#!/usr/bin/env node
/**
 * validate-all.mjs — 仓库级资产校验（只读）
 *
 * 用法：
 *   node scripts/validate-all.mjs          人类可读中文报告（PASS/FAIL/WARN）
 *   node scripts/validate-all.mjs --json   机器可读 JSON
 *   node scripts/validate-all.mjs --help   帮助
 *
 * 检查组：
 *   1. skills/          SKILL.md 存在、frontmatter name/description、name 与目录名一致；
 *                       显式清单内 Skill 的 argument-hint 槽位骨架（复用 validate-skill.mjs）
 *   2. skills-install   npx skills 安装布局：.agents/skills/<name> 副本与 skills/<name> 内容一致；
 *                       .claude/skills/<name> 为指向 .agents/skills/<name> 的符号链接
 *   3. skills-global    如存在用户级 ~/.agents/skills/<name> 副本，须与 skills/<name> 内容一致；
 *                       ~/.claude/skills/<name> 为指向该副本的符号链接
 *   4. templates/       头部逐行 key: value（非 YAML）、字段白名单、command 必需且为
 *                       可移植短命令（非路径、无平台后缀）、正文非空；
 *                       与 HC 实际模板目录同名文件比对内容（不一致 WARN）
 *   5. app/             递归所有 .json 全部 JSON.parse 成功
 *   6. wiki/            index.md 存在；所有 .md 被 index 引用（孤儿页 FAIL）；
 *                       所有相对 .md 链接可解析（断链 FAIL）
 *   7. skills-lock.json 存在可解析；version===2；每条目字段齐备；source 路径存在
 *                       且对应 skill 在 skills/ 下有实体目录
 *   8. AGENTS.md        存在、非空、引用 wiki/index.md
 *
 * 退出码：有 FAIL ⇒ 1；否则 0。
 * 只读：不修改任何文件、不运行 npx skills、不改配置。
 * 对当前仓库状态宽容处理缺失（照实报 FAIL，不放宽标准）。
 * 纯 Node 22+，零 npm 依赖，UTF-8。
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SKILL_ARGUMENT_HINT_MANIFEST, validateArgumentHint } from './validate-skill.mjs';
import { nonPortableCommand } from '../skills/hc-helper/scripts/config-schema.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const HOME = os.homedir();
const IS_WIN = process.platform === 'win32';
// npx skills 在本仓的安装布局：.agents/skills/<name> 副本 + .claude/skills/<name> 符号链接
const INSTALL_ROOT = '.agents';
const LINK_ROOT = '.claude';

// 模板 frontmatter 允许字段（与 skills/hc-helper/scripts/config-schema.mjs 一致）
const TEMPLATE_ALLOWED_FIELDS = new Set(['description', 'command', 'ready', 'submit', 'stop', 'paste_gap_ms']);

// ---------------------------------------------------------------- CLI 解析

const HELP_TEXT = `用法：node scripts/validate-all.mjs [选项]

仓库级资产校验（只读，不改任何文件）。

检查组：
  skills           SKILL.md 与 frontmatter（name/description、name 与目录名一致）、
                   显式清单内 Skill 的 argument-hint
  skills-install   ${INSTALL_ROOT}/skills/<name> 副本与 skills/<name> 内容一致；
                   ${LINK_ROOT}/skills/<name> 为指向 ${INSTALL_ROOT}/skills/<name> 的符号链接
  skills-global    如存在用户级 ~/.agents/skills/<name> 副本，须与 skills/<name> 内容一致；
                   ~/.claude/skills/<name> 为指向该副本的符号链接
  templates        头部逐行 key: value 格式、字段白名单、command 必需且为
                   可移植短命令（非路径、无平台后缀）、正文非空、
                   与 HC 实际模板目录比对内容（不一致 WARN）
  app              递归解析所有 .json
  wiki             index.md 存在、无孤儿页、无断链
  skills-lock      存在可解析、version=2、条目字段与 source 路径有效
  AGENTS.md        存在、非空、引用 wiki/index.md

选项：
      --json    机器可读 JSON 输出
  -h, --help    本帮助

退出码：有 FAIL ⇒ 1，否则 0。
`;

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

// ---------------------------------------------------------------- 检查框架

const groups = [];
function newGroup(name) {
  const group = { name, checks: [] };
  groups.push(group);
  return group;
}
function addCheck(group, name, status, message) {
  group.checks.push({ name, status, message });
}
const pass = (group, name, message) => addCheck(group, name, 'pass', message);
const fail = (group, name, message) => addCheck(group, name, 'fail', message);
const warn = (group, name, message) => addCheck(group, name, 'warn', message);

/** 安全读取文件内容（失败返回 null）。 */
function readFileSafe(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- 1. skills/

/** 解析 SKILL.md frontmatter（宽松：--- 之间逐行 key: value）。返回 {ok, fm, error}。 */
function parseFrontmatter(text) {
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return { ok: false, fm: null, error: '首行不是 ---' };
  const endIdx = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
  if (endIdx === -1) return { ok: false, fm: null, error: 'frontmatter 未闭合（缺第二个 ---）' };
  const fm = {};
  let error = null;
  let inMetadata = false; // metadata: 后的缩进行收进 fm.metadata（agentskills 规范的 string→string 映射）
  for (const line of lines.slice(1, endIdx)) {
    if (!line.trim()) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) {
      error = `frontmatter 行无冒号：${JSON.stringify(line.trim().slice(0, 60))}`;
      continue;
    }
    const indent = line.length - line.trimStart().length;
    const key = line.slice(0, colonIdx).trim();
    const value = line.slice(colonIdx + 1).trim();
    if (indent > 0 && inMetadata) {
      if (!fm.metadata || typeof fm.metadata !== 'object') fm.metadata = {};
      // YAML 字符串值可能带外层引号；metadata 按 string→string 映射剥掉成对引号
      fm.metadata[key] = value.replace(/^"([^"]*)"$/, '$1').replace(/^'([^']*)'$/, '$1');
      continue;
    }
    fm[key] = value;
    inMetadata = key === 'metadata' && value === '';
  }
  return { ok: !error, fm, error };
}

/**
 * 枚举 skills/ 下目录并分类：真 skill 名单 + 被排除的非 skill 目录。
 * checkSkills() 与 checkSkillsInstall() 共用这一份判定，避免两处规则漂移。
 * 排除规则：隐藏目录（. 前缀）、node_modules、*-workspace（评测工作区，非 skill 定义）。
 * 返回 { skills: string[]（排序）, nonSkills: {name, reason}[] }；skills/ 不可读返回 null。
 */
function classifySkillDirs() {
  const skillsDir = path.join(REPO_ROOT, 'skills');
  let entries;
  try {
    entries = fs.readdirSync(skillsDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  } catch {
    return null;
  }
  const nonSkillReason = (name) => {
    if (name.endsWith('-workspace')) return '非 skill 目录（-workspace 后缀）';
    if (name === 'node_modules') return '非 skill 目录（node_modules）';
    if (name.startsWith('.')) return '非 skill 目录（隐藏目录）';
    return null; // 真 skill
  };
  const skills = [];
  const nonSkills = [];
  for (const entry of entries) {
    const reason = nonSkillReason(entry.name);
    if (reason === null) skills.push(entry.name);
    else nonSkills.push({ name: entry.name, reason });
  }
  return { skills: skills.sort(), nonSkills };
}

/** skills/ 下真 skill 名单（排序）。skills/ 不可读返回 null，由调用方各自报错。 */
function listSkillNames() {
  const classified = classifySkillDirs();
  return classified === null ? null : classified.skills;
}

function checkSkills() {
  const group = newGroup('skills');
  const skillsDir = path.join(REPO_ROOT, 'skills');
  const classified = classifySkillDirs();
  if (classified === null) {
    fail(group, 'skills 目录', `skills/ 目录不存在或不可读：${skillsDir}`);
    return group;
  }

  // 被排除的非 skill 目录（*-workspace 工作区等）：信息级报告，不参与校验、不报 FAIL
  for (const { name, reason } of classified.nonSkills) {
    pass(group, `skills/${name}`, `${reason}，已排除`);
  }

  if (classified.skills.length === 0) {
    fail(group, 'skills 目录', 'skills/ 下没有任何 skill 目录');
    return group;
  }

  for (const name of classified.skills) {
    const skillFile = path.join(skillsDir, name, 'SKILL.md');
    if (!fs.existsSync(skillFile)) {
      fail(group, `skills/${name}`, '缺少 SKILL.md');
      continue;
    }
    const text = readFileSafe(skillFile);
    if (text === null) {
      fail(group, `skills/${name}`, `SKILL.md 不可读：${skillFile}`);
      continue;
    }
    const { ok, fm, error } = parseFrontmatter(text);
    if (!ok) {
      fail(group, `skills/${name}`, `SKILL.md frontmatter 解析失败：${error}`);
      continue;
    }
    const problems = [];
    if (!fm.name || !fm.name.trim()) problems.push('frontmatter 缺 name');
    if (!fm.description || !fm.description.trim()) problems.push('frontmatter 缺 description');
    if (!fm.metadata?.version || !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(String(fm.metadata.version).trim())) problems.push('frontmatter 缺合法 metadata.version（语义化版本，如 "1.1.0"）');
    if (fm.name && fm.name.trim() !== name) problems.push(`name "${fm.name}" 与目录名 "${name}" 不一致`);
    if (problems.length > 0) {
      fail(group, `skills/${name}`, problems.join('；'));
    } else {
      pass(group, `skills/${name}`, `SKILL.md 齐备（name=${name}，description ${fm.description.length} 字）`);
    }
    if (SKILL_ARGUMENT_HINT_MANIFEST.includes(name)) {
      const hintResult = validateArgumentHint(name, REPO_ROOT);
      if (hintResult.ok) pass(group, `skills/${name} argument-hint`, hintResult.hint);
      else fail(group, `skills/${name} argument-hint`, hintResult.errors.join('；'));
    }
  }
  return group;
}

// ---------------------------------------------------------------- 2. skills-install

/** Windows 路径比较（大小写不敏感，分隔符归一）。 */
function samePath(a, b) {
  const norm = (p) => path.resolve(p).replace(/[\\/]+/g, '/').replace(/\/$/, '');
  const na = norm(a);
  const nb = norm(b);
  return IS_WIN ? na.toLowerCase() === nb.toLowerCase() : na === nb;
}

/** 递归枚举目录内容（文件记 sha256，目录记 dir），用于比较副本与真源。 */
function inventory(dir, prefix = '') {
  const entries = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const abs = path.join(dir, entry.name);
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      entries.push([`${rel}/`, 'dir'], ...inventory(abs, rel));
    } else if (entry.isFile()) {
      entries.push([rel, createHash('sha256').update(fs.readFileSync(abs)).digest('hex')]);
    } else {
      entries.push([rel, 'other']);
    }
  }
  return entries;
}

function compareEntries(sourceEntries, installedEntries) {
  const sourceMap = new Map(sourceEntries);
  const installedMap = new Map(installedEntries);
  const missing = [...sourceMap.keys()].filter((key) => !installedMap.has(key));
  const extra = [...installedMap.keys()].filter((key) => !sourceMap.has(key));
  const changed = [...sourceMap.keys()].filter((key) => installedMap.has(key) && installedMap.get(key) !== sourceMap.get(key));
  const brief = (list) => `${list.slice(0, 3).join('、')}${list.length > 3 ? '…' : ''}`;
  const parts = [];
  if (missing.length) parts.push(`缺 ${brief(missing)}`);
  if (extra.length) parts.push(`多 ${brief(extra)}`);
  if (changed.length) parts.push(`不同 ${brief(changed)}`);
  return parts.join('；');
}

function checkSkillsInstall() {
  const group = newGroup('skills-install');
  // 与 checkSkills() 共用同一份 skill 名单判定（排除 *-workspace 等非 skill 目录）
  const skillNames = listSkillNames();
  if (skillNames === null) {
    fail(group, 'skills-install 基础', 'skills/ 目录不可读，无法枚举 skill 名');
    return group;
  }
  if (skillNames.length === 0) {
    fail(group, 'skills-install 基础', 'skills/ 下无 skill 目录，安装布局无从检查');
    return group;
  }

  for (const name of skillNames) {
    const expected = path.join(REPO_ROOT, 'skills', name);
    const installed = path.join(REPO_ROOT, INSTALL_ROOT, 'skills', name);
    const linkPath = path.join(REPO_ROOT, LINK_ROOT, 'skills', name);
    const installName = `${INSTALL_ROOT}/skills/${name}`;
    const linkName = `${LINK_ROOT}/skills/${name}`;

    // 1) .agents/skills/<name>：npx skills 安装的副本目录，内容须与真源一致
    const installedStat = fs.lstatSync(installed, { throwIfNoEntry: false });
    if (!installedStat) {
      fail(group, installName, `缺失（运行 npx skills add ./skills/${name} -p -y 或 npx skills install 恢复）`);
    } else if (installedStat.isSymbolicLink() || !installedStat.isDirectory()) {
      fail(group, installName, `不是 npx skills 安装的副本目录（链接或文件）；请删除后重跑 npx skills add ./skills/${name} -p -y`);
    } else {
      try {
        const diff = compareEntries(inventory(expected), inventory(installed));
        if (!diff) pass(group, installName, `副本与 skills/${name} 内容一致`);
        else fail(group, installName, `副本与 skills/${name} 不一致（${diff}）；重跑 npx skills add ./skills/${name} -p -y 同步`);
      } catch (error) {
        fail(group, installName, `内容比对失败：${String(error?.message ?? error)}`);
      }
    }

    // 2) .claude/skills/<name>：指向 .agents/skills/<name> 的符号链接
    const linkStat = fs.lstatSync(linkPath, { throwIfNoEntry: false });
    if (!linkStat) {
      fail(group, linkName, `缺失（应为指向 ${installName} 的符号链接；运行 npx skills add ./skills/${name} -p -y 恢复）`);
      continue;
    }
    if (!linkStat.isSymbolicLink()) {
      fail(group, linkName, `不是符号链接（lstat 判定普通目录或文件）；期望指向 ${installName}`);
      continue;
    }
    let real;
    try {
      real = fs.realpathSync(linkPath);
    } catch (error) {
      fail(group, linkName, `realpath 解析失败：${String(error?.message ?? error)}`);
      continue;
    }
    const expectedReal = fs.existsSync(installed) ? fs.realpathSync(installed) : path.resolve(installed);
    if (!samePath(real, expectedReal)) {
      fail(group, linkName, `指向错误：实际指向 ${real}，期望 ${expectedReal}`);
    } else {
      pass(group, linkName, `符号链接正确 → ${real}`);
    }
  }
  return group;
}

// ---------------------------------------------------------------- 2b. skills-global

/** 用户级 npx skills 安装检查：存在才校验，未安装全局副本时跳过。 */
function checkGlobalSkillsInstall() {
  const group = newGroup('skills-global');
  const skillNames = listSkillNames();
  if (skillNames === null) {
    fail(group, 'skills-global 基础', 'skills/ 目录不可读，无法枚举 skill 名');
    return group;
  }
  if (skillNames.length === 0) {
    fail(group, 'skills-global 基础', 'skills/ 下无 skill 目录，全局安装布局无从检查');
    return group;
  }
  const globalAgents = path.join(HOME, '.agents', 'skills');
  const globalClaude = path.join(HOME, '.claude', 'skills');

  for (const name of skillNames) {
    const expected = path.join(REPO_ROOT, 'skills', name);
    const installed = path.join(globalAgents, name);
    const linkPath = path.join(globalClaude, name);
    const installedStat = fs.lstatSync(installed, { throwIfNoEntry: false });
    const linkStat = fs.lstatSync(linkPath, { throwIfNoEntry: false });
    if (!installedStat && !linkStat) {
      pass(group, `global ${name}`, '未安装全局副本，跳过');
      continue;
    }
    if (!installedStat) {
      fail(group, `global ~/.agents/skills/${name}`, `缺失（但存在 ${linkPath}；运行 npx skills add ./skills/${name} -g -y 恢复）`);
      continue;
    }
    if (installedStat.isSymbolicLink() || !installedStat.isDirectory()) {
      fail(group, `global ~/.agents/skills/${name}`, `不是 npx skills 安装的副本目录（链接或文件）；请删除后重跑 npx skills add ./skills/${name} -g -y`);
    } else {
      try {
        const diff = compareEntries(inventory(expected), inventory(installed));
        if (!diff) pass(group, `global ~/.agents/skills/${name}`, `副本与 skills/${name} 内容一致`);
        else fail(group, `global ~/.agents/skills/${name}`, `副本与 skills/${name} 不一致（${diff}）；运行 npx skills add ./skills/${name} -g -y 同步`);
      } catch (error) {
        fail(group, `global ~/.agents/skills/${name}`, `内容比对失败：${String(error?.message ?? error)}`);
      }
    }

    if (!linkStat) {
      fail(group, `global ~/.claude/skills/${name}`, `缺失（应为指向 ~/.agents/skills/${name} 的符号链接；运行 npx skills add ./skills/${name} -g -y 恢复）`);
      continue;
    }
    if (!linkStat.isSymbolicLink()) {
      fail(group, `global ~/.claude/skills/${name}`, `不是符号链接（期望指向 ~/.agents/skills/${name}）`);
      continue;
    }
    let real;
    try {
      real = fs.realpathSync(linkPath);
    } catch (error) {
      fail(group, `global ~/.claude/skills/${name}`, `realpath 解析失败：${String(error?.message ?? error)}`);
      continue;
    }
    const expectedReal = fs.realpathSync(installed);
    if (!samePath(real, expectedReal)) {
      fail(group, `global ~/.claude/skills/${name}`, `指向错误：实际指向 ${real}，期望 ${expectedReal}`);
    } else {
      pass(group, `global ~/.claude/skills/${name}`, `符号链接正确 → ${real}`);
    }
  }
  return group;
}

// ---------------------------------------------------------------- 3. templates/

/**
 * 解析模板头部：逐行 key: value（第一个冒号切分），非 YAML。
 * 返回 {ok, fields, body, errors}。
 */
function parseTemplateHead(text) {
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') {
    return { ok: false, fields: null, body: null, errors: ['首行不是 ---（头部应逐行 key: value，不是 YAML）'] };
  }
  const endIdx = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
  if (endIdx === -1) {
    return { ok: false, fields: null, body: null, errors: ['头部未闭合（缺第二个 ---）'] };
  }
  const fields = {};
  const errors = [];
  for (let i = 1; i < endIdx; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) {
      errors.push(`第 ${i + 1} 行无冒号：${JSON.stringify(line.slice(0, 60))}`);
      continue;
    }
    const key = line.slice(0, colonIdx).trim();
    const value = line.slice(colonIdx + 1).trim();
    if (!TEMPLATE_ALLOWED_FIELDS.has(key)) {
      errors.push(`第 ${i + 1} 行未知字段 "${key}"（允许字段：${[...TEMPLATE_ALLOWED_FIELDS].join(' ')}）`);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(fields, key)) {
      errors.push(`第 ${i + 1} 行重复字段 "${key}"`);
      continue;
    }
    // 值校验
    if (key === 'ready' && value !== 'quiet') {
      errors.push(`第 ${i + 1} 行 ready 只接受 quiet，实际 "${value}"`);
    }
    if (key === 'paste_gap_ms') {
      const num = Number(value);
      if (!Number.isSafeInteger(num) || num < 0) {
        errors.push(`第 ${i + 1} 行 paste_gap_ms 应为非负安全整数，实际 "${value}"`);
      }
    }
    fields[key] = value;
  }
  if (!('command' in fields)) {
    errors.push('缺必需字段 command');
  }
  const body = lines.slice(endIdx + 1).join('\n');
  if (!body.trim()) {
    errors.push('正文 body 为空');
  }
  return { ok: errors.length === 0, fields, body, errors };
}

/** 探测 HC 实际模板目录（三候选，存在且非空者生效；用于内容比对）。 */
function hcTemplateCandidates() {
  const candidates = [];
  const env = process.env;
  if (env.XDG_CONFIG_HOME?.trim() && path.isAbsolute(env.XDG_CONFIG_HOME.trim())) {
    candidates.push(path.join(env.XDG_CONFIG_HOME.trim(), 'herdr-core', 'templates'));
  }
  if (env.APPDATA?.trim() && path.isAbsolute(env.APPDATA.trim())) {
    candidates.push(path.join(env.APPDATA.trim(), 'herdr-core', 'templates'));
  }
  candidates.push(path.join(HOME, '.config', 'herdr-core', 'templates'));
  return candidates;
}

function checkTemplates() {
  const group = newGroup('templates');
  const templatesDir = path.join(REPO_ROOT, 'templates');
  let names = [];
  try {
    names = fs.readdirSync(templatesDir).filter((n) => n.toLowerCase().endsWith('.md') && n !== 'README.md');
  } catch {
    fail(group, 'templates 目录', `templates/ 目录不存在或不可读：${templatesDir}`);
    return group;
  }
  if (names.length === 0) {
    fail(group, 'templates 目录', 'templates/ 下没有任何模板 .md（README.md 不计）');
    return group;
  }

  // HC 实际模板目录（供内容比对）
  const hcDirs = hcTemplateCandidates();
  const activeHcDir = hcDirs.find((dir) => {
    try {
      return fs.statSync(dir).isDirectory() && fs.readdirSync(dir).some((n) => n.toLowerCase().endsWith('.md'));
    } catch {
      return false;
    }
  }) ?? null;

  for (const name of names) {
    const file = path.join(templatesDir, name);
    const text = readFileSafe(file);
    if (text === null) {
      fail(group, `templates/${name}`, `文件不可读：${file}`);
      continue;
    }
    const { ok, fields, body, errors } = parseTemplateHead(text);
    if (!ok) {
      fail(group, `templates/${name}`, errors.join('；'));
      continue;
    }
    if (nonPortableCommand(fields.command)) {
      fail(group, `templates/${name}`, 'command 应以可移植短命令（如 claude、codex、pi）开头，不能使用路径或 .exe/.cmd/.bat/.ps1/.com 后缀');
      continue;
    }
    pass(group, `templates/${name}`, `格式合法（字段：${Object.keys(fields).join(' ')}；正文 ${body.trim().length} 字）`);

    // 与 HC 实际模板目录比对内容
    if (activeHcDir) {
      const hcFile = path.join(activeHcDir, name);
      if (fs.existsSync(hcFile)) {
        const hcText = readFileSafe(hcFile);
        if (hcText !== null && hcText !== text) {
          warn(group, `templates/${name}`, `与 HC 实际模板目录同名文件内容不一致：仓库 ${file} vs HC ${hcFile}（比对按原文，含换行差异）`);
        }
      } else {
        warn(group, `templates/${name}`, `HC 实际模板目录（${activeHcDir}）中没有同名文件，仓库模板未导出`);
      }
    } else {
      warn(group, 'HC 模板目录探测', '未找到生效的 HC 模板目录（三候选均不存在或为空），跳过内容比对');
    }
  }
  return group;
}

// ---------------------------------------------------------------- 4. app/

function checkApp() {
  const group = newGroup('app');
  const appDir = path.join(REPO_ROOT, 'app');
  if (!fs.existsSync(appDir)) {
    fail(group, 'app 目录', `app/ 目录不存在：${appDir}`);
    return group;
  }

  const jsonFiles = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      warn(group, 'app 遍历', `目录不可读：${dir}`);
      return;
    }
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(abs);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith('.json')) jsonFiles.push(abs);
    }
  };
  walk(appDir);

  if (jsonFiles.length === 0) {
    // 空目录不算缺陷（README.md 记载建库时为空是已知状态），但作为检查组给出信息级提示
    warn(group, 'app JSON', 'app/ 下没有 .json 文件（建库时为空是已记录状态，见 app/README.md）');
    return group;
  }

  for (const file of jsonFiles) {
    const text = readFileSafe(file);
    if (text === null) {
      fail(group, `app ${path.relative(REPO_ROOT, file)}`, `文件不可读`);
      continue;
    }
    try {
      JSON.parse(text);
      pass(group, `app ${path.relative(REPO_ROOT, file)}`, 'JSON 解析成功');
    } catch (error) {
      fail(group, `app ${path.relative(REPO_ROOT, file)}`, `JSON 解析失败：${String(error?.message ?? error)}`);
    }
  }
  return group;
}

// ---------------------------------------------------------------- 5. wiki/

/** 收集 wiki/ 下所有 .md（含 _sources/ 子目录）。 */
function collectWikiMds() {
  const wikiDir = path.join(REPO_ROOT, 'wiki');
  const files = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(abs);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) files.push(abs);
    }
  };
  walk(wikiDir);
  return { wikiDir, files };
}

/** 提取 markdown 相对 .md 链接（形如 ](xxx.md)，排除 http/锚点/绝对路径）。 */
function extractMdLinks(text, file) {
  const links = [];
  const pattern = /\]\(([^)\s]+)\)/g;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    const target = match[1];
    if (/^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|\/\/|#)/.test(target)) continue; // http:, mailto:, //, #anchor
    if (!/\.md$/i.test(target.split('#')[0])) continue; // 只查 .md
    let cleanTarget = target.split('#')[0];
    try {
      cleanTarget = decodeURI(cleanTarget);
    } catch { /* 畸形百分号编码：按原文处理 */ }
    links.push({ target: cleanTarget, file, raw: target });
  }
  return links;
}

function checkWiki() {
  const group = newGroup('wiki');
  const { wikiDir, files } = collectWikiMds();

  if (!fs.existsSync(wikiDir)) {
    fail(group, 'wiki 目录', `wiki/ 目录不存在：${wikiDir}`);
    return group;
  }

  // 5a. index.md 存在
  const indexFile = path.join(wikiDir, 'index.md');
  const indexText = readFileSafe(indexFile);
  if (indexText === null) {
    fail(group, 'wiki/index.md', `index.md 不存在或不可读（期望位置：${indexFile}）`);
    // 孤儿页检查失去基准，跳过；断链检查不依赖 index，继续执行
  } else {
    pass(group, 'wiki/index.md', `存在（${indexText.length} 字）`);

    // 5b. 孤儿页：wiki/ 下所有 .md（含 _sources/）必须被 index.md 以链接形式引用
    for (const file of files) {
      const rel = path.relative(REPO_ROOT, file).replace(/\\/g, '/');
      const fileName = path.basename(file);
      const referenced = indexText.includes(fileName);
      if (referenced) {
        pass(group, `wiki ${rel}`, '被 index.md 引用');
      } else {
        fail(group, `wiki ${rel}`, `孤儿页：index.md 全文中未出现文件名 ${fileName}`);
      }
    }
  }

  // 5c. 断链：所有 wiki .md 中的相对 .md 链接必须能解析到磁盘文件（不依赖 index）
  for (const file of files) {
    const text = readFileSafe(file);
    if (text === null) continue;
    const rel = path.relative(REPO_ROOT, file).replace(/\\/g, '/');
    const links = extractMdLinks(text, file);
    for (const link of links) {
      const resolved = path.resolve(path.dirname(file), link.target);
      if (fs.existsSync(resolved)) {
        pass(group, `wiki ${rel} 链接 ${link.raw}`, '目标存在');
      } else {
        fail(group, `wiki ${rel} 链接 ${link.raw}`, `断链：${resolved} 不存在`);
      }
    }
  }
  return group;
}

// ---------------------------------------------------------------- 6. skills-lock.json

function checkSkillsLock() {
  const group = newGroup('skills-lock');
  const lockFile = path.join(REPO_ROOT, 'skills-lock.json');
  const text = readFileSafe(lockFile);
  if (text === null) {
    fail(group, 'skills-lock.json', `文件不存在或不可读：${lockFile}`);
    return group;
  }
  let lock;
  try {
    lock = JSON.parse(text);
  } catch (error) {
    fail(group, 'skills-lock.json', `JSON 解析失败：${String(error?.message ?? error)}`);
    return group;
  }
  pass(group, 'skills-lock.json', '存在且 JSON 可解析');

  if (!Number.isInteger(lock.version) || lock.version !== 2) {
    fail(group, 'skills-lock.json version', `version 应为整数 2，实际 ${JSON.stringify(lock.version)}`);
  } else {
    pass(group, 'skills-lock.json version', 'version = 2');
  }

  if (!lock.skills || typeof lock.skills !== 'object' || Array.isArray(lock.skills)) {
    fail(group, 'skills-lock.json skills', '顶层缺 skills 对象（name → {computedHash, source, sourceType}）');
    return group;
  }

  for (const [name, entry] of Object.entries(lock.skills)) {
    const checkBase = `lock ${name}`;
    if (!entry || typeof entry !== 'object') {
      fail(group, checkBase, '条目不是对象');
      continue;
    }
    const missing = ['computedHash', 'source', 'sourceType'].filter((key) => !entry[key]);
    if (missing.length > 0) {
      fail(group, checkBase, `缺字段：${missing.join('、')}`);
      continue;
    }
    // source 路径解析（相对仓库根）
    const sourceAbs = path.resolve(REPO_ROOT, entry.source);
    if (!fs.existsSync(sourceAbs)) {
      fail(group, checkBase, `source 路径不存在：${entry.source}（解析为 ${sourceAbs}）`);
      continue;
    }
    // 对应 skill 必须在 skills/ 下有实体目录
    const skillDir = path.join(REPO_ROOT, 'skills', name);
    if (!fs.existsSync(skillDir)) {
      fail(group, checkBase, `source 存在（${sourceAbs}），但 skills/${name} 下没有实体目录`);
      continue;
    }
    pass(group, checkBase, `字段齐备；source=${entry.source} 存在；skills/${name} 有实体目录`);
  }
  return group;
}

// ---------------------------------------------------------------- 7. AGENTS.md

function checkAgentsMd() {
  const group = newGroup('AGENTS.md');
  const file = path.join(REPO_ROOT, 'AGENTS.md');
  const text = readFileSafe(file);
  if (text === null) {
    fail(group, 'AGENTS.md', `文件不存在或不可读：${file}`);
    return group;
  }
  if (!text.trim()) {
    fail(group, 'AGENTS.md', '文件为空');
    return group;
  }
  pass(group, 'AGENTS.md', `存在且非空（${text.length} 字）`);

  const hasWikiRef = text.includes('wiki/index.md');
  if (hasWikiRef) {
    pass(group, 'AGENTS.md wiki 引用', '包含对 wiki/index.md 的引用');
  } else {
    fail(group, 'AGENTS.md wiki 引用', '未包含对 wiki/index.md 的引用（期望出现字面 wiki/index.md）');
  }
  return group;
}

// ---------------------------------------------------------------- 汇总输出

function summarize() {
  let passCount = 0;
  let failCount = 0;
  let warnCount = 0;
  for (const group of groups) {
    for (const check of group.checks) {
      if (check.status === 'pass') passCount += 1;
      else if (check.status === 'fail') failCount += 1;
      else if (check.status === 'warn') warnCount += 1;
    }
  }
  return { pass: passCount, fail: failCount, warn: warnCount, total: passCount + failCount + warnCount };
}

function renderHuman() {
  const lines = [];
  const push = (text = '') => lines.push(text);
  push(`# hc-tookits 仓库资产校验报告`);
  push(`仓库：${REPO_ROOT}`);
  push(`时间：${new Date().toISOString()}`);
  push('');
  for (const group of groups) {
    push(`## 检查组：${group.name}`);
    for (const check of group.checks) {
      const tag = check.status === 'pass' ? '[PASS]' : check.status === 'fail' ? '[FAIL]' : '[WARN]';
      push(`${tag} ${check.name} — ${check.message}`);
    }
    push('');
  }
  const summary = summarize();
  push(`## 总计`);
  push(`PASS ${summary.pass} / FAIL ${summary.fail} / WARN ${summary.warn}（共 ${summary.total} 项）`);
  return lines.join('\n') + '\n';
}

function renderJson() {
  const summary = summarize();
  return JSON.stringify({
    ok: summary.fail === 0,
    groups: groups.map((g) => ({ name: g.name, checks: g.checks })),
    summary,
  }, null, 2) + '\n';
}

// ---------------------------------------------------------------- 主流程

const cli = parseCli(process.argv.slice(2));
if (cli.help) {
  process.stdout.write(HELP_TEXT);
  process.exit(0);
}

try {
  checkSkills();
  checkSkillsInstall();
  checkGlobalSkillsInstall();
  checkTemplates();
  checkApp();
  checkWiki();
  checkSkillsLock();
  checkAgentsMd();

  if (cli.json) {
    process.stdout.write(renderJson());
  } else {
    process.stdout.write(renderHuman());
  }
  const summary = summarize();
  process.exit(summary.fail > 0 ? 1 : 0);
} catch (error) {
  // 校验过程不得因单个检查项异常而整体崩溃：转错误退出
  process.stderr.write(`错误：校验过程出现意外异常：${String(error?.message ?? error)}\n`);
  process.exit(1);
}
