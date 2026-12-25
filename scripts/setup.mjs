#!/usr/bin/env node
/**
 * setup.mjs — hc-tookits 配置初始化
 *
 * 用法：
 *   npm run setup -- [选项]
 *   node scripts/setup.mjs [选项]
 *
 * 三步（预检不阻断、步骤独立执行，最后汇总）：
 *   1. 环境预检（只读）：平台、全局 hc 模板目录、hc / npx 可用性
 *   2. 关联全局 hc 模板目录 → 仓库 templates/（默认整目录链接）
 *   3. 安装 hc-helper Skill（npx skills add，默认全局 -g）
 *
 * 选项：
 *   --dry-run        只预览计划，不做任何写入
 *   --yes            跳过逐项确认（非交互环境必须加此参数才写入）
 *   --copy           模板步骤改用复制导出（默认整目录链接）
 *   --project        Skill 安装到当前项目（默认 -g 全局）
 *   --target <dir>   覆盖探测到的全局模板目录（测试用）
 *   -h, --help       本帮助
 *
 * 交互约定：
 *   - 交互终端（stdin 是 TTY）：逐项询问 y/N 后再写入
 *   - 非 TTY（CI / 管道）：默认只预览；加 --yes 才写入
 *   - 任一步骤失败不影响后续步骤，退出码非 0 并在汇总里报告原因
 *
 * 复用 sync-templete.mjs（整目录链接 + 仓库 .backup/ 备份）与 export-assets.mjs（复制导出）。
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { templateDir } from '../skills/hc-helper/scripts/detect-environment.mjs';
import { syncTemplates } from './sync-templete.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL_SPEC = 'ccwq/hc-tookits/skills/hc-helper';

const HELP_TEXT = `用法：npm run setup -- [选项]（等价：node scripts/setup.mjs [选项]）

hc-tookits 配置初始化（预检不阻断，步骤独立执行并汇总）：
  1. 环境预检（只读）：平台、全局 hc 模板目录、hc / npx 可用性
  2. 关联全局 hc 模板目录 → 仓库 templates/（默认整目录链接）
  3. 安装 hc-helper Skill（npx skills add，默认全局 -g）

选项：
      --dry-run        只预览计划，不做任何写入
      --yes            跳过逐项确认（非交互环境必须加此参数才写入）
      --copy           模板步骤改用复制导出（默认整目录链接）
      --project        Skill 安装到当前项目（默认 -g 全局）
      --target <dir>   覆盖探测到的全局模板目录（测试用）
  -h, --help           本帮助

交互：
  - 交互终端：逐项询问 y/N 后再写入
  - 非 TTY（CI / 管道）：默认只预览；加 --yes 才写入
  - 任一步骤失败不影响后续步骤，最后汇总
`;

// ---------------------------------------------------------------- 外部命令

// Windows 上 npx 是 .cmd，spawnSync 需经 shell；Linux/macOS 直接执行。
function winQuote(arg) {
  return /[\s"]/.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg;
}

function defaultRun(command, args, { platform = process.platform, timeout = 180_000 } = {}) {
  const options = { encoding: 'utf8', windowsHide: true, timeout, maxBuffer: 4 * 1024 * 1024 };
  const result = platform === 'win32'
    ? spawnSync([command, ...args].map(winQuote).join(' '), { ...options, shell: true })
    : spawnSync(command, args, options);
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    error: result.error?.code ?? null,
  };
}

const tail = (text, max = 300) => text.trim().replace(/\s+/g, ' ').slice(-max);

// ---------------------------------------------------------------- 交互确认

export async function askYesNo(question, { input = process.stdin, output = process.stdout } = {}) {
  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question(question);
    return /^(y|yes)$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

// ---------------------------------------------------------------- 状态描述

function describeTarget(source, target) {
  const stat = fs.lstatSync(target, { throwIfNoEntry: false });
  if (!stat) {
    const parent = fs.statSync(path.dirname(target), { throwIfNoEntry: false });
    return { state: 'missing', parentExists: Boolean(parent?.isDirectory()) };
  }
  if (stat.isSymbolicLink()) {
    let pointsToSource = false;
    try {
      pointsToSource = fs.existsSync(target) && path.relative(source, fs.realpathSync.native(target)) === '';
    } catch { /* 悬空链接 */ }
    return { state: pointsToSource ? 'already-linked' : 'other-link' };
  }
  if (!stat.isDirectory()) return { state: 'not-directory' };
  let count = 0;
  try { count = fs.readdirSync(target).length; } catch { /* 读失败按 0 计 */ }
  return { state: 'exists', count };
}

