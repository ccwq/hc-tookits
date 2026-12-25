---
name: hc-helper
description: 加载 Herdr 会话规约（`--readme`），或操作 Herdr Core（hc）终端、后台任务、Agent 派发与通信、运行时模板路由、模板创建与验证、远端机器，以及 herdr-app 的窗口、Space、Tab、布局和 Mod。宿主门禁要求加载规约、用户明确要求这些 Herdr 操作或使用 Skill 路由参数时使用；也可手动调用。普通短命令、一般代码任务和未限定工具的普通委派不用此 Skill。
compatibility: Node.js 22+；HC 识别需要 Herdr 会话和 hc CLI。实际启动另需目标 Agent CLI。
argument-hint: "[--readme] [-pe|--probe-env] [--query-tpl <query>] [--verify-tpl <template>] [--create-tpl <description>] [--router-tpl <prompt>]"
metadata:
  version: "1.4.0"
---

# Herdr 操作与模板路由

`hc` 是 herdr-core 的 CLI，不是旧版终端复用器 `herdr`。`herdr-app` 负责窗口。此 Skill 保留单一入口，按子路由加载所需规则，不复制 `hc --skill` 的版本化手册。

## 1. 子路由入口

**`--readme` 先于操作路由处理。** 只接受单独的 `--readme`，不接受其它路由或任务参数。按宿主门禁判断 `HC_TERMINAL_ID` 去掉首尾空白后是否非空；空则禁用 Herdr。非空时读取 [Herdr 会话规约](references/readme.md) 和当前分支所需的引用，再回到原任务。这条路由到此结束：不调用 `hc` 或 `herdr-app`、不运行模型发现、不启动或清理会话；后续实际操作另走原有环境检查和授权。读不到必要规约时按宿主规则降级。

