import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';
import { constants, accessSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { args, runCli } from './cli.mjs';

export const inHc = (env = process.env) => Boolean(env.HC_TERMINAL_ID?.trim());

export function templateDir(env = process.env, platform = process.platform, home = homedir()) {
  const path = platform === 'win32' ? win32 : posix;
  const base = env.XDG_CONFIG_HOME?.trim() ? env.XDG_CONFIG_HOME
    : platform === 'win32' ? env.APPDATA : path.join(home, '.config');
  return base && path.isAbsolute(base) ? path.join(base, 'herdr-core', 'templates') : null;
}

function executable(file) {
  try {
    accessSync(file, constants.X_OK);
    return statSync(file).isFile();
  } catch { return false; }
}

export function findShell({ env = process.env, platform = process.platform, exists = executable } = {}) {
  const windows = platform === 'win32';
  const path = windows ? win32 : posix;
  const search = Object.entries(env).find(([key]) => (windows ? key.toUpperCase() : key) === 'PATH')?.[1] ?? '';
  const locations = search.split(path.delimiter).map((part) => part.trim().replace(/^"(.*)"$/, '$1'))
    .filter((part) => path.isAbsolute(part));
  if (!windows) {
    const shell = locations.map((dir) => path.join(dir, 'sh')).find(exists);
    return shell ? { status: 'on-path', path: shell } : { status: 'missing' };
  }

  // 优先选 Git Bash；其 sh.exe 只用于诊断 Core 的兼容入口。
  const roots = [];
  for (const dir of locations) {
    const parent = path.dirname(dir);
    const grandparent = path.dirname(parent);
    if (exists(path.join(dir, 'git.exe'))) roots.push(dir, parent, grandparent);
    else if (path.basename(dir).toLowerCase() === 'bin' && exists(path.join(grandparent, 'git-bash.exe'))) roots.push(grandparent);
  }
  for (const dir of [env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramW6432]) {
    if (dir && path.isAbsolute(dir)) roots.push(path.join(dir, 'Git'));
  }
  if (env.LOCALAPPDATA && path.isAbsolute(env.LOCALAPPDATA)) roots.push(path.join(env.LOCALAPPDATA, 'Programs', 'Git'));
  const root = [...new Set(roots)].find((dir) => exists(path.join(dir, 'bin', 'bash.exe')));
  const resolvedSh = locations.map((dir) => path.join(dir, 'sh.exe')).find(exists);
  if (!root) return {
    status: 'git-bash-not-found',
    ...(resolvedSh && { coreSh: { status: 'other-on-path', path: resolvedSh } }),
  };

  const gitSh = path.join(root, 'usr', 'bin', 'sh.exe');
  let coreSh;
  if (!exists(gitSh)) coreSh = { status: 'missing', path: gitSh };
  else if (!resolvedSh) coreSh = { status: 'not-on-path', path: gitSh };
  else if (resolvedSh.toLowerCase() === gitSh.toLowerCase()) coreSh = { status: 'on-path', path: gitSh };
  else coreSh = { status: 'other-on-path', path: gitSh, resolvedPath: resolvedSh };
  return { status: 'git-bash-found', path: path.join(root, 'bin', 'bash.exe'), coreSh };
}

export function hcCall(argv, { env = process.env, timeout = 15_000 } = {}) {
  const result = spawnSync('hc', argv, { env, shell: false, encoding: 'utf8', windowsHide: true, timeout, maxBuffer: 1024 * 1024 });
  return {
    code: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '',
    error: result.error?.code ?? result.signal ?? null,
  };
}

export function environment({ env = process.env, call = hcCall } = {}) {
  const inside = inHc(env);
  const summary = { status: 'ok', inHc: inside, templateDir: templateDir(env), shell: findShell({ env }), hc: { status: 'skipped' } };
  if (inside) {
    const result = call(['--version'], { env });
    const version = result.stdout.trim().match(/^hc (\d+\.\d+\.\d+(?:[-+][\w.-]+)?)$/)?.[1] ?? null;
    summary.hc = result.code === 0 && version ? { status: 'available', version }
      : { status: 'unavailable', code: result.code, error: result.error };
  }
  return summary;
}

await runCli(import.meta.url, () => {
  const options = args({});
  if (options.help) return '用法：node detect-environment.mjs';
  return environment();
});
