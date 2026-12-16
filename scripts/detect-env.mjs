#!/usr/bin/env node
/**
 * detect-env.mjs — hc 环境检测探针（一条命令输出全部检测结论）
 *
 * 用法：
 *   node scripts/detect-env.mjs            人类可读中文报告
 *   node scripts/detect-env.mjs --json     机器可读 JSON
 *   node scripts/detect-env.mjs --quiet    只输出最关键结论行
 *   node scripts/detect-env.mjs --help     帮助
 *
 * 事实基准（wiki/_sources/hc-cli-facts-2026-12-16.md）：
 *   - §2 环境变量：HC_TERMINAL_ID（空 ⇒ 无 HC 会话）、HC_SCOPE、HC_TERMINAL_SOCKET
 *   - §1 hc 安装位置：%LOCALAPPDATA%\Programs\herdr-core\hc.exe
 *   - §3 CLI 表面：hc --version、hc server status --json、hc --help
 *   - §4 模板目录：Windows 上 %APPDATA%\herdr-core\templates 为实测位置，
 *     ~/.config/herdr-core/templates 为手册声明位置（本机不存在）
 *   - §7 herdr-app 家目录：%USERPROFILE%\.config\herdr-app（mods/frame/layouts/、顶层 JSON）
 *
 * 判定规则（全局 CLAUDE.md 硬规则）：
 *   - HC_TERMINAL_ID 为空（未设置/空串/纯空白）⇒ hasHcSession=false，
 *     verdict 不得为 ready，degrade 必须给出「禁用 herdr 诸特性」动作
 *   - hc 未安装 ⇒ unavailable
 *   - hc 已安装 + HC_TERMINAL_ID 空 ⇒ degraded（可装可查但不能派发）
 *   - hc 已安装 + session 非空 + server 在跑 ⇒ ready
 *
 * 安全：只读探测，绝不执行 hc run/kill/rm/server stop 等副作用命令；
 *       所有外部命令调用带超时并吞异常，任一子命令失败不会导致整体崩溃。
 *       纯 Node 22+，零 npm 依赖，UTF-8 输出。
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const HOME = os.homedir();
const IS_WIN = process.platform === 'win32';
const CMD_TIMEOUT_MS = 10_000; // 外部命令统一超时
const SPAWN_OPTS = { encoding: 'utf8', windowsHide: true, timeout: CMD_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 };

// ---------------------------------------------------------------- CLI 解析

const HELP_TEXT = `用法：node scripts/detect-env.mjs [选项]

hc 环境检测探针：一条命令输出全部检测结论（只读，不改任何状态）。

检测项：
  1. hc 可执行（HC_BIN → %LOCALAPPDATA%\\Programs\\herdr-core\\hc.exe → PATH）与版本
  2. HC_TERMINAL_ID（区分 unset / 空串 / 异常值）
  3. HC_SCOPE、HC_TERMINAL_SOCKET
  4. hc server 状态（hc server status --json，解析 core.name/version/live/finished/pid）
  5. 模板目录三候选（XDG_CONFIG_HOME / %APPDATA% / ~/.config）
  6. herdr-app 家目录（%USERPROFILE%\\.config\\herdr-app）统计
  7. agent CLI（claude 原生 exe 优先 / qoder / codex）
  8. hc 子命令全集（解析 hc --help）

选项：
      --json    机器可读 JSON 输出
      --quiet   只输出最关键结论行
  -h, --help    本帮助

安全：不执行 hc run / hc kill / hc rm / hc server stop 等副作用命令；
      所有外部命令带超时（10s），探测失败转为报告条目，不会整体崩溃。
`;

function parseCli(argv) {
  const flags = { json: false, quiet: false, help: false };
  for (const arg of argv) {
    if (arg === '--json') flags.json = true;
    else if (arg === '--quiet') flags.quiet = true;
    else if (arg === '--help' || arg === '-h') flags.help = true;
    else {
      process.stderr.write(`错误：未知参数 ${JSON.stringify(arg)}，--help 查看用法。\n`);
      process.exit(2);
    }
  }
  return flags;
}

// ---------------------------------------------------------------- 工具函数

/** 带超时与异常吞噬的命令执行。返回 {ok, code, stdout, stderr, errorKind}。 */
function runCmd(command, args) {
  try {
    const result = spawnSync(command, args, SPAWN_OPTS);
    if (result.error) {
      return { ok: false, code: null, stdout: '', stderr: '', errorKind: result.error.code ?? 'spawn_error' };
    }
    return {
      ok: result.status === 0,
      code: result.status,
      stdout: result.stdout ?? '',
      stderr: result.stderr ?? '',
      errorKind: result.signal === 'SIGTERM' ? 'timeout' : null,
    };
  } catch (error) {
    return { ok: false, code: null, stdout: '', stderr: '', errorKind: `exception:${String(error?.message ?? error)}` };
  }
}

