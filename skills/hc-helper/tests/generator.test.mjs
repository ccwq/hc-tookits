import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, readdir, rmdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createTemplate } from '../scripts/create-template.mjs';
import { validateFile } from '../scripts/validate-template.mjs';

const input = { name: 'reviewer', command: 'claude', body: '审查并报告。' };

async function scratch(t) {
  const dir = await mkdtemp(join(tmpdir(), 'hc-template-test-'));
  t.diagnostic(`临时夹具：${dir}`);
  t.after(async () => {
    for (const file of await readdir(dir)) await unlink(join(dir, file));
    await rmdir(dir);
    await assert.rejects(access(dir), { code: 'ENOENT' });
  });
  return dir;
}

// Given 一个不存在的输出子目录；When 先预览后写入并回读；Then 预览不落盘，写入生成可解析的模板。
test('preview never touches disk; write and read back', async (t) => {
  const dir = await scratch(t);
  const missing = join(dir, 'missing');
  const preview = await createTemplate(input, { dir: missing });
  assert.equal(preview.status, 'preview');
  await assert.rejects(access(missing), { code: 'ENOENT' });
  const result = await createTemplate(input, { dir, write: true });
  assert.equal(result.status, 'created');
  assert.doesNotMatch(await readFile(result.file, 'utf8'), /^name:/m);
  assert.deepEqual((await validateFile(result.file)).errors, []);
  assert.deepEqual(await readdir(dir), ['reviewer.md']);
});

// Given 同名模板和不同正文；When 先无授权写然后显式覆盖；Then 首次无改动，第二次保留原版备份。
test('collision refuses to overwrite; explicit replacement backs up', async (t) => {
  const dir = await scratch(t);
  const first = await createTemplate(input, { dir, write: true });
  const before = await readFile(first.file, 'utf8');
  const next = { ...input, body: '用另一种格式报告。' };
  await assert.rejects(createTemplate(next, { dir, write: true }), { code: 3 });
  assert.equal(await readFile(first.file, 'utf8'), before);
  const result = await createTemplate(next, { dir, write: true, overwrite: true });
  assert.equal(result.status, 'created');
  assert.equal(await readFile(result.backup, 'utf8'), before);
  assert.match(await readFile(result.file, 'utf8'), /另一种格式/);
});

// Given 两个同时开始的写入方与同一目标；When 并发创建；Then 只有一个写入者成功且没有遗留临时文件。
test('concurrent new writes publish once', async (t) => {
  const dir = await scratch(t);
  const results = await Promise.allSettled([1, 2].map((i) => createTemplate({ ...input, body: `结果 ${i}` }, { dir, write: true })));
  assert.equal(results.filter((result) => result.value?.status === 'created').length, 1);
  assert.deepEqual(await readdir(dir), ['reviewer.md']);
  assert.match(await readFile(join(dir, 'reviewer.md'), 'utf8'), /结果 [12]/);
});

// Given 直接调用 CLI 且输入来自 stdin；When 预览与传入无效选项；Then JSON 状态和退出码与磁盘状态一致。
test('CLI preview and argument error', async (t) => {
  const dir = await scratch(t);
  const script = fileURLToPath(new URL('../scripts/create-template.mjs', import.meta.url));
  const call = (extra) => spawnSync(process.execPath, [script, '--config', '-', '--out-dir', dir, ...extra], {
    input: JSON.stringify(input), encoding: 'utf8', timeout: 5000,
  });
  const result = call([]);
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).status, 'preview');
  const invalid = call(['--overwrite']);
  assert.equal(invalid.status, 2);
  assert.equal(JSON.parse(invalid.stdout).status, 'failed');
  assert.deepEqual(await readdir(dir), []);
});

// Given 配置使用绝对路径 command；When 默认预览与显式允许例外；Then 默认失败不落盘，显式允许返回带 warning 的预览。
test('CLI rejects non-portable command unless explicitly allowed', async (t) => {
  const dir = await scratch(t);
  const script = fileURLToPath(new URL('../scripts/create-template.mjs', import.meta.url));
  const bad = { ...input, command: 'C:/Users/me/.local/bin/claude.exe --model sonnet' };
  const call = (config, extra) => spawnSync(process.execPath, [script, '--config', '-', '--out-dir', dir, ...extra], {
    input: JSON.stringify(config), encoding: 'utf8', timeout: 5000,
  });
  const rejected = call(bad, []);
  assert.equal(rejected.status, 2);
  assert.equal(JSON.parse(rejected.stdout).status, 'failed');
  const allowed = call(bad, ['--allow-nonportable-command']);
  assert.equal(allowed.status, 0);
  const preview = JSON.parse(allowed.stdout);
  assert.equal(preview.status, 'preview');
  assert.ok(preview.warnings.some((message) => message.includes('非便携')));
  assert.deepEqual(await readdir(dir), []);
});

// Given 生成文件含绝对路径 command；When 静态校验；Then 一律失败，不能以预览成功代替。
test('static validation rejects non-portable command', async (t) => {
  const dir = await scratch(t);
  const wrote = await createTemplate({ ...input, command: 'C:/Users/me/.local/bin/claude.exe --model sonnet' }, {
    dir, write: true, allowNonPortableCommand: true,
  });
  assert.equal(wrote.status, 'created');
  const result = await validateFile(wrote.file);
  assert.ok(result.errors.some((message) => message.includes('短命令')));
});