function describeTemplateState(source, target, { copy = false } = {}) {
  const info = describeTarget(source, target);
  switch (info.state) {
    case 'already-linked': return '已是指向仓库 templates/ 的链接，无需更改';
    case 'other-link': return '指向其他位置或悬空的链接，setup 不替换';
    case 'not-directory': return '目标路径不是目录，setup 不替换';
    case 'exists': return copy
      ? `已存在（${info.count} 项），复制导出会逐文件确认并备份`
      : `已存在（${info.count} 项），切换前备份到仓库 .backup/tpl-<时间戳>/`;
    default: return copy
      ? '不存在，将创建目标目录并复制导出'
      : `不存在${info.parentExists ? '' : '（父目录也会创建）'}，将建整目录链接`;
  }
}

// ---------------------------------------------------------------- 预检

function preflight({ env = process.env, platform = process.platform, home = os.homedir(), root, target, run }) {
  const source = path.join(root, 'templates');
  const lines = [];
  lines.push(`平台：${platform}`);
  lines.push(`仓库模板目录：${source}`);
  lines.push(`全局 hc 模板目录：${target ?? '无法确定（检查 APPDATA / XDG_CONFIG_HOME 与主目录）'}`);
  if (target) lines.push(`  当前状态：${describeTemplateState(source, target)}`);

  const hc = run('hc', ['--version'], { platform, timeout: 15_000 });
  lines.push(hc.status === 0 && hc.stdout.trim()
    ? `hc：${hc.stdout.trim().split('\n')[0]}`
    : `hc：不可用（${hc.error ?? `exit ${hc.status}`}），模板关联与 Skill 安装不受影响`);

  const inHc = Boolean(env.HC_TERMINAL_ID?.trim());
  lines.push(`HC 会话：${inHc ? `在会话内（${env.HC_TERMINAL_ID.trim()}）` : '不在 HC 会话内（无需会话，不阻断）'}`);

  const npx = run('npx', ['--version'], { platform, timeout: 30_000 });
  lines.push(npx.status === 0 && npx.stdout.trim()
    ? `npx：${npx.stdout.trim().split('\n')[0]}`
    : `npx：不可用（${npx.error ?? `exit ${npx.status}`}），Skill 安装步骤会失败`);
  return lines;
}

// ---------------------------------------------------------------- 主流程