/** 判断路径是否为可执行文件（存在且为文件）。 */
function isExecutableFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/** 在 PATH 中查找可执行文件。Windows 下尝试多扩展名；preferExe 时优先返回 .exe（无扩展名的 sh 脚本在 Windows 无法直接 spawn）。返回绝对路径或 null。 */
function findOnPath(name, env, { preferExe = false } = {}) {
  const pathVar = Object.entries(env).find(([key]) =>
    (IS_WIN ? key.toUpperCase() === 'PATH' : key === 'PATH'),
  )?.[1] ?? '';
  const exts = IS_WIN ? ['.exe', '.cmd', '.bat', '.ps1', ''] : [''];
  for (const ext of exts) {
    for (const dirEntry of pathVar.split(path.delimiter)) {
      const dir = dirEntry.trim().replace(/^"(.*)"$/, '$1');
      if (!dir || !path.isAbsolute(dir)) continue;
      const candidate = path.join(dir, `${name}${ext}`);
      if (isExecutableFile(candidate)) {
        // preferExe：跳过无扩展名文件（Windows 上多为 POSIX sh 脚本，无法 spawnSync）
        if (preferExe && ext === '' && IS_WIN) continue;
        return candidate;
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------- 1. hc 可执行

/** 查找 hc：HC_BIN → Windows 默认安装位置 → PATH。返回 {found, path, source, version, versionRaw, note}。 */
function detectHcBinary(env) {
  // 候选 1：HC_BIN 环境变量（最高优先级）
  const hcBin = env.HC_BIN?.trim();
  if (hcBin) {
    if (isExecutableFile(hcBin)) {
      return finishHcDetection(hcBin, 'HC_BIN 环境变量');
    }
    return {
      found: false, path: hcBin, source: 'HC_BIN 环境变量', version: null, versionRaw: null,
      note: `HC_BIN=${hcBin} 已设置但该文件不存在或不是文件`,
    };
  }
  // 候选 2：Windows 默认安装位置（事实底稿 §1 实测位置）
  if (IS_WIN && env.LOCALAPPDATA) {
    const defaultPath = path.join(env.LOCALAPPDATA, 'Programs', 'herdr-core', 'hc.exe');
    if (isExecutableFile(defaultPath)) {
      return finishHcDetection(defaultPath, '%LOCALAPPDATA%\\Programs\\herdr-core\\hc.exe');
    }
  }
  // 候选 3：PATH 中的 hc / hc.exe
  const onPath = findOnPath('hc', env);
  if (onPath) return finishHcDetection(onPath, `PATH（${onPath}）`);

  return {
    found: false, path: null, source: null, version: null, versionRaw: null,
    note: '未找到 hc 可执行（HC_BIN 未设、默认安装位置无、PATH 无 hc）',
  };
}

/** 拿到可执行路径后取版本。 */
function finishHcDetection(hcPath, source) {
  const versionResult = runCmd(hcPath, ['--version']);
  // 版本输出形如 "hc 0.1.23"
  const match = versionResult.stdout.trim().match(/^hc\s+(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)$/);
  if (versionResult.ok && match) {
    return { found: true, path: hcPath, source, version: match[1], versionRaw: versionResult.stdout.trim(), note: null };
  }
  return {
    found: true, path: hcPath, source, version: null, versionRaw: (versionResult.stdout || versionResult.stderr).trim() || null,
    note: versionResult.ok
      ? `hc --version 输出无法解析出版本号（原始输出：${(versionResult.stdout || '').trim().slice(0, 200)}）`
      : `hc --version 执行失败（${versionResult.errorKind ?? `exit ${versionResult.code}`}：${(versionResult.stderr || '').trim().slice(0, 200)}）`,
  };
}

// ---------------------------------------------------------------- 2/3. 环境变量

/**
 * HC_TERMINAL_ID 状态：区分 unset / empty / whitespace / 非空。
 * 空串与纯空白按「空」处理（与 skills/hc-template-creator 的 inHc 实现一致）。
 */
function detectTerminalId(env) {
  const key = 'HC_TERMINAL_ID';
  if (!Object.prototype.hasOwnProperty.call(env, key)) {
    return { state: 'unset', value: null, isEmpty: true };
  }
  const raw = env[key] ?? '';
  if (raw === '') return { state: 'empty', value: null, isEmpty: true };
  if (raw.trim() === '') return { state: 'whitespace', value: null, isEmpty: true };
  // 非空：校验形态 t + hex；形态异常仍报告值但标记异常
  const looksValid = /^t[0-9a-f]+$/i.test(raw.trim());
  return {
    state: looksValid ? 'set' : 'set-malformed',
    value: raw,
    isEmpty: false,
    note: looksValid ? null : `值 ${JSON.stringify(raw)} 不符合常规形态 t+十六进制地址，仍按非空处理`,
  };
}

function detectEnvVar(name, env) {
  if (!Object.prototype.hasOwnProperty.call(env, name)) return { state: 'unset', value: null };
  const raw = env[name] ?? '';
  if (raw.trim() === '') return { state: 'empty', value: raw };
  return { state: 'set', value: raw };
}

// ---------------------------------------------------------------- 4. hc server

/** 执行 hc server status --json 并解析。失败形态区分：未安装 / 非零退出 / 解析失败。 */
function detectServerStatus(hc) {
  if (!hc.found) {
    return { ok: false, reason: 'hc 未安装，无法查询 server 状态', kind: 'not-installed', data: null };
  }
  const result = runCmd(hc.path, ['server', 'status', '--json']);
  if (result.errorKind === 'timeout') {
    return { ok: false, reason: `hc server status --json 超时（>10s）`, kind: 'timeout', data: null };
  }
  if (!result.ok) {
    const errText = (result.stderr || result.stdout).trim();
    return {
      ok: false,
      reason: `hc server status --json 非零退出（exit ${result.code}）${errText ? `：${errText.slice(0, 300)}` : ''}`,
      kind: 'nonzero-exit',
      data: null,
    };
  }
  let parsed;
  try {
    parsed = JSON.parse(result.stdout);
  } catch (error) {
    return {
      ok: false,
      reason: `输出 JSON 解析失败：${String(error?.message ?? error)}（原始输出前 200 字符：${result.stdout.slice(0, 200)}）`,
      kind: 'parse-error',
      data: null,
    };
  }
  // StatusResult required：core version pid uptime_ms holders live finished
  const required = ['core', 'version', 'pid', 'live', 'finished'];
  const missing = required.filter((key) => parsed?.[key] === undefined);
  if (missing.length > 0) {
    return {
      ok: false,
      reason: `status JSON 缺 required 字段：${missing.join(', ')}`,
      kind: 'missing-fields',
      data: parsed,
    };
  }
  return {
    ok: true,
    reason: null,
    kind: 'running',
    data: {
      coreName: parsed.core?.name ?? null,
      coreId: parsed.core?.id ?? null,
      version: parsed.version ?? null,
      live: parsed.live ?? null,
      finished: parsed.finished ?? null,
      pid: parsed.pid ?? null,
      uptimeMs: parsed.uptime_ms ?? null,
    },
  };
}

// ---------------------------------------------------------------- 5. 模板目录

/** 模板目录候选（事实底稿 §4）：XDG → APPDATA → ~/.config。只读探测，不创建。 */
function detectTemplateDirs(env) {
  const candidates = [];
  if (env.XDG_CONFIG_HOME?.trim() && path.isAbsolute(env.XDG_CONFIG_HOME.trim())) {
    candidates.push({
      label: 'XDG_CONFIG_HOME', dir: path.join(env.XDG_CONFIG_HOME.trim(), 'herdr-core', 'templates'),
    });
  }
  if (env.APPDATA?.trim() && path.isAbsolute(env.APPDATA.trim())) {
    candidates.push({
      label: '%APPDATA% (Windows 实测位置)', dir: path.join(env.APPDATA.trim(), 'herdr-core', 'templates'),
    });
  }
  candidates.push({
    label: '%USERPROFILE%/.config (手册声明位置)', dir: path.join(HOME, '.config', 'herdr-core', 'templates'),
  });

  const probed = candidates.map((candidate) => {
    const exists = fs.existsSync(candidate.dir);
    let isDir = false;
    let writable = false;
    let mdFiles = [];
    let writeNote = null;
    if (exists) {
      try {
        isDir = fs.statSync(candidate.dir).isDirectory();
      } catch { /* 吞异常：报不存在 */ }
    }
    if (isDir) {
      try {
        mdFiles = fs.readdirSync(candidate.dir)
          .filter((name) => name.toLowerCase().endsWith('.md') && name !== 'README.md')
          .sort();
      } catch { /* 读目录失败：mdFiles 保持空 */ }
      // 可写判定：只读方式——目录条目可枚举即视为可写探测依据不足，
      // 真正的写探测需要落临时文件，违反只读约束，故改用 accessSync(W_OK) 权限位。
      try {
        fs.accessSync(candidate.dir, fs.constants.W_OK);
        writable = true;
      } catch {
        writeNote = 'accessSync(W_OK) 检查未通过，目录可能只读';
      }
    }
    return {
      label: candidate.label,
      dir: candidate.dir,
      exists,
      isDir,
      writable,
      mdCount: mdFiles.length,
      mdFiles,
      ...(writeNote ? { writeNote } : {}),
    };
  });

  // 实际生效：存在且非空（至少一个 .md）的那个
  const active = probed.find((c) => c.isDir && c.mdCount > 0) ?? null;
  return { candidates: probed, active };
}

// ---------------------------------------------------------------- 6. herdr-app 家目录

/** %USERPROFILE%\.config\herdr-app 统计。只读。 */
function detectAppHome() {
  const dir = path.join(HOME, '.config', 'herdr-app');
  const result = { dir, exists: fs.existsSync(dir) };
  if (!result.exists) return result;

  const countDir = (sub) => {
    const target = path.join(dir, sub);
    try {
      const entries = fs.readdirSync(target, { withFileTypes: true });
      return { path: target, count: entries.filter((e) => e.isDirectory()).length, names: null };
    } catch {
      return { path: target, count: null, names: null };
    }
  };
  // layouts/ 下是 json 文件而非子目录，按文件数统计
  const layoutsDir = path.join(dir, 'layouts');
  let layouts = { path: layoutsDir, count: null };
  try {
    layouts = { path: layoutsDir, count: fs.readdirSync(layoutsDir).filter((n) => n.toLowerCase().endsWith('.json')).length };
  } catch { /* 目录不存在或不可读 */ }

  let topJson = [];
  try {
    topJson = fs.readdirSync(dir).filter((n) => n.toLowerCase().endsWith('.json')).sort();
  } catch { /* 忽略 */ }

  return {
    ...result,
    mods: countDir('mods'),
    frame: countDir('frame'),
    layouts,
    topJsonFiles: topJson,
  };
}

// ---------------------------------------------------------------- 7. agent CLI

/**
 * agent CLI 探测：claude（Windows 优先原生 claude.exe）、qoder、codex。
 * 只执行 --version（带超时）；失败/超时则只报路径并说明未验证版本。
 * 绝不执行会进入交互模式的命令。
 */
function detectAgentClis(env) {
  const results = {};

  const probe = (label, candidates, { skipVersionIfShim = false } = {}) => {
    const found = candidates.find((c) => isExecutableFile(c.path));
    if (!found) {
      return { found: false, path: null, source: 'candidates', version: null, versionVerified: false, note: '未找到可执行文件' };
    }
    // Windows 上 .cmd/.ps1 shim 需经 shell 才能执行；标注 shim 状态，必要时跳过 --version
    const isWindowsShim = IS_WIN && /\.(cmd|bat|ps1)$/i.test(found.path);
    if (skipVersionIfShim && isWindowsShim) {
      return {
        found: true, path: found.path, source: found.source, version: null, versionVerified: false,
        note: 'PATH 命中的是 .cmd/.ps1 shim（Windows 上 Node 无法直接 spawn），只报路径，未验证版本',
      };
    }
    const versionResult = runCmd(found.path, ['--version']);
    if (versionResult.ok && versionResult.stdout.trim()) {
      return {
        found: true, path: found.path, source: found.source,
        version: versionResult.stdout.trim().split('\n')[0].slice(0, 120),
        versionVerified: true, note: null,
      };
    }
    return {
      found: true, path: found.path, source: found.source, version: null, versionVerified: false,
      note: `--version 执行失败或无输出（${versionResult.errorKind ?? `exit ${versionResult.code}`}），未验证版本`,
    };
  };

  // claude：Windows 上优先原生 claude.exe（不经 .cmd/.ps1 shim）
  const claudeCandidates = [];
  if (IS_WIN) {
    if (env.USERPROFILE) {
      claudeCandidates.push({ path: path.join(env.USERPROFILE, '.local', 'bin', 'claude.exe'), source: '%USERPROFILE%\\.local\\bin\\claude.exe（原生）' });
    }
    if (env.LOCALAPPDATA) {
      claudeCandidates.push({ path: path.join(env.LOCALAPPDATA, 'Programs', 'claude-code', 'claude.exe'), source: '%LOCALAPPDATA%\\Programs\\claude-code\\claude.exe（原生）' });
    }
  }
  // POSIX：PATH 上的 claude；Windows 原生未中时也查 PATH 上的 claude（但排除 shim 的说明由 note 给出）
  const claudeOnPath = findOnPath('claude', env, { preferExe: IS_WIN });
  if (claudeOnPath && !claudeCandidates.some((c) => c.path === claudeOnPath)) {
    const isShim = IS_WIN && /\.(cmd|bat|ps1)$/i.test(claudeOnPath);
    claudeCandidates.push({ path: claudeOnPath, source: `PATH（${isShim ? 'shim 脚本，派发时不可直接作入口' : 'PATH 命中'}）` });
  }
  results.claude = probe('claude', claudeCandidates);

  // qoder：PATH 查找（qoder / qoder.exe；Windows 上 .cmd shim 不可直接 spawn，只作定位线索）
  // 注意：仓库模板 templates/qo-infoer.md 实际调用的命令是 qoderclicn，
  // 它与 qoder 是两个不同的可执行名，需一并探测，否则会漏报可用入口。
  const qoderOnPath = findOnPath('qoder', env, { preferExe: IS_WIN });
  const qoderCliOnPath = findOnPath('qoderclicn', env, { preferExe: IS_WIN });
  const qoderCandidates = [];
  if (qoderOnPath) qoderCandidates.push({ path: qoderOnPath, source: 'PATH' });
  if (qoderCliOnPath && qoderCliOnPath !== qoderOnPath) {
    qoderCandidates.push({ path: qoderCliOnPath, source: 'PATH（qoderclicn：仓库模板实际调用的入口）' });
  }
  results.qoder = qoderCandidates.length
    ? probe('qoder', qoderCandidates, { skipVersionIfShim: true })
    : { found: false, path: null, source: 'PATH', version: null, versionVerified: false, note: 'PATH 上未找到 qoder 或 qoderclicn' };
  results.qoderclicn = qoderCliOnPath
    ? { found: true, path: qoderCliOnPath, source: 'PATH' }
    : { found: false, path: null, source: 'PATH' };

  // codex：PATH 查找（同上）
  const codexOnPath = findOnPath('codex', env, { preferExe: IS_WIN });
  results.codex = codexOnPath
    ? probe('codex', [{ path: codexOnPath, source: 'PATH' }], { skipVersionIfShim: true })
    : { found: false, path: null, source: 'PATH', version: null, versionVerified: false, note: 'PATH 上未找到 codex' };

  return results;
}

// ---------------------------------------------------------------- 8. hc 子命令全集

/** 从 hc --help 输出解析可用子命令列表。 */
function detectHcCommands(hc) {
  if (!hc.found) return { ok: false, commands: [], note: 'hc 未安装' };
  const result = runCmd(hc.path, ['--help']);
  if (!result.ok) {
    return { ok: false, commands: [], note: `hc --help 失败（${result.errorKind ?? `exit ${result.code}`}）` };
  }
  const helpText = result.stdout;
  // 命令区：从 "Usage:" 行之后到 "<t> is an address" 行之前；
  // Examples 区的 "  hc run ..." 行不是命令定义，靠区间截断排除。
  const lines = helpText.split(/\r?\n/);
  const endIdx = lines.findIndex((l) => l.startsWith('<t> is an address'));
  const commandLines = lines.slice(0, endIdx === -1 ? lines.length : endIdx);

  const commands = new Set();
  for (const line of commandLines) {
    // hc --help 的命令行形如：
    //   "  run <cmd|template> [task]   run it and wait ..."（描述与参数 ≥2 空格分隔）
    //   "  server start|stop|status|restart"（描述在下一行，本行参数独占）
    //   "  exec [--on m] <cmd>         run it, ..."（exec 与描述间仅 1 空格 + 对齐）
    //   "  file read|write|edit [--on m] <path>"（同样描述在下一行）
    // 统一策略：取缩进行首 token 为命令；其后的参数段（同行剩余部分）里，
    // 若首 token 本身是 a|b|c 枚举则展开为 "<cmd> <sub>"，否则只记 "<cmd>"。
    const match = line.match(/^ {2}([a-z][a-z0-9_-]*)\b(.*)$/);
    if (!match) continue;
    const name = match[1];
    const rest = (match[2] ?? '').replace(/\s+$/, '');
    // 首个参数 token：连续非空白段
    const firstToken = rest.trim().split(/\s+/)[0] ?? '';
    if (firstToken && /^[a-z]+(\|[a-z]+)+$/.test(firstToken)) {
      // "start|stop|status|restart" / "read|write|edit" / "add|ls|..." 枚举展开
      for (const sub of firstToken.split('|')) {
        if (/^[a-z][a-z0-9_-]*$/.test(sub)) commands.add(`${name} ${sub}`);
      }
    } else {
      commands.add(name);
    }
  }
  const list = [...commands].sort();
  return { ok: true, commands: list, note: list.length > 0 ? null : '未能从 --help 解析出任何子命令' };
}

// ---------------------------------------------------------------- 汇总与判定

/** 组装最终报告对象。 */
function buildReport(env) {
  const hc = detectHcBinary(env);
  const terminalId = detectTerminalId(env);
  const scope = detectEnvVar('HC_SCOPE', env);
  const socket = detectEnvVar('HC_TERMINAL_SOCKET', env);
  const server = detectServerStatus(hc);
  const templateDirs = detectTemplateDirs(env);
  const appHome = detectAppHome();
  const agentClis = detectAgentClis(env);
  const hcCommands = detectHcCommands(hc);

  // ---- 判定规则（严格实现，来自全局 CLAUDE.md 硬规则）----
  const hasHcSession = !terminalId.isEmpty;
  const hcInstalled = hc.found && hc.version !== null;
  const serverRunning = server.ok;

  const degrade = [];
  let verdict;

  if (!hcInstalled) {
    verdict = 'unavailable';
    degrade.push({
      reason: 'hc CLI 不可用（未安装或 --version 失败）',
      action: '按降级 A 处置：禁用 herdr 诸特性，改用普通 subagent 或主代理自办；不执行任何 hc 命令',
    });
  } else if (!hasHcSession) {
    verdict = 'degraded';
    const stateText = { unset: '未设置（unset）', empty: '空字符串', whitespace: '纯空白字符' }[terminalId.state] ?? '空';
    degrade.push({
      reason: `HC_TERMINAL_ID 为空（${stateText}）⇒ 无 HC 会话，可装可查但不能派发`,
      action: '禁用 herdr 诸特性（hc run / hc send / hc wait / hc attach 全部不可用），改用普通 subagent 或主代理自办；不要伪造 HC_TERMINAL_ID',
    });
  } else if (!serverRunning) {
    verdict = 'degraded';
    degrade.push({
      reason: `hc server 不可用：${server.reason}`,
      action: '按降级 C 处置：先 hc server start 再探一次，仍失败则按降级 A 处置（普通 subagent / 主代理自办）',
    });
  } else {
    verdict = 'ready';
  }

  // 辅助降级项（不改变 verdict，只进 degrade 数组）
  if (hcInstalled && hc.version === null && hc.found) {
    // found 但 version null 已在 unavailable 分支覆盖；这里只在 found && version 均有才到
  }
  if (hasHcSession && terminalId.state === 'set-malformed') {
    degrade.push({
      reason: `HC_TERMINAL_ID 值形态异常：${JSON.stringify(terminalId.value)}`,
      action: '核对终端地址形态（t + 十六进制）；形态不对时按无会话处理更稳妥',
    });
  }
  if (templateDirs.active === null && hcInstalled) {
    degrade.push({
      reason: '模板目录无可用候选（三处候选均不存在或为空）',
      action: '需要模板时先建目录或导出资产（node scripts/export-assets.mjs templates --write）；不用模板可改用手工 hc run 命令',
    });
  }
  const claudeEntry = agentClis.claude;
  if (claudeEntry && !claudeEntry.found) {
    degrade.push({
      reason: '未找到原生 claude.exe（agent CLI 缺失）',
      action: '按降级 A 处置：不得用 claude.cmd / Volta shim 派发；先安装原生 claude.exe 或改用普通 subagent',
    });
  }

  return {
    detectedAt: new Date().toISOString(),
    platform: process.platform,
    repoRoot: REPO_ROOT,
    hcBin: {
      found: hc.found, path: hc.path, source: hc.source,
      version: hc.version, ...(hc.note ? { note: hc.note } : {}),
    },
    hcVersion: hc.version,
    hcInstalled,
    server: {
      running: serverRunning,
      ...(server.data ?? {}),
      ...(server.ok ? {} : { failureKind: server.kind, reason: server.reason }),
    },
    serverRunning,
    terminalId: terminalId.value,
    terminalIdState: terminalId.state,
    hasHcSession,
    scope: scope.state === 'set' ? scope.value : null,
    scopeState: scope.state,
    socket: socket.state === 'set' ? socket.value : null,
    socketState: socket.state,
    templateDirs: templateDirs.candidates.map((c) => ({
      label: c.label, dir: c.dir, exists: c.exists, writable: c.writable,
      mdCount: c.mdCount, mdFiles: c.mdFiles, ...(c.writeNote ? { writeNote: c.writeNote } : {}),
    })),
    activeTemplateDir: templateDirs.active?.dir ?? null,
    appHome: appHome.exists ? {
      dir: appHome.dir,
      modsCount: appHome.mods?.count ?? null,
      frameCount: appHome.frame?.count ?? null,
      layoutsCount: appHome.layouts?.count ?? null,
      topJsonFiles: appHome.topJsonFiles ?? [],
    } : null,
    agentCLIs: Object.fromEntries(
      Object.entries(agentClis).map(([name, info]) => [
        name,
        {
          found: info.found, path: info.path, ...(info.source ? { source: info.source } : {}),
          ...(info.version ? { version: info.version } : {}), versionVerified: info.versionVerified,
          ...(info.note ? { note: info.note } : {}),
        },
      ]),
    ),
    hcCommands: hcCommands.ok ? hcCommands.commands : [],
    hcCommandsNote: hcCommands.ok ? null : hcCommands.note,
    verdict,
    degrade,
  };
}

// ---------------------------------------------------------------- 输出渲染

function renderHumanReport(report) {
  const lines = [];
  const push = (text = '') => lines.push(text);

  push(`# hc 环境检测报告`);
  push(`探测时间：${report.detectedAt} ｜ 平台：${report.platform}`);
  push('');

  // ---- 1. hc 可执行 ----
  push(`## 1. hc 可执行与版本`);
  if (report.hcBin.found) {
    push(`  可执行路径：${report.hcBin.path}`);
    push(`  发现来源：${report.hcBin.source}`);
    if (report.hcVersion) push(`  版本：${report.hcVersion}`);
    if (report.hcBin.note) push(`  ⚠ ${report.hcBin.note}`);
  } else {
    push(`  ✗ 未找到 hc 可执行`);
    if (report.hcBin.path) push(`  HC_BIN 指向：${report.hcBin.path}`);
    if (report.hcBin.note) push(`  说明：${report.hcBin.note}`);
    push(`  建议动作：安装 herdr-core，或设置 HC_BIN 指向 hc.exe 绝对路径`);
  }
  push('');

  // ---- 2. HC_TERMINAL_ID ----
  push(`## 2. HC_TERMINAL_ID（会话判定核心）`);
  const stateText = {
    unset: '未设置（进程环境里无此键）',
    empty: '已设置但值为空字符串',
    whitespace: '已设置但值仅空白字符',
    set: `非空（${report.terminalId}）`,
    'set-malformed': `非空但形态异常（${report.terminalId}）`,
  }[report.terminalIdState] ?? report.terminalIdState;
  push(`  状态：${stateText}`);
  push(`  判定：${report.hasHcSession ? '有 HC 会话' : '无 HC 会话（禁用 herdr 诸特性）'}`);
  if (!report.hasHcSession) {
    push(`  建议动作：禁用 herdr 诸特性，改用普通 subagent 或主代理自办；不要伪造 HC_TERMINAL_ID`);
  }
  push('');

  // ---- 3. HC_SCOPE / HC_TERMINAL_SOCKET ----
  push(`## 3. HC_SCOPE 与 HC_TERMINAL_SOCKET`);
  push(`  HC_SCOPE：${report.scopeState === 'set' ? report.scope : { unset: '未设置', empty: '空' }[report.scopeState] ?? report.scopeState}`);
  push(`  HC_TERMINAL_SOCKET：${report.socketState === 'set' ? report.socket : { unset: '未设置', empty: '空' }[report.socketState] ?? report.socketState}`);
  if (report.scopeState !== 'set') push(`  说明：HC_SCOPE 缺失只降级跨终端寻址，不影响单终端操作`);
  if (report.socketState !== 'set') push(`  说明：socket 缺失提示本进程未接到 core server，与 server 状态交叉验证`);
  push('');

  // ---- 4. server 状态 ----
  push(`## 4. hc server 状态`);
  if (report.serverRunning) {
    push(`  ✓ server 在跑（exit 0，required 字段齐备）`);
    push(`  core.name：${report.server.coreName} ｜ core.id：${report.server.coreId}`);
    push(`  version：${report.server.version} ｜ pid：${report.server.pid}`);
    push(`  live：${report.server.live} ｜ finished：${report.server.finished} ｜ uptime_ms：${report.server.uptimeMs}`);
  } else {
    push(`  ✗ server 不可用（失败形态：${report.server.failureKind}）`);
    push(`  原因：${report.server.reason}`);
    if (report.hcInstalled) {
      push(`  建议动作：先 hc server start 再探一次，仍失败按降级 A 处置`);
    }
  }
  push('');

  // ---- 5. 模板目录 ----
  push(`## 5. 模板目录（三候选）`);
  for (const candidate of report.templateDirs) {
    const status = candidate.exists
      ? (candidate.writable ? '存在，可写' : '存在，不可写')
      : '不存在';
    push(`  [${candidate.label}] ${candidate.dir}`);
    push(`    ${status} ｜ .md 数：${candidate.mdCount}${candidate.mdCount > 0 ? `（${candidate.mdFiles.join('、')}）` : ''}`);
    if (candidate.writeNote) push(`    ⚠ ${candidate.writeNote}`);
  }
  push(`  实际生效目录：${report.activeTemplateDir ?? '无（所有候选均不存在或为空）'}`);
  if (!report.activeTemplateDir) {
    push(`  建议动作：需要模板时先建目录或运行导出（node scripts/export-assets.mjs templates --write）；不用模板可手工 hc run`);
  }
  push('');

  // ---- 6. herdr-app 家目录 ----
  push(`## 6. herdr-app 家目录`);
  if (report.appHome) {
    push(`  路径：${report.appHome.dir}（存在）`);
    push(`  mods/ 模块数：${report.appHome.modsCount} ｜ frame/ 页面数：${report.appHome.frameCount} ｜ layouts/ 布局数：${report.appHome.layoutsCount}`);
    push(`  顶层 JSON：${report.appHome.topJsonFiles.join('、') || '无'}`);
  } else {
    push(`  ✗ ${path.join(HOME, '.config', 'herdr-app')} 不存在`);
    push(`  说明：herdr-app 未安装或未初始化；不阻塞 hc 侧检测`);
  }
  push('');

  // ---- 7. agent CLI ----
  push(`## 7. agent CLI 可用性`);
  for (const [name, info] of Object.entries(report.agentCLIs)) {
    if (info.found) {
      const versionText = info.versionVerified
        ? `${info.version}（已验证）`
        : '未验证（--version 失败或无输出）';
      push(`  ${name}：${info.path}`);
      push(`    版本：${versionText} ｜ 来源：${info.source ?? 'PATH'}`);
      if (info.note) push(`    ⚠ ${info.note}`);
    } else {
      push(`  ${name}：✗ 未找到`);
    }
  }
  push('');

  // ---- 8. hc 子命令 ----
  push(`## 8. hc 子命令全集（解析自 hc --help）`);
  if (report.hcCommands.length > 0) {
    push(`  共 ${report.hcCommands.length} 个：${report.hcCommands.join('、')}`);
  } else {
    push(`  ✗ 未能解析（${report.hcCommandsNote ?? '未知原因'}）`);
  }
  push('');

  // ---- 总判定 ----
  push(`## 总判定：${report.verdict}`);
  if (report.degrade.length === 0) {
    push(`  环境 ready：可进入派发流程（hc run / hc send / hc wait 可用）`);
  } else {
    push(`  降级项（${report.degrade.length} 个）：`);
    for (const item of report.degrade) {
      push(`  - 原因：${item.reason}`);
      push(`    动作：${item.action}`);
    }
  }
  return lines.join('\n') + '\n';
}

function renderQuietReport(report) {
  const lines = [
    `verdict=${report.verdict}`,
    `hcInstalled=${report.hcInstalled}${report.hcVersion ? ` version=${report.hcVersion}` : ''}`,
    `serverRunning=${report.serverRunning}`,
    `terminalId=${report.terminalId ?? '<空>'} hasHcSession=${report.hasHcSession}`,
    `activeTemplateDir=${report.activeTemplateDir ?? '<无>'}`,
  ];
  for (const item of report.degrade) {
    lines.push(`degrade: ${item.reason} -> ${item.action}`);
  }
  return lines.join('\n') + '\n';
}

// ---------------------------------------------------------------- 主流程

const cli = parseCli(process.argv.slice(2));
if (cli.help) {
  process.stdout.write(HELP_TEXT);
  process.exit(0);
}

try {
  const report = buildReport(process.env);
  if (cli.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } else if (cli.quiet) {
    process.stdout.write(renderQuietReport(report));
  } else {
    process.stdout.write(renderHumanReport(report));
  }
} catch (error) {
  // 探测过程绝不能因任何意外整体崩溃：转成错误报告退出
  process.stderr.write(`错误：探测过程出现意外异常：${String(error?.message ?? error)}\n`);
  process.exit(1);
}
