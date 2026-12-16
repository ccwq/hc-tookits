import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, open, readdir, rmdir, unlink, access } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTemplate } from '../scripts/create-template.mjs';
import { renderTemplate } from '../scripts/config-schema.mjs';
import { hcCall, inHc, templateDir } from '../scripts/detect-environment.mjs';
import { verifyHc } from '../scripts/verify-hc.mjs';

const config = { name: 'hc-creator-integration', command: 'claude', body: '只读自检。' };

async function isolated(t, existingEnv = {}) {
  const home = await mkdtemp(join(tmpdir(), 'hc-creator-verify-'));
  t.diagnostic(`临时 HC 配置：${home}`);
  const env = { ...existingEnv, HC_TERMINAL_ID: existingEnv.HC_TERMINAL_ID ?? 'test-id', XDG_CONFIG_HOME: home };
  const dir = templateDir(env);
  t.after(async () => {
    const entries = await readdir(dir).catch((error) => error.code === 'ENOENT' ? [] : Promise.reject(error));
    for (const name of entries.filter((name) => name === `${config.name}.md`)) await unlink(join(dir, name));
    for (const path of [dir, join(home, 'herdr-core'), home]) {
      await rmdir(path).catch((error) => { if (error.code !== 'ENOENT') throw error; });
    }
    await assert.rejects(access(home), { code: 'ENOENT' });
  });
  const created = await createTemplate(config, { dir, write: true });
  assert.equal(created.status, 'created');
  return { file: created.file, env };
}

// Given 合法模板、空白会话标记或导出到非有效目录；When 尝试识别；Then 跳过且不执行 hc。
test('recognition skips outside HC and for exports', async (t) => {
  const { file, env } = await isolated(t);
  const call = () => assert.fail('unexpected hc CLI call');
  assert.equal((await verifyHc(file, { env: { ...env, HC_TERMINAL_ID: ' ' }, call })).reason, 'outside-hc');
  assert.equal((await verifyHc(file, { env: { ...env, XDG_CONFIG_HOME: join(env.XDG_CONFIG_HOME, 'other') }, call })).reason, 'not-in-local-template-dir');
});

// Given hc 返回多种状态和 JSON 内容；When 验证识别；Then 仅接受一次准确匹配，不能只靠退出码。
test('recognition checks JSON and errors without launching', async (t) => {
  const { file, env } = await isolated(t);
  const matching = { name: config.name, command: config.command, path: file };
  for (const [result, expected] of [
    [{ code: 0, stdout: JSON.stringify({ templates: [matching] }) }, 'template-listed'],
    [{ code: 0, stdout: '{"templates":[]}' }, 'template-not-uniquely-listed'],
    [{ code: 0, stdout: JSON.stringify({ templates: [matching, matching] }) }, 'template-not-uniquely-listed'],
    [{ code: 0, stdout: JSON.stringify({ templates: [{ ...matching, path: `${file}.old` }] }) }, 'different-listed-file'],
    [{ code: 0, stdout: JSON.stringify({ templates: [{ ...matching, command: 'different-agent' }] }) }, 'different-listed-command'],
    [{ code: 0, stdout: JSON.stringify({ templates: [{ ...matching, error: 'parse failed' }] }) }, 'listed-template-unusable'],
    [{ code: 0, stdout: 'unparseable' }, 'unrecognized-hc-output'],
    [{ code: null, stdout: '', error: 'ENOENT' }, 'hc-command-failed'],
    [{ code: 2, stdout: JSON.stringify({ templates: [matching] }) }, 'hc-command-failed'],
  ]) {
    const actual = await verifyHc(file, { env, call: (argv) => {
      assert.deepEqual(argv, ['templates', '--json']);
      return result;
    } });
    assert.equal(actual.reason, expected);
    assert.equal(actual.exitCode, expected === 'template-listed' ? 0 : 4);
  }
});

// Given 已授权在实际模板目录放一个临时文件；When 真实 Core 列出模板；Then 识别随机夹具，删除后不再列出；全程不启动终端。
test('real HC recognizes and forgets a temporary fixture without launching it', {
  skip: process.env.HC_TEMPLATE_CREATOR_LIVE !== '1' || !inHc(),
}, async (t) => {
  const name = `hc-check-${randomBytes(8).toString('hex')}`;
  const dir = templateDir();
  assert.ok(dir, '无法定位实际模板目录');
  const file = join(dir, `${name}.md`);
  t.diagnostic(`临时注册夹具：${file}`);
  // 只允许在已存在的目录创建这一份文件，且绝不覆盖。
  const handle = await open(file, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(renderTemplate({ ...config, name, description: name }));
    } finally {
      await handle.close();
    }
    const result = await verifyHc(file);
    assert.equal(result.status, 'passed', JSON.stringify(result));
    assert.equal(result.name, name);
  } finally {
    await unlink(file);
    await assert.rejects(access(file), { code: 'ENOENT' });
    const listed = hcCall(['templates', '--json']);
    assert.equal(listed.code, 0);
    assert.ok(!JSON.parse(listed.stdout).templates.some((entry) => entry.name === name));
  }
});
