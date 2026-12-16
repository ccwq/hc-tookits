import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkConfig, renderTemplate, validName } from '../scripts/config-schema.mjs';
import { parseTemplate, validateFile } from '../scripts/validate-template.mjs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const config = { name: 'reviewer', command: 'claude', body: '审查并报告。' };

// Given 合法 Claude/Codex 夹具；When 渲染再解析；Then 保留命令、正文和可选 HC 字段。
test('Claude and Codex fixture round trip', async () => {
  for (const name of ['claude', 'codex']) {
    const input = JSON.parse(await readFile(new URL(`../fixtures/valid/${name}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(checkConfig(input), []);
    const result = parseTemplate(renderTemplate(input), input.name);
    assert.deepEqual(result.errors, []);
    assert.equal(result.config.command, input.command);
    assert.equal(result.config.body.trimEnd(), input.body.replace(/\r\n/g, '\n'));
    if (name === 'codex') {
      assert.equal(renderTemplate(input), await readFile(new URL('../fixtures/expected/codex-reviewer.md', import.meta.url), 'utf8'));
      assert.equal(result.config.paste_gap_ms, 150);
    }
  }
});

// Given 有疑点的名称、字段、控制字符或缺内容；When 校验配置；Then 给出失败而不是渲染。
test('reject invalid config fields', () => {
  for (const name of ['../escape', 'x/y', 'CON', 'aux', 'a'.repeat(33), 'X', 'a\n']) assert.equal(validName(name), false);
  for (const patch of [{ body: ' ' }, { command: '' }, { command: 'claude\r\n---' }, { command: '#' },
    { ready: 'unknown' }, { paste_gap_ms: -2 }, { paste_gap_ms: 1.1 }, { model: 'in-wrong-layer' }]) {
    assert.notEqual(checkConfig({ ...config, ...patch }).length, 0, JSON.stringify(patch));
  }
});

// Given 输入含合成凭据或环境变量引用；When 校验；Then 拒绝字面量且不回显，接受有效引用。
test('reject likely secrets without leaking them', () => {
  const fake = 'not-a-real-credential';
  for (const patch of [{ command: `TOOL_API_KEY=${fake} claude` }, { body: `auth_token: ${fake}` }, { command: `agent --token ${fake}` },
    { command: "API_KEY='$MY_KEY' agent" }]) {
    const errors = checkConfig({ ...config, ...patch });
    assert.ok(errors.some((message) => message.includes('明文凭据')));
    assert.ok(!errors.join().includes(fake));
  }
  assert.deepEqual(checkConfig({ ...config, command: 'API_KEY="$MY_KEY" claude' }), []);
  assert.deepEqual(checkConfig({ ...config, command: 'agent --token="${MY_KEY}"' }), []);
});

// Given 头部含命令冒号、正文分隔符或重复字段；When 解析；Then 保留合法冒号和正文，只拒绝格式错误。
test('parse literal text, body separators, duplicate fields and bad fixture', async () => {
  const command = 'agent --profile "a:b"';
  assert.equal(parseTemplate(renderTemplate({ ...config, command }), config.name).config.command, command);
  assert.deepEqual(parseTemplate('---\r\ncommand: claude\r\n---\r\n正文\r\n---\r\n', config.name).errors, []);
  assert.ok(parseTemplate('---\ncommand: a\ncommand: b\n---\n正文', config.name).errors.some((value) => value.includes('重复')));
  assert.ok(parseTemplate('---\ncommand: a\n无结束线', config.name).errors.length);
  const bad = fileURLToPath(new URL('../fixtures/invalid/broken.md', import.meta.url));
  const { errors } = await validateFile(bad);
  assert.equal(errors.length, 2);
  assert.ok(errors.some((value) => value.includes('command')));
});
