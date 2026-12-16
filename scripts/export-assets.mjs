#!/usr/bin/env node
/**
 * export-assets.mjs — 把仓库真源资产导出到 Herdr 实际位置
 *
 * 用法：
 *   node scripts/export-assets.mjs <templates|app|all> [选项]
 *
 * 选项：
 *   --write          真正写入（默认 dry-run，只打印计划动作）
 *   --json           输出机器可读 JSON
 *   --target <dir>   覆盖探测到的目标目录（用于测试）
 *   --only <文件名>  只处理指定文件（可重复；匹配相对路径或 basename）
 *   --yes            跳过全部覆盖询问，直接覆盖
 *   --no-overwrite   一律不覆盖（conflict 全部 conflict-skipped）
 *   -h, --help       帮助
 *
 * 事实基准（wiki/_sources/hc-cli-facts-2026-12-16.md §4、§7）：
 *   - HC 模板目录：手册写 ~/.config/herdr-core/templates/，Windows 实测
 *     %APPDATA%\herdr-core\templates\。两候选都探，选存在且非空者。
 *   - herdr-app 家目录：~/.config/herdr-app/（全 JSON）。
 *
 * 本脚本只做文件复制，绝不执行任何 hc 命令、不改源文件、不删目标多余文件
 * （这是同步，不是镜像删除）。
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

const MODES = new Set(['templates', 'app', 'all']);

// ---------------------------------------------------------------- CLI 解析

function parseCli(argv) {
  // Node 24 注意：parseArgs 的 allowPositionalItems 已失效，strict:true 会直接拒绝位置参数。
  // 这里用 strict:false + tokens:true 收集 positional，再自行做严格校验。
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      options: {
        write: { type: 'boolean' },
        json: { type: 'boolean' },
        yes: { type: 'boolean' },
        'no-overwrite': { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
        target: { type: 'string' },
        only: { type: 'string', multiple: true },
      },
      strict: false,
      tokens: true,
    });
  } catch (error) {
    die(String(error.message || error), 2);
  }
  const values = parsed.values;
  const positionals = parsed.tokens.filter((t) => t.kind === 'positional').map((t) => t.value);
  // 自行严格化：出现任何未知选项（被 strict:false 吞进 values 的）都拒绝
  const known = new Set(['write', 'json', 'yes', 'no-overwrite', 'help', 'target', 'only']);
  const unknown = Object.keys(values).filter((k) => !known.has(k));
  if (unknown.length > 0) {
    die(`未知选项：${unknown.map((k) => `--${k}`).join(' ')}。--help 查看用法。`, 2);
  }
  if (values.help) {
    process.stdout.write(HELP_TEXT);
    process.exit(0);
  }
  const mode = positionals[0];
  if (!mode || !MODES.has(mode)) {
    die(`需要模式参数：templates | app | all（收到 ${mode ? JSON.stringify(mode) : '无'}）。--help 查看用法。`, 2);
  }
  if (values.yes && values['no-overwrite']) {
    die('--yes 与 --no-overwrite 互斥。', 2);
  }
  if (positionals.length > 1) {
    die(`多余的位置参数：${positionals.slice(1).join(' ')}。一次只接受一个模式。`, 2);
  }
  return { mode, ...values };
}

const HELP_TEXT = `用法：node scripts/export-assets.mjs <templates|app|all> [选项]

把仓库真源资产导出到 Herdr 的实际位置：
  templates   templates/*.md（排除 README.md）→ HC 实际模板目录
  app         app/**/*.json（递归，排除 README.md）→ ~/.config/herdr-app/
  all         两者都导

选项：
  --write          真正写入（默认 dry-run，只打印计划，不写任何文件）
  --json           机器可读 JSON 输出（仍可 JSON.parse 复核）
  --target <dir>   覆盖探测到的目标目录（测试用）
  --only <文件名>  只处理指定文件，可重复（匹配相对路径或 basename）
  --yes            跳过全部覆盖询问，直接覆盖
  --no-overwrite   一律不覆盖
  -h, --help       本帮助

安全：
  - 默认 dry-run；写入仅发生在 --write 模式
  - 目标目录必须解析后位于预期家目录内（防路径穿越）
  - 源相对路径含 .. 直接拒绝
  - 覆盖前备份为 <原文件名>.bak-<ISO时间戳>
  - 不执行任何 hc 命令，不改源文件，不删目标多余文件（同步非镜像删除）
  - 仅用 Node 内置模块，UTF-8
