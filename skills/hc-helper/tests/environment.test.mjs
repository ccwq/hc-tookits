import { test } from 'node:test';
import assert from 'node:assert/strict';
import { environment, findShell, templateDir } from '../scripts/detect-environment.mjs';

// Given 空白的 Herdr 标记；When 探测当前环境；Then 不调用 hc，也不把空白当作活动会话。
test('blank HC variable skips CLI probe', () => {
  const result = environment({ env: { HC_TERMINAL_ID: ' \t ' }, call: () => assert.fail('should not call hc') });
  assert.equal(result.inHc, false);
  assert.equal(result.hc.status, 'skipped');
});

// Given 有 Herdr 标记但命令可用性不同；When 检测版本；Then 区分版本证据、退出码与找不到命令。
test('inside HC checks CLI version result', () => {
  const env = { HC_TERMINAL_ID: 'test-id' };
  const result = environment({ env, call: (argv) => {
    assert.deepEqual(argv, ['--version']);
    return { code: 0, stdout: 'hc 0.1.23\n', error: null };
  } });
  assert.deepEqual(result.hc, { status: 'available', version: '0.1.23' });
  const absent = environment({ env, call: () => ({ code: null, stdout: '', error: 'ENOENT' }) });
  assert.equal(absent.hc.status, 'unavailable');
  assert.equal(absent.hc.error, 'ENOENT');
});

// Given Windows 和 Unix 的不同配置环境；When 解析模板目录；Then 尊重 XDG 而不混用路径格式。
test('resolve Windows, Unix and custom template dirs', () => {
  assert.equal(templateDir({ APPDATA: 'C:\\Users\\test\\Roaming' }, 'win32'), 'C:\\Users\\test\\Roaming\\herdr-core\\templates');
  assert.equal(templateDir({ XDG_CONFIG_HOME: 'D:\\hc-config', APPDATA: 'C:\\elsewhere' }, 'win32'), 'D:\\hc-config\\herdr-core\\templates');
  assert.equal(templateDir({}, 'linux', '/home/user'), '/home/user/.config/herdr-core/templates');
  assert.equal(templateDir({ XDG_CONFIG_HOME: 'relative' }, 'linux'), null);
});

// Given 第三方 sh.exe 排在 PATH 前面且装有 Git；When 选择 Windows shell；Then 优先 Git Bash，并报告 Core 入口被遮挡。
test('prefer Git Bash over an unrelated Windows PATH sh', () => {
  const bash = 'D:\\Git Tools\\Git\\bin\\bash.exe';
  const sh = 'D:\\Git Tools\\Git\\usr\\bin\\sh.exe';
  const other = 'C:\\Cygwin\\bin\\sh.exe';
  const entries = new Set([bash, sh, other, 'D:\\Git Tools\\Git\\cmd\\git.exe', 'C:\\Windows\\System32\\bash.exe']);
  const probe = (Path) => findShell({ env: { Path }, platform: 'win32', exists: (value) => entries.has(value) });
  assert.deepEqual(probe('C:\\Cygwin\\bin;D:\\Git Tools\\Git\\cmd'), {
    status: 'git-bash-found', path: bash, coreSh: { status: 'other-on-path', path: sh, resolvedPath: other },
  });
  assert.deepEqual(probe('"D:\\Git Tools\\Git\\usr\\bin";D:\\Git Tools\\Git\\cmd'), {
    status: 'git-bash-found', path: bash, coreSh: { status: 'on-path', path: sh },
  });
});

// Given Git Bash 安装在标准目录但不在 PATH；When 定位启动 shell；Then 用绝对路径选择 Bash，单独标记 Core 兼容入口不可见。
test('find standard Git Bash installation off PATH', () => {
  const bash = 'C:\\Program Files\\Git\\bin\\bash.exe';
  const sh = 'C:\\Program Files\\Git\\usr\\bin\\sh.exe';
  const result = findShell({ env: { ProgramFiles: 'C:\\Program Files' }, platform: 'win32', exists: (p) => [bash, sh].includes(p) });
  assert.deepEqual(result, { status: 'git-bash-found', path: bash, coreSh: { status: 'not-on-path', path: sh } });
});

// Given 只有 WSL 的 bash.exe 和第三方 sh.exe；When 探测 Git Bash；Then 报告未找到，不把两者作为 Git Bash 使用。
test('do not select WSL or another sh when Git Bash is absent', () => {
  const other = 'C:\\Cygwin\\bin\\sh.exe';
  const entries = new Set([other, 'C:\\Windows\\System32\\bash.exe']);
  const result = findShell({ env: { Path: 'C:\\Windows\\System32;C:\\Cygwin\\bin' }, platform: 'win32', exists: (p) => entries.has(p) });
  assert.deepEqual(result, { status: 'git-bash-not-found', coreSh: { status: 'other-on-path', path: other } });
});
