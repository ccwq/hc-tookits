import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const readRoot = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const helper = read('../SKILL.md');
const selection = read('../references/template-selection.md');
const readme = readRoot('README.md');

// Given 会话变量纯空白或地址未确认；When 检查操作指令顺序；Then 环境门禁在原样读取 hc 手册之前。
test('environment gates the native manual and operations', () => {
  const gate = helper.indexOf('## 2. 验证环境');
  const manual = helper.indexOf('## 3. 模板路由派发');
  const route = helper.indexOf('## 4. 模板创建与验证');
  assert.ok(gate >= 0 && gate < manual && manual < route);
  const policy = helper.slice(gate, manual);
  assert.match(policy, /`HC_TERMINAL_ID` 去掉首尾空白/);
  assert.match(policy, /终端未找到就停止/);
  assert.match(policy, /只有明确允许会话外使用时，才在本会话问用户一次/);
  assert.match(policy, /原样运行 `hc --skill`/);
});

// Given 用户通过 -r 或 --router-tpl 交付提示词；When 进入 helper；Then 参数只切换模板路由，不伪装成 hc run 参数。
test('router-tpl arguments select the dispatch route', () => {
  const rootStart = readme.indexOf('## 参数速查（`hc-helper`）');
  const rootEnd = readme.indexOf('\n## 快速开始', rootStart);
  const params = readme.slice(rootStart, rootEnd);
  assert.match(params, /`-r` \/ `--router-tpl`/);
  assert.match(params, /`-pe` \/ `--probe-env`/);
  assert.match(params, /`-qt` \/ `--query-tpl`/);
  assert.match(params, /`-vt` \/ `--verify-tpl`/);
  assert.match(params, /`-ct` \/ `--create-tpl`/);
  assert.match(params, /不转发给 `hc run`/);
  assert.match(helper, /`-r\/--router-tpl` 只决定本 Skill 走模板路由，不原样转发给 `hc run`/);
  assert.match(helper, /参数性质、输入槽位、只读\/写入\/派发边界/);
  assert.match(helper, /根 `README\.md` 的\[「参数速查」\]/);
  assert.match(selection, /`-r` \/ `--router-tpl` 是 `hc-helper` 的路由参数/);
  assert.match(selection, /作为模板任务位置参数/);
});

// Given Agent 派发请求有唯一模板、多个模板或没有模板；When 执行选型；Then 分别直用、询问或进入创建子路由。
test('dispatch routes verified, ambiguous and missing templates', () => {
  assert.match(helper, /有唯一恰当模板时直接使用它/);
  assert.match(helper, /有多个候选时，列出名称、职责、入口和关键差异，询问用户选择/);
  assert.match(helper, /没有恰当候选时，说明没有已核实的合适模板并询问使用哪个/);
  assert.match(helper, /进入本 Skill 的模板创建子路由/);
  assert.match(selection, /不擅自替换，不把查询失败当成没有模板/);
});

// Given 根 README 参数速查与 Skill 正文；When 检查单一来源和 hint；Then 参数说明只在根 README 完整列出，hint 仅为合法槽位骨架。
test('argument semantics come from root README and hint stays a slot skeleton', () => {
  const root = readme.slice(readme.indexOf('## 参数速查（`hc-helper`）'), readme.indexOf('\n## 快速开始'));
  const hint = helper.match(/^argument-hint: "([^"]*)"$/m)?.[1];
  assert.equal(
    hint,
    '[--readme] [-pe|--probe-env] [--query-tpl <query>] [--verify-tpl <template>] [--create-tpl <description>] [--router-tpl <prompt>]',
  );
  assert.match(helper, /参数性质、输入槽位、只读\/写入\/派发边界、互斥和 `--` 规则以根 `README\.md`/);
  assert.doesNotMatch(helper, /\| 参数 \| 性质 \| 输入槽位 \|/);
  assert.match(root, /只解析调用开头的一个主路由选项/);
  assert.match(root, /`--` 终止选项解析/);
  assert.match(root, /未知选项报用法错误，不默认透传/);
  assert.match(root, /`-pe` \/ `-qt` \/ `-vt` 只报告或查询，不写入、不派发/);
  assert.match(root, /查询失败（`unknown`）不得当作没有模板（`none`）/);
});

