import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setup } from './setup.mjs';

const SKILL_ARGS = ['skills', 'add', 'ccwq/hc-tookits/skills/hc-helper'];

function fixture(t, { linkTargetToSource = false } = {}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-setup-'));
  t.diagnostic(`临时测试目录：${temp}`);
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'repo');
  const source = path.join(root, 'templates');
  const target = path.join(temp, 'herdr-core', 'templates');
  fs.mkdirSync(source, { recursive: true });
  fs.writeFileSync(path.join(source, 'pi.md'), '---\ncommand: pi\n---\nrepository\n');
  if (linkTargetToSource) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.symlinkSync(source, target, process.platform === 'win32' ? 'junction' : 'dir');
  } else {
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(path.join(target, 'pi.md'), 'old');
  }
  return { temp, root, source, target };
}

function fakeRunner(calls, { skillStatus = 0, skillStderr = '' } = {}) {
  return (command, args) => {
    calls.push([command, ...args]);
    if (command === 'hc') return { status: 0, stdout: 'hc 0.1.23\n', stderr: '', error: null };
    if (command === 'npx' && args[0] === '--version') return { status: 0, stdout: '11.6.1\n', stderr: '', error: null };
    if (command === 'npx' && args[0] === 'skills') return { status: skillStatus, stdout: '', stderr: skillStderr, error: null };
    return { status: 0, stdout: '', stderr: '', error: null };
  };
}

// Given 非交互环境且未加 --yes；When 运行 setup；Then 只预览，不建链、不调用 npx skills add，目标目录保持原样。
test('non-interactive without --yes previews only', async (t) => {
  const { root, target } = fixture(t);
  const calls = [];
  const result = await setup({
    root, target, interactive: false, yes: false,
    confirm: async () => assert.fail('non-interactive preview must not ask'),
    run: fakeRunner(calls), log: () => {},
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.steps.map((s) => s.status), ['ok', 'preview', 'preview']);
  assert.equal(fs.lstatSync(target).isDirectory(), true);
  assert.equal(fs.existsSync(path.join(root, '.backup')), false);
  assert.equal(calls.some((c) => c[0] === 'npx' && c[1] === 'skills'), false);
});

// Given 交互确认全部通过；When 运行 setup；Then 建立目录链接并备份原目录，npx 以 -g -y 安装 Skill。
test('interactive confirm links templates and installs skill globally', async (t) => {
  const { root, source, target } = fixture(t);
  const calls = [];
  const answers = [];
  const result = await setup({
    root, target, interactive: true,
    confirm: async (question) => { answers.push(question); return true; },
    run: fakeRunner(calls), log: () => {},
  });
  assert.equal(result.ok, true);
  assert.equal(answers.length, 2);
  assert.equal(fs.lstatSync(target).isSymbolicLink(), true);
  assert.equal(fs.realpathSync.native(target), fs.realpathSync.native(source));
  assert.equal(fs.readdirSync(path.join(root, '.backup')).length, 1);
  const skillCall = calls.find((c) => c[0] === 'npx' && c[1] === 'skills');
  assert.deepEqual(skillCall.slice(1), [...SKILL_ARGS, '-g', '-y']);
  assert.deepEqual(result.steps.map((s) => s.status), ['ok', 'ok', 'ok']);
});

// Given 用户在逐项确认时全部拒绝；When 运行 setup；Then 两步都 skipped，目标目录与 Skill 均不改动。
test('declined confirmations skip both write steps', async (t) => {
  const { root, target } = fixture(t);
  const calls = [];
  const result = await setup({
    root, target, interactive: true,
    confirm: async () => false,
    run: fakeRunner(calls), log: () => {},
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.steps.map((s) => s.status), ['ok', 'skipped', 'skipped']);
  assert.equal(fs.lstatSync(target).isDirectory(), true);
  assert.equal(calls.some((c) => c[0] === 'npx' && c[1] === 'skills'), false);
});

// Given --project 且 --yes（非交互）；When 运行 setup；Then Skill 用本地 skills/hc-helper 以 -p 安装，模板仍正常建链。
test('project flag installs skill from local source into current project', async (t) => {
  const { root, target } = fixture(t);
  const calls = [];
  const result = await setup({
    root, target, project: true, yes: true, interactive: false,
    run: fakeRunner(calls), log: () => {},
  });
  assert.equal(result.ok, true);
  const skillCall = calls.find((c) => c[0] === 'npx' && c[1] === 'skills');
  assert.deepEqual(skillCall.slice(1), ['skills', 'add', './skills/hc-helper', '-p', '-y']);
  assert.equal(fs.lstatSync(target).isSymbolicLink(), true);
});

// Given Skill 安装命令失败；When 运行 setup；Then 模板步骤仍成功，Skill 标记 failed，整体 ok=false。
test('skill failure does not block template step and fails overall', async (t) => {
  const { root, target } = fixture(t);
  const calls = [];
  const lines = [];
  const result = await setup({
    root, target, yes: true, interactive: false,
    run: fakeRunner(calls, { skillStatus: 1, skillStderr: 'network error' }),
    log: (line) => lines.push(line),
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.steps.map((s) => s.status), ['ok', 'ok', 'failed']);
  assert.match(result.steps[2].detail, /Skill 安装失败/);
  assert.equal(fs.lstatSync(target).isSymbolicLink(), true);
  assert.equal(lines.some((line) => line.includes('有步骤失败')), true);
});

// Given 目标已链接到仓库 templates/ 且指定 --copy；When 运行 setup；Then 模板步骤 skipped，不复制导出，避免写回真源。
test('copy mode refuses to export into a directory already linked to the repo', async (t) => {
  const { root, target } = fixture(t, { linkTargetToSource: true });
  const calls = [];
  const result = await setup({
    root, target, copy: true, yes: true, interactive: false,
    run: fakeRunner(calls), log: () => {},
  });
  assert.equal(result.ok, true);
  assert.equal(result.steps[1].status, 'skipped');
  assert.equal(calls.some((c) => c[0] === process.execPath && c[1]?.endsWith('export-assets.mjs')), false);
});

// Given --copy 与普通目标目录；When 运行 setup --copy --yes；Then 调用 export-assets 复制导出，目标不被替换为链接。
test('copy mode delegates to export-assets', async (t) => {
  const { root, target } = fixture(t);
  const calls = [];
  const result = await setup({
    root, target, copy: true, yes: true, interactive: false,
    run: fakeRunner(calls), log: () => {},
  });
  assert.equal(result.ok, true);
  const copyCall = calls.find((c) => c[0] === process.execPath && c[1]?.endsWith('export-assets.mjs'));
  assert.ok(copyCall, '应调用 export-assets.mjs');
  assert.deepEqual(copyCall.slice(2), ['templates', '--write', '--yes', '--target', target]);
  assert.equal(fs.lstatSync(target).isDirectory(), true);
});
