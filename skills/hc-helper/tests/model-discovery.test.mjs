import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { discoverModels } from '../scripts/discover-models.mjs';

const script = fileURLToPath(new URL('../scripts/discover-models.mjs', import.meta.url));
const agent = (frontmatter) => `---\n${frontmatter}\n---\n正文里的 model: 不参与发现。\n`;
const cli = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

async function fixture(t, { agents = {}, policy } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'hc-model-discovery-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  t.diagnostic(`临时模型配置：${root}`);
  const agentsDir = join(root, 'agents dir');
  const claudeMd = join(root, 'CLAUDE.md');
  if (agents !== null) {
    await mkdir(agentsDir);
    for (const [file, text] of Object.entries(agents)) await writeFile(join(agentsDir, file), text);
  }
  if (policy !== undefined) await writeFile(claudeMd, policy);
  return { agentsDir, claudeMd };
}

// Given CRLF/BOM 的两份配置、带引号模型和相同模型的不同 Worker；When 发现模型；Then 按名称匹配、分别保留并标示暂停。
test('matches configured workers and preserves literal model IDs', async (t) => {
  const input = await fixture(t, {
    agents: {
      'implementation.md': '﻿' + agent('name: builder\nmodel: "local-model[1M]" # comment\ndescription: "工程实施"').replaceAll('\n', '\r\n'),
      'review.md': agent("name: reviewer\nmodel: 'local-model[1M]'\ndescription: 审查"),
    },
    policy: '﻿# 调度\r\n- `reviewer` → 不读取\r\n## Worker定义\r\n- `builder` → 写代码、跑测试\r\n  // - `reviewer` → 只读复核\r\n',
  });
  const result = await discoverModels(input);
  assert.equal(result.status, 'ok');
  assert.deepEqual(result.workers.map(({ name, model, paused, assignable, capabilities }) => ({ name, model, paused, assignable, capabilities })), [
    { name: 'builder', model: 'local-model[1M]', paused: false, assignable: true, capabilities: '写代码、跑测试' },
    { name: 'reviewer', model: 'local-model[1M]', paused: true, assignable: true, capabilities: '只读复核' },
  ]);
  assert.equal(result.workers[0].source.workerDefinition, input.claudeMd);
  assert.deepEqual(result.workers[0].source.agents, [join(input.agentsDir, 'implementation.md')]);
});

// Given inherit、缺模型、YAML 空值及作用域外的定义；When 列出 Worker；Then 不把默认模型或外部描述当作可派发配置。
test('reports non-assignable models and unknown activation', async (t) => {
  const result = await discoverModels(await fixture(t, {
    agents: {
      'auto.md': agent('name: auto\nmodel: inherit'),
      'default.md': agent('name: default\ndescription: >-\n  低成本\n  通用执行'),
      'none.md': agent('name: none\nmodel: null # no model'),
    },
    policy: '## Worker 定义\n- `auto` → 自动\n```md\n- `default` → 围栏中不是定义\n```\n## 其他章节\n- `none` → 章外不是定义\n',
  }));
  assert.deepEqual(result.workers.map(({ model, paused, assignable }) => [model, paused, assignable]), [
    [null, false, false], [null, null, false], [null, null, false],
  ]);
  assert.equal(result.workers[1].capabilities, '低成本 通用执行');
});

// Given 重复 Agent 名、冲突的 Worker 定义和无效文件；When 枚举候选；Then 报告歧义，不把它们当作已启用的可派发模型。
test('does not choose between duplicate definitions or agent files', async (t) => {
  const result = await discoverModels(await fixture(t, {
    agents: {
      'a.md': agent('name: same\nmodel: sonnet'),
      'b.md': agent('name: same\nmodel: opus'),
      'c.md': agent('name: conflict\nmodel: haiku'),
      'invalid.md': 'name: no-frontmatter',
    },
    policy: '## Worker定义\n- `same` → 工作\n- `conflict` → 工作\n// - `conflict` → 暂停\n',
  }));
  assert.equal(result.status, 'degraded');
  assert.deepEqual(result.workers.map(({ name, paused, assignable }) => [name, paused, assignable]), [
    ['conflict', null, true], ['same', null, false],
  ]);
  assert.deepEqual(result.warnings.map(({ code }) => code).sort(), [
    'agent-frontmatter-invalid', 'agent-name-ambiguous', 'worker-definition-ambiguous',
  ]);
});

// Given 一份或两份配置来源缺失；When 查询；Then 单源降级且不猜启用状态，两源不可读返回失败与退出码 1。
test('distinguishes partial and total source loss', async (t) => {
  const agentOnly = await fixture(t, { agents: { 'review.md': agent('name: reviewer\nmodel: sonnet\ndescription: 审查') } });
  const partial = await discoverModels(agentOnly);
  assert.equal(partial.exitCode, 0);
  assert.equal(partial.status, 'degraded');
  assert.equal(partial.workers[0].paused, null);
  assert.equal(partial.workers[0].capabilities, '审查');
  const policyOnly = await fixture(t, { agents: null, policy: '## Worker定义\n- `reviewer` → 审查\n' });
  const policyResult = await discoverModels(policyOnly);
  assert.equal(policyResult.exitCode, 0);
  assert.deepEqual(policyResult.workers, []);
  const absent = await fixture(t, { agents: null });
  const run = cli('--agents-dir', absent.agentsDir, '--claude-md', absent.claudeMd);
  assert.equal(run.status, 1);
  assert.equal(JSON.parse(run.stdout).status, 'failed');
});

// Given 可覆盖的配置路径与 --worker；When 执行 CLI；Then 默认输出 JSON 并精确筛选，查不到时不返还其它模型。
test('CLI filters exact worker names and supports path overrides', async (t) => {
  const { agentsDir, claudeMd } = await fixture(t, { agents: {
    'a.md': agent('name: reviewer\nmodel: opus'),
    'b.md': agent('name: reviewer-fast\nmodel: haiku'),
  } });
  const flags = ['--agents-dir', agentsDir, '--claude-md', claudeMd, '--worker'];
  const selected = cli(...flags, 'reviewer');
  assert.equal(selected.status, 0);
  assert.deepEqual(JSON.parse(selected.stdout).workers.map(({ name }) => name), ['reviewer']);
  const missing = JSON.parse(cli(...flags, 'review').stdout);
  assert.deepEqual(missing.workers, []);
  assert.ok(missing.warnings.some(({ code }) => code === 'worker-not-found'));
});

// Given 帮助、缺参和未知选项；When 执行 CLI；Then 帮助退出 0，错误退出 2，不发起 Herdr 操作。
test('CLI help and argument errors have stable exit codes', () => {
  const help = cli('--help');
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--agents-dir/);
  for (const flags of [['--worker'], ['--worker', ' '], ['--unexpected']]) {
    const invalid = cli(...flags);
    assert.equal(invalid.status, 2);
    assert.equal(JSON.parse(invalid.stdout).status, 'failed');
  }
});