// Given 用户裸传自然语言提示词或显式路由参数；When 进入 helper；Then 裸提示词按意图推断到现有子路由，歧义先问，显式参数优先且门禁不变。
test('bare prompt is inferred into existing routes without weakening gates', () => {
  const root = readme.slice(readme.indexOf('## 参数速查（`hc-helper`）'), readme.indexOf('\n## 快速开始'));
  assert.match(root, /裸提示词（`<prompt>`）约定/);
  assert.match(root, /推断意图，选入现有五个子路由之一或普通 Herdr 操作/);
  assert.match(root, /显式主路由选项优先/);
  assert.match(root, /先用交互提问向用户确认，不猜后执行/);
  assert.match(root, /不弱化任何既有门禁、只读边界、确认流程与授权要求/);
  assert.match(helper, /无主路由选项、仅有裸 `<prompt>` 时/);
  assert.match(helper, /推断有歧义，或可能进入写入、派发但无法确认时，先交互提问确认/);
  assert.match(selection, /裸 `<prompt>` 推断为模板选型\/派发/);
});

// Given hc-helper 的 frontmatter；When 检查版本字段；Then version 写在 metadata 下且为语义化版本（agentskills 规范顶层不含 version）。
test('helper declares a semantic version under metadata', () => {
  const metaVersion = helper.match(/^metadata:\n\s+version: "?([^"\n]+)"?$/m)?.[1]?.trim();
  assert.match(metaVersion ?? '', /^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/);
});

// Given 项目校验清单；When 运行 validate-skill.mjs；Then hc-helper 的 argument-hint 按显式清单通过校验。
test('validate-skill enforces the argument-hint manifest', () => {
  assert.equal(existsSync(new URL('../../../scripts/validate-skill.mjs', import.meta.url)), true);
  const script = fileURLToPath(new URL('../../../scripts/validate-skill.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script, '--json'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, true);
  assert.ok(report.results.some((item) => item.skillName === 'hc-helper' && item.ok));
});

// Given 用户请求创建模板；When helper 进入创建子路由；Then 保留预览、确认、创建和分级验证门禁，并强制生成器与静态校验成为唯一写入路径。
test('template creation remains confirmed and separately verified', () => {
  assert.match(helper, /整理 → 预览 → 确认后创建 → 分级验证/);
  assert.match(helper, /没有明确确认，不写模板/);
  assert.match(helper, /`--write --out-dir <已确认目录>`/);
  assert.match(helper, /先用 `scripts\/validate-template\.mjs.*再用 `scripts\/verify-hc\.mjs/);
  assert.match(helper, /实际启动是独立授权步骤/);
  assert.match(helper, /不得手工拼写或直接写入模板文件/);
  assert.match(helper, /生成文件必须再次通过 `scripts\/validate-template\.mjs`/);
  assert.match(helper, /`sync-templete --write` 导出时还会再次拒绝非法模板/);
});

// Given 单独的 --readme；When 检查路由与分支资源；Then 它先于操作门禁处理，只加载打包内的规约和必要分支，不触发模型发现或命令。
test('readme loads bundled policies without taking an operation route', () => {
  const start = helper.indexOf('**`--readme` 先于操作路由处理。**');
  const end = helper.indexOf('\n\n', start);
  const route = helper.slice(start, end);
  assert.ok(start >= 0 && end > start && end < helper.indexOf('## 2. 验证环境'));
  assert.match(route, /只接受单独的 `--readme`/);
  assert.match(route, /`HC_TERMINAL_ID` 去掉首尾空白后是否非空/);
  assert.match(route, /不调用 `hc` 或 `herdr-app`、不运行模型发现/);
  assert.match(readme, /\| `--readme` \| 只读加载 \| 无，单独使用 \|/);
  const policy = read('../references/readme.md');
  for (const name of ['long-task', 'windows-claude-dispatch', 'remote-linux', 'machines']) {
    assert.ok(policy.includes(`(${name}.md)`));
    assert.ok(read(`../references/${name}.md`).trim());
  }
  assert.match(selection, /模板缺模型或与所选 Worker 不一致时先询问/);
  assert.equal(existsSync(new URL('../../hc-readme/', import.meta.url)), false);
});

// Given 合并后的 Skill 目录；When 检查资源；Then 旧的独立 Skill 目录不存在，模板创建脚本和配置参考集中在 helper。
test('helper owns the absorbed template creator resources', () => {
  assert.equal(existsSync(new URL('../../hc-tpl/', import.meta.url)), false);
  assert.equal(existsSync(new URL('../../hc-template-creator/', import.meta.url)), false);
  for (const path of [
    '../scripts/create-template.mjs',
    '../scripts/validate-template.mjs',
    '../scripts/verify-hc.mjs',
    '../references/template-spec.md',
    '../references/validation-rules.md',
  ]) assert.equal(existsSync(new URL(path, import.meta.url)), true, path);
});