`-pe` / `--probe-env`、`-qt` / `--query-tpl`、`-vt` / `--verify-tpl`、`-ct` / `--create-tpl`、`-r` / `--router-tpl` 都是 **`hc-helper` 的 Skill 路由参数**，不是 `hc` 或目标 Agent CLI 的参数。参数性质、输入槽位、只读/写入/派发边界、互斥和 `--` 规则以根 `README.md` 的[「参数速查」](../../README.md#参数速查hc-helper)为单一来源；本正文不重复列参数。只解析调用开头的一个主路由选项；一次只接受一个主路由选项，多个同时出现时报用法错误，不静默覆盖；未知选项报用法，不转发给 `hc`。

**子路由索引**（按路由参数进入对应流程）：

- 无主路由选项、仅有裸 `<prompt>` 时：将其视为自然语言任务，按上下文推断意图，选入下述现有子路由之一或普通 Herdr 操作；例如“执行搜索”按模板选型/派发处理，“创建模板解决这个问题”进入 `-ct` 的收集需求与创建流程。显式主路由选项优先；推断有歧义，或可能进入写入、派发但无法确认时，先交互提问确认，不猜后执行；推断只选路由，不新增路由类型，不弱化任何既有门禁、确认流程与授权要求。
- 无路由参数且无提示词：按 §2 验证并执行 `hc --skill` 的普通 Herdr 操作；窗口、Space、Tab、布局和 Mod 先执行 `herdr-app --skill`。
- `-pe/--probe-env`：按 §2 逐项执行，只报告；不继续操作。
- `-qt/--query-tpl`：读取 [运行时模板选型](references/template-selection.md)，只读选型。
- `-vt/--verify-tpl`：读取 [验证规则](references/validation-rules.md)，只做静态 / HC 核验，实际启动默认跳过。
- `-ct/--create-tpl`：进入 §4 模板创建与验证；必须走确认门禁。
- `-r/--router-tpl`：读取 [运行时模板选型](references/template-selection.md)，按 §3 路由派发。

普通短命令、一般代码任务和未限定工具的普通委派不触发模板路由；明确 Agent 派发仍自动进入 `-r` 等价流程。

## 2. 验证环境与读取手册

1. 先查 `HC_TERMINAL_ID` 去掉首尾空白后是否非空，再按宿主和项目规约验证 CLI、Core 及当前会话。非空不等于有效；项目要求核对当前终端时，终端未找到就停止。`hc-tookits` 以仓库根目录的 `wiki/environment-detection.md` 和宿主会话规则为准。
2. 会话外若宿主或项目禁止使用 Herdr，不执行相关命令。只有明确允许会话外使用时，才在本会话问用户一次是否使用 `hc`。询问或确认使用不等于授权启动、重启 Core，也不扩大远端或写入权限。
3. 环境通过后，在实际操作前原样运行 `hc --skill`，以本机输出为当前版本的操作依据。读不到就报告原因，停止操作；具体参数按已安装版本的 `hc <command> --help` 核对。

## 3. 模板路由派发

明确派发 Agent 时，先走[运行时模板选型](references/template-selection.md)，再派发：

1. 查询并核实**目标 Core** 当前识别的模板。
2. 有唯一恰当模板时直接使用它；模板正文与路由提示合并为首条任务，按 `hc run --bg ... <template> "<提示词>"` 的官方位置参数启动。`-r/--router-tpl` 只决定本 Skill 走模板路由，不原样转发给 `hc run`。
3. 有多个候选时，列出名称、职责、入口和关键差异，询问用户选择；选择前不启动。
4. 没有恰当候选时，说明没有已核实的合适模板并询问使用哪个。用户未指定现有模板时，询问是否进入本 Skill 的模板创建子路由或由用户提供 CLI；不擅自替换模板，不擅自手工拼命令。
5. 模板入口、模型、权限、工作目录和任务范围均核对通过后再启动。模板不扩大用户授权；高风险或外部写入仍需相应授权。

除模板选型确实已经核实且任务明确授权外，不以“命令已执行”代替派发验收。首条任务直接放入 `hc run`，不要用第二条 `hc send` 补发。按手册用 `hc wait` 等事件，不用 `sleep` 轮询。只清理本任务创建且成果已验收的终端；停止或重启用户的 Core 需要明确授权。

## 4. 模板创建与验证

模板创建子路由保留原有四道门：**整理 → 预览 → 确认后创建 → 分级验证**。

1. **整理。** 接受已有命令、结构化配置、自然语言人设或组合资料。保留命令、模型、思考强度与参数；把角色、职责、权限和输出要求放入正文。`command` 首个可执行命令必须是与平台无关的短命令（如 `claude`、`codex`、`pi`），不得使用绝对路径、相对路径、`~/`、`$HOME` 或 `.exe` / `.cmd` / `.bat` / `.ps1` / `.com` 后缀；需要绝对路径时先向用户说明不可移植并改用短命令，除非用户明确确认要使用例外，才在创建时加 `--allow-nonportable-command`（预览与结果标 warning）。CLI、模型、角色或权限有阻塞项时，只问一个当前阻塞问题，等答复，不带猜测渲染模板。对用户指定的 CLI 选项，先读 `references/cli-arguments.md` 核对。
2. **预览。** 用 `scripts/create-template.mjs --config -` 或配置文件预览，不加 `--write`。展示名称、描述、目标路径、完整非敏感命令、模型/思考强度、其他参数、人设、工作规则、权限、输出要求、默认值和未决项。发现凭据时改用变量引用并请用户核对，不回显值。没有明确确认，不写模板。
3. **创建。** 得到确认后，使用本 Skill `scripts/` 下的生成器，以 `--write --out-dir <已确认目录>` 写入。同名文件先只读检查；只有取得针对该文件的覆盖授权才使用 `--overwrite`，并报告备份路径。优先使用 stdin，登记并清理临时配置。**不得手工拼写或直接写入模板文件；所有头部字段必须由生成器的白名单产生。**
4. **验证。** 先用 `scripts/validate-template.mjs --file <生成文件>` 做静态检查（非便携 `command` 一律失败），再用 `scripts/verify-hc.mjs --file <生成文件>` 检查 HC 识别。**生成文件必须再次通过 `scripts/validate-template.mjs`，不得把预览成功当作格式通过；仓库模板通过 `sync-templete --write` 导出时还会再次拒绝非法模板。** `HC_TERMINAL_ID` 缺失或空白时不调用 HC；仓库导出目录不等于 Core 安装目录。实际启动是独立授权步骤，按 `references/validation-rules.md` 检查送达、结果并清理自己启动的实例。
5. **交付。** 分开报告文件创建、静态验证、HC 识别和实际运行四项结果；只有存在相应证据才报告通过。测试可运行 `node scripts/fixture-test.mjs` 和 `node --test tests/*.test.mjs`。

详细字段、交互、环境和验证规则分别见 `references/template-spec.md`、`references/interaction-guide.md`、`references/cli-arguments.md`、`references/validation-rules.md`。运行脚本时使用本 Skill 目录的绝对路径。