export async function setup(options = {}) {
  const {
    root = REPO_ROOT,
    target: targetOverride = null,
    env = process.env,
    platform = process.platform,
    home = os.homedir(),
    copy = false,
    project = false,
    dryRun = false,
    yes = false,
    interactive = Boolean(process.stdin.isTTY),
    confirm = askYesNo,
    run = defaultRun,
    log = (line) => process.stdout.write(`${line}\n`),
  } = options;

  const rootReal = fs.realpathSync.native(path.resolve(root));
  const source = path.join(rootReal, 'templates');
  const target = targetOverride ? path.resolve(targetOverride) : templateDir(env, platform, home);
  const willWrite = !dryRun && (yes || interactive);
  const previewReason = dryRun ? 'dry-run' : '非交互环境且未加 --yes';
  const steps = [];

  log('==== 1/3 环境预检（只读）====');
  let preflightLines;
  try {
    preflightLines = preflight({ env, platform, home, root: rootReal, target, run });
  } catch (error) {
    preflightLines = [`预检异常（不阻断后续步骤）：${error.message}`];
  }
  for (const line of preflightLines) log(line);
  steps.push({ name: 'preflight', status: 'ok', detail: '预检完成（只读）' });

  // ---- 2/3 模板目录 ----
  log('');
  log('==== 2/3 关联全局 hc 模板目录 ====');
  const templateStep = await runTemplateStep();
  steps.push(templateStep);

  // ---- 3/3 Skill ----
  log('');
  log('==== 3/3 安装 hc-helper Skill ====');
  const skillStep = await runSkillStep();
  steps.push(skillStep);

  // ---- 汇总 ----
  log('');
  log('==== 汇总 ====');
  for (const step of steps) log(`[${step.name}] ${step.status} — ${step.detail}`);
  const ok = steps.every((step) => step.status !== 'failed');
  if (!ok) log('有步骤失败，见上方原因；其余步骤结果不受影响。');
  return { ok, source, target, steps };

  async function runTemplateStep() {
    if (!target) return { name: 'template', status: 'failed', detail: '无法确定全局 hc 模板目录（检查 APPDATA / XDG_CONFIG_HOME 与主目录）' };
    const state = describeTarget(source, target);
    const modeText = copy ? '复制导出' : '整目录链接';
    log(`方式：${modeText}`);
    log(`目标：${target}`);
    log(`来源：${source}`);
    log(`状态：${describeTemplateState(source, target, { copy })}`);

    if (state.state === 'other-link' || state.state === 'not-directory') {
      return { name: 'template', status: 'failed', detail: `拒绝替换：${target} 是其他链接或非目录` };
    }
    if (state.state === 'already-linked' && !copy) {
      return { name: 'template', status: 'skipped', detail: '全局模板目录已指向仓库 templates/' };
    }
    if (state.state === 'already-linked' && copy) {
      return { name: 'template', status: 'skipped', detail: '全局模板目录已链接到仓库 templates/，无需复制导出（避免写回真源）' };
    }

    if (!willWrite) {
      if (copy) {
        log(`计划：node scripts/export-assets.mjs templates --write --yes --target "${target}"`);
        return { name: 'template', status: 'preview', detail: `预览（${previewReason}），未写入；将复制导出到 ${target}` };
      }
      if (state.state === 'missing') log('计划：创建父目录并建立目录链接（Windows junction / 其他平台符号链接）');
      else log('计划：备份现有目录到仓库 .backup/ 后建立目录链接');
      try {
        const plan = syncTemplates({ root: rootReal, target, write: false });
        log(`计划详情：backup=${plan.backup ?? '无'}；backupOnly=[${plan.backupOnly.join(', ')}]；different=[${plan.different.join(', ')}]`);
      } catch (error) {
        log(`计划：${error.message}`);
      }
      return { name: 'template', status: 'preview', detail: `预览（${previewReason}），未写入；将建立目录链接 → ${target}` };
    }

    if (!yes) {
      const ok = await confirm(`将${modeText}：${target} ← ${source}\n确认执行？(y/N) `);
      if (!ok) return { name: 'template', status: 'skipped', detail: '用户未确认，跳过模板目录关联' };
    }

    try {
      if (copy) {
        log('执行：node scripts/export-assets.mjs templates --write --yes');
        const result = run(process.execPath, [
          path.join(rootReal, 'scripts', 'export-assets.mjs'), 'templates', '--write', '--yes', '--target', target,
        ], { platform });
        if (result.error || result.status !== 0) {
          return { name: 'template', status: 'failed', detail: `复制导出失败（${result.error ?? `exit ${result.status}`}）：${tail(result.stderr || result.stdout)}` };
        }
        return { name: 'template', status: 'ok', detail: `已复制导出到 ${target}` };
      }
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const report = syncTemplates({ root: rootReal, target, write: true });
      log(`结果：${report.status}${report.backup ? `；备份 ${report.backup}` : ''}${report.warning ? `；警告：${report.warning}` : ''}`);
      if (report.status === 'already-linked') return { name: 'template', status: 'skipped', detail: '全局模板目录已指向仓库 templates/' };
      return { name: 'template', status: 'ok', detail: `已建立目录链接 ${target} → ${source}${report.backup ? `（原目录备份：${report.backup}）` : ''}` };
    } catch (error) {
      return { name: 'template', status: 'failed', detail: `模板目录关联失败：${error.message}` };
    }
  }

  async function runSkillStep() {
    // 全局：从 GitHub 仓库安装；项目级：用仓库内真源本地安装（npx skills 管理仓库的统一方式）
    const spec = project ? './skills/hc-helper' : SKILL_SPEC;
    const args = ['skills', 'add', spec, project ? '-p' : '-g', '-y'];
    const commandText = `npx ${args.join(' ')}`;
    log(`命令：${commandText}`);

    if (!willWrite) {
      return { name: 'skill', status: 'preview', detail: `预览（${previewReason}），未执行：${commandText}` };
    }
    if (!yes) {
      const ok = await confirm(`将安装 Skill（${project ? '项目级（本地 skills/hc-helper）' : '全局 -g'}）：${commandText}\n确认执行？(y/N) `);
      if (!ok) return { name: 'skill', status: 'skipped', detail: '用户未确认，跳过 Skill 安装' };
    }

    log('执行中（需要网络）……');
    const result = run('npx', args, { platform, timeout: 180_000 });
    if (result.stdout.trim()) log(result.stdout.trim());
    if (result.stderr.trim()) log(result.stderr.trim());
    if (result.error || result.status !== 0) {
      return { name: 'skill', status: 'failed', detail: `Skill 安装失败（${result.error ?? `exit ${result.status}`}）：${tail(result.stderr || result.stdout)}` };
    }
    return { name: 'skill', status: 'ok', detail: `已安装 hc-helper（${project ? '项目级' : '全局 -g'}）` };
  }
}

// ---------------------------------------------------------------- CLI

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const { values } = parseArgs({
      options: {
        'dry-run': { type: 'boolean' },
        yes: { type: 'boolean' },
        copy: { type: 'boolean' },
        project: { type: 'boolean' },
        target: { type: 'string' },
        help: { type: 'boolean', short: 'h' },
      },
      strict: true,
    });
    if (values.help) {
      process.stdout.write(HELP_TEXT);
    } else {
      const result = await setup({
        dryRun: Boolean(values['dry-run']),
        yes: Boolean(values.yes),
        copy: Boolean(values.copy),
        project: Boolean(values.project),
        target: values.target ?? null,
      });
      process.exitCode = result.ok ? 0 : 1;
    }
  } catch (error) {
    process.stderr.write(`错误：${error.message}\n--help 查看用法。\n`);
    process.exitCode = 2;
  }
}