`;

function die(message, code = 2) {
  if (cliState.json) {
    process.stdout.write(JSON.stringify({ error: message }) + '\n');
  } else {
    process.stderr.write(`错误：${message}\n`);
  }
  process.exit(code);
}

// ---------------------------------------------------------------- 目标目录探测

/** 模板目录候选列表（按优先顺序）。手册路径与 Windows 实测路径都探。 */
function templateCandidates(env, home) {
  const candidates = [];
  if (env.XDG_CONFIG_HOME?.trim() && path.isAbsolute(env.XDG_CONFIG_HOME.trim())) {
    candidates.push({ label: 'XDG_CONFIG_HOME', dir: path.join(env.XDG_CONFIG_HOME.trim(), 'herdr-core', 'templates') });
  }
  if (env.APPDATA?.trim() && path.isAbsolute(env.APPDATA.trim())) {
    candidates.push({ label: '%APPDATA% (Windows 实测位置)', dir: path.join(env.APPDATA.trim(), 'herdr-core', 'templates') });
  }
  candidates.push({ label: '%USERPROFILE%/.config (手册声明位置)', dir: path.join(home, '.config', 'herdr-core', 'templates') });
  return candidates;
}

/** 目录存在且非空（至少一个直接条目）。 */
function dirExistsAndNonEmpty(dir) {
  try {
    return fs.statSync(dir).isDirectory() && fs.readdirSync(dir).length > 0;
  } catch {
    return false;
  }
}

/** 选目标：存在且非空优先；都不行则回退 %APPDATA% 候选。返回 {dir,label,exists,nonEmpty,probe} */
function detectTemplateTarget(env, home) {
  const candidates = templateCandidates(env, home);
  const probe = candidates.map((c) => ({ label: c.label, dir: c.dir, exists: fs.existsSync(c.dir), nonEmpty: dirExistsAndNonEmpty(c.dir) }));
  const chosen = probe.find((c) => c.nonEmpty);
  if (chosen) return { dir: chosen.dir, label: chosen.label, willCreate: false, probe };
  // 都不存在/都空：回退 APPDATA 候选（Windows 实测位置），标注将创建
  const fallback = probe.find((c) => c.label.startsWith('%APPDATA%')) ?? probe[probe.length - 1];
  return { dir: fallback.dir, label: fallback.label, willCreate: !fallback.exists, probe };
}

/** app 目标：~/.config/herdr-app（固定，同样报告探测）。 */
function detectAppTarget(home) {
  const dir = path.join(home, '.config', 'herdr-app');
  return { dir, label: '%USERPROFILE%/.config/herdr-app', willCreate: !fs.existsSync(dir), probe: null };
}

// ---------------------------------------------------------------- 源收集

/** 收集 templates 模式源：templates/ 下 .md 且非 README.md。 */
function collectTemplateSources(only) {
  const srcDir = path.join(REPO_ROOT, 'templates');
  let names;
  try {
    names = fs.readdirSync(srcDir);
  } catch {
    return { items: [], error: `源目录不存在或不可读：${srcDir}` };
  }
  const items = names
    .filter((n) => n.toLowerCase().endsWith('.md') && n !== 'README.md')
    .filter((n) => matchOnly(n, n, only)) // templates 源无子目录，rel === name
    .map((n) => ({ relative: n, absolute: path.join(srcDir, n) }));
  items.sort((a, b) => a.relative.localeCompare(b.relative));
  return { items, error: null };
}

/** 收集 app 模式源：app/ 下递归所有 .json（README.md 天然不在内）。 */
function collectAppSources(only) {
  const srcDir = path.join(REPO_ROOT, 'app');
  if (!fs.existsSync(srcDir)) return { items: [], error: `源目录不存在：${srcDir}` };
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(abs);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith('.json')) {
        const rel = path.relative(srcDir, abs);
        if (matchOnly(rel, entry.name, only)) out.push({ relative: rel, absolute: abs });
      }
    }
  };
  walk(srcDir);
  out.sort((a, b) => a.relative.localeCompare(b.relative));
  return { items: out, error: null };
}

function matchOnly(rel, base, only) {
  if (!only || only.length === 0) return true;
  return only.some((o) => o === rel || o === base);
}

// ---------------------------------------------------------------- 安全检查

/** 源相对路径不得含 ..。 */
function assertSafeRelative(rel) {
  const parts = rel.split(/[\\/]/).filter((p) => p !== '.');
  if (parts.includes('..') || rel.includes('..')) {
    throw new Error(`源相对路径含 ..，拒绝：${rel}`);
  }
}

/**
 * 写前校验：目标文件解析后必须位于预期家目录内（防路径穿越）。
 * Windows 短路径（如 ADMINI~1）与长路径字符串不同但指向同一目录，比较前须归一化；
 * 目标尚不存在时，逐级向上找已存在的祖先做 realpath，再拼回尾部。
 * @param {string} targetFile 目标文件绝对路径
 * @param {string} anchorDir  预期根（模板目录或 app 家目录，已绝对化）
 * @param {string} home       用户家目录
 */
function normalizePath(p) {
  const abs = path.resolve(p);
  try {
    return fs.realpathSync.native(abs);
  } catch {
    const parts = abs.split(path.sep);
    for (let i = parts.length; i > 1; i--) {
      const ancestor = parts.slice(0, i).join(path.sep) || path.sep;
      if (fs.existsSync(ancestor)) {
        const real = fs.realpathSync.native(ancestor);
        const rest = parts.slice(i).join(path.sep);
        return rest ? path.join(real, rest) : real;
      }
    }
    return abs; // 连根都不存在，退回原样（后续 insideHome 校验会拒绝）
  }
}

function assertTargetInsideExpectedRoot(targetFile, anchorDir, home) {
  const resolvedTarget = normalizePath(targetFile);
  const resolvedRoot = normalizePath(anchorDir);
  const resolvedHome = normalizePath(home);
  const relToRoot = path.relative(resolvedRoot, resolvedTarget);
  const relToHome = path.relative(resolvedHome, resolvedTarget);
  const insideRoot = relToRoot !== '' && !relToRoot.startsWith('..') && !path.isAbsolute(relToRoot);
  const insideHome = !relToHome.startsWith('..') && !path.isAbsolute(relToHome);
  if (!insideRoot || !insideHome) {
    throw new Error(`目标 ${targetFile} 解析后不在预期家目录 ${resolvedHome} / 根 ${resolvedRoot} 内，拒绝写入（疑似路径穿越）`);
  }
}

// ---------------------------------------------------------------- 文件操作

function sha256(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function isoTimestamp() {
  // 本地时区 ISO 形式，文件名安全（冒号替换为下划线）
  return new Date().toISOString().replace(/:/g, '_');
}

function backupPathFor(targetFile) {
  return `${targetFile}.bak-${isoTimestamp()}`;
}

/**
 * 覆盖决策（异步：可能要等用户逐文件确认）。
 * 返回 'overwrite' | 'skip'。
 * - --no-overwrite → skip
 * - --yes → overwrite
 * - 目标不存在 → overwrite（直接复制）
 * - 内容相同 → identical（上层处理，不进这里）
 * - stdin 是 TTY → 逐文件 y/n 询问（await 用户输入）
 * - 否则（非 TTY 且无 --yes）→ skip（conflict-skipped）
 */
async function decideOverwrite(sourceFile, targetFile, backupFile) {
  if (cliState.noOverwrite) return 'skip';
  if (cliState.yes) return 'overwrite';
  const targetExists = fs.existsSync(targetFile);
  if (!targetExists) return 'overwrite';
  if (!process.stdin.isTTY) return 'skip';
  const confirmed = await askOverwrite(sourceFile, targetFile, backupFile);
  return confirmed ? 'overwrite' : 'skip';
}

function askOverwrite(sourceFile, targetFile, backupFile) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = new Promise((resolve_) => {
    rl.question(
      `目标已存在且内容不同：\n` +
      `  源：${sourceFile}\n` +
      `  目标：${targetFile}\n` +
      `  覆盖前将备份为：${backupFile}\n` +
      `是否覆盖？(y/n) `,
      (line) => resolve_(line.trim().toLowerCase())
    );
  });
  return answer.then((a) => {
    rl.close();
    return a === 'y' || a === 'yes';
  });
}

/**
 * 处理单个文件。返回报告条目。
 * dry-run：只计算将要做什么，不写。
 * write：按决策执行（含备份）。
 */
async function processFile(item, targetDir, mode) {
  const targetFile = path.join(targetDir, ...item.relative.split(/[\\/]/));
  const sourceFile = item.absolute;
  assertSafeRelative(item.relative);

  const entry = {
    source: relRepo(sourceFile), // 统一输出仓库相对路径（templates/… 或 app/…）
    target: targetFile,
    status: null,
    backup: null,
  };

  const sourceExists = fs.existsSync(sourceFile);
  if (!sourceExists) {
    entry.status = 'source-missing';
    return entry;
  }

  const targetExists = fs.existsSync(targetFile);
  const sameContent = targetExists && sha256(sourceFile) === sha256(targetFile);

  if (sameContent) {
    entry.status = 'identical';
    return entry;
  }

  const backupFile = targetExists ? backupPathFor(targetFile) : null;
  const decision = await decideOverwrite(sourceFile, targetFile, backupFile);

  if (decision === 'skip') {
    entry.status = targetExists ? 'conflict-skipped' : 'skipped-no-overwrite';
    return entry;
  }

  if (cliState.dryRun) {
    // dry-run：只报告计划
    entry.status = targetExists ? 'will-overwrite' : 'will-copy';
    if (targetExists) entry.backup = backupFile;
    return entry;
  }

  // ---- write 模式真正执行 ----
  // 写前安全校验（dry-run 不写文件，无需校验目标写入路径，但计划里已给出目标）
  assertTargetInsideExpectedRoot(targetFile, targetDir, os.homedir());

  fs.mkdirSync(path.dirname(targetFile), { recursive: true });

  if (targetExists) {
    fs.copyFileSync(targetFile, backupFile); // 备份旧文件
    entry.backup = backupFile;
  }

  fs.copyFileSync(sourceFile, targetFile);
  entry.status = targetExists ? 'conflict-overwritten' : 'copy';
  return entry;
}

function relRepo(abs) {
  const rel = path.relative(REPO_ROOT, abs);
  return rel.startsWith('..') ? abs : rel.split(path.sep).join('/');
}

// ---------------------------------------------------------------- 主流程

const cliState = { dryRun: true, write: false, json: false, yes: false, noOverwrite: false, only: null, lastMode: null };

async function main() {
  const cli = parseCli(process.argv.slice(2));
  cliState.dryRun = !cli.write;
  cliState.write = Boolean(cli.write);
  cliState.json = Boolean(cli.json);
  cliState.yes = Boolean(cli.yes);
  cliState.noOverwrite = Boolean(cli.noOverwrite);
  cliState.only = cli.only ?? [];
  cliState.lastMode = cli.mode;

  const home = os.homedir();
  const results = [];
  const sections = [];

  if (cli.mode === 'templates' || cli.mode === 'all') {
    const detected = detectTemplateTarget(process.env, home);
    const targetDir = cli.target ? path.resolve(cli.target) : detected.dir;
    if (cli.target) cliState.targetOverride = true;
    const { items, error } = collectTemplateSources(cliState.only);
    const section = {
      kind: 'templates', target: targetDir,
      detected: cli.target ? null : detected,
      error,
      items: [],
    };
    for (const item of items) {
      const entry = await processFile(item, targetDir, 'templates');
      section.items.push(entry);
      results.push(entry);
    }
    sections.push(section);
    await finishSection(section);
  }

  if (cli.mode === 'app' || cli.mode === 'all') {
    const detected = detectAppTarget(home);
    const targetDir = cli.target ? path.resolve(cli.target) : detected.dir;
    if (cli.target) cliState.targetOverride = true;
    const { items, error } = collectAppSources(cliState.only);
    const section = {
      kind: 'app', target: targetDir,
      detected: cli.target ? null : detected,
      error,
      items: [],
    };
    for (const item of items) {
      const entry = await processFile(item, targetDir, 'app');
      section.items.push(entry);
      results.push(entry);
    }
    sections.push(section);
    await finishSection(section);
  }

  emitReport(results, sections);
}

async function finishSection(section) {
  if (cliState.json) return; // JSON 模式静默收集，最后统一输出
  printSectionHuman(section);
}

function printSectionHuman(section) {
  const lines = [];
  lines.push(`模式：${section.kind}${cliState.dryRun ? '（dry-run，未写入任何文件）' : '（write）'}`);
  if (section.error) {
    lines.push(`警告：${section.error}`);
  }
  if (section.detected) {
    lines.push(`探测：使用候选 [${section.detected.label}] ${section.detected.dir}`);
    for (const p of section.detected.probe ?? []) {
      lines.push(`  候选 ${p.label} → ${p.dir} ：${p.nonEmpty ? '存在且非空' : p.exists ? '存在但为空' : '不存在'}`);
    }
    if (section.detected.willCreate) {
      lines.push(`  ⚠ 目标目录不存在，将创建（--write 模式下）`);
    }
  } else {
    lines.push(`目标：--target 覆盖 → ${section.target}`);
  }
  lines.push(`说明：仅同步仓库源文件，不删除目标目录中源里没有的文件（非镜像删除）。`);
  for (const e of section.items) {
    lines.push(formatEntryLine(e));
  }
  process.stdout.write(lines.join('\n') + '\n');
}

function formatEntryLine(e) {
  switch (e.status) {
    case 'copy': return `[copy]  ${e.source}  ->  ${e.target}`;
    case 'identical': return `[skip]  ${e.source}  ->  ${e.target}  (identical)`;
    case 'conflict-skipped': return `[conflict-skipped]  ${e.source}  ->  ${e.target}`;
    case 'conflict-overwritten':
      return `[overwrite]  ${e.source}  ->  ${e.target}` + (e.backup ? `\n[backup]  ${e.target}  ->  ${e.backup}` : '');
    case 'will-copy': return `[copy]  ${e.source}  ->  ${e.target}  (计划，dry-run)`;
    case 'will-overwrite':
      return `[overwrite]  ${e.source}  ->  ${e.target}  (计划，dry-run，将备份)` +
        (e.backup ? `\n[backup]  ${e.target}  ->  ${e.backup}  (计划)` : '');
    case 'skipped-no-overwrite': return `[skip]  ${e.source}  ->  ${e.target}  (目标不存在，但 --no-overwrite)`;
    case 'source-missing': return `[error]  ${e.source}  源文件缺失`;
    default: return `[${e.status}]  ${e.source}  ->  ${e.target}`;
  }
}

function summarize(results) {
  const count = (s) => results.filter((r) => r.status === s).length;
  return {
    total: results.length,
    copy: count('copy') + count('will-copy'),
    identical: count('identical'),
    conflictSkipped: count('conflict-skipped'),
    conflictOverwritten: count('conflict-overwritten') + count('will-overwrite'),
    backup: results.filter((r) => r.backup).length,
  };
}

function emitReport(results, sections) {
  const summary = summarize(results);
  if (cliState.json) {
    const payload = {
      // target(s) 为导出目标目录（非单个文件路径）
      mode: cliState.dryRun ? 'dry-run' : 'write',
      items: results.map((r) => ({
        source: r.source, target: r.target, status: r.status, ...(r.backup ? { backup: r.backup } : {}),
      })),
      summary,
    };
    const targetDirs = [...new Set((sections ?? []).map((s) => s.target))];
    if (targetDirs.length === 1) payload.target = targetDirs[0];
    else if (targetDirs.length > 1) payload.targets = targetDirs;
    else if (results.length > 0) payload.target = path.dirname(results[0].target); // 无 section 信息的兜底
    process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
    return;
  }
  const lines = [];
  lines.push('---- 汇总 ----');
  for (const t of [...new Set(results.map((r) => path.dirname(r.target)))]) {
    lines.push(`导出目标目录：${t}`);
  }
  lines.push(`运行模式：${cliState.dryRun ? 'dry-run（未写入）' : 'write'}`);
  lines.push(`共 ${summary.total} 个：复制 ${summary.copy}，跳过 ${summary.identical}，冲突 ${summary.conflictSkipped}，备份 ${summary.backup}`);
  const conflicts = results.filter((r) => r.status === 'conflict-skipped');
  if (conflicts.length > 0) {
    lines.push(`冲突未覆盖 ${conflicts.length} 项（交互不可用或用户拒绝）：`);
    for (const c of conflicts) {
      lines.push(`  - ${c.source} -> ${c.target}`);
    }
    lines.push(`建议命令：node scripts/export-assets.mjs ${cliState.lastMode ?? '<mode>'} --write --yes   # 确认后强制覆盖（自动备份）`);
  }
  process.stdout.write(lines.join('\n') + '\n');
}

main().catch((error) => {
  process.stderr.write(`错误：${error.message}\n`);
  process.exit(1);
});
