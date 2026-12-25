# Herdr Template 格式和配置

目标契约：[Herdr Core v0.1.23 · Agent templates](https://github.com/herdrdev/herdr-core/blob/v0.1.23/docs/templates.md)。名为 `reviewer.md` 的文件注册为 `reviewer`。两条 `---` 之间是逐行的 `key: value`，不是 YAML；只在第一个冒号切分。后面的 Markdown 是角色指令。Herdr 启动时把本次任务附在正文之后。

## 给生成器的 JSON

```json
{
  "name": "doc-reviewer",
  "description": "只读文档审查",
  "command": "claude",
  "body": "审查指定文档。只读，不改文件。用中文给出问题、路径和行号。"
}
```

- `name`、`command`、`body` 必填。`name` 只用于文件名。为便于跨平台使用，本工具限制名称为 1–32 位小写字母、数字、`_`、`-`，以字母或数字开头，并排除 Windows 保留名。
- `description`、`ready`、`submit`、`stop`、`paste_gap_ms` 可省略。`ready` 仅接受 `quiet`；默认等待 Agent 的 OSC 状态，使用默认时不写此字段。`submit` 和 `stop` 是 HC 按键序列；先查目标版本 `hc keys --help`。`paste_gap_ms` 是非负整数。
- 头部值是单行字面量，不添加 YAML 外层引号或字段注释。`command` 内原有的 shell 引号保留。对 HC 会忽略的未知字段和重复字段，本工具主动报错，避免拼错后无声失效。
- `command` 必须以可移植短命令开头（如 `claude`、`codex`、`pi`），不能含绝对/相对路径、`~/`、`$HOME` 或 `.exe` / `.cmd` / `.bat` / `.ps1` / `.com` 后缀；静态校验与仓库导出一律拒绝。只有 `create-template.mjs --allow-nonportable-command` 可在用户明确确认例外时放宽并输出 warning。
- 模型、思考强度、权限选项等属于 CLI：经核对后放进 `command`。用户明确要求使用本机 Worker 模型时，按 [Worker 模型发现](model-discovery.md) 取值并核对目标环境；一般模板创建不自动选择本机模型。正文通过 `body` 传入，可保留多行 Markdown。禁止混入明文凭据；工具只兜底识别常见写法，不能代替审阅。

## 目录与写入

`XDG_CONFIG_HOME` 非空时使用其 `herdr-core/templates` 子目录；否则 Linux/macOS 用 `~/.config/herdr-core/templates`，Windows 用 `%APPDATA%\herdr-core\templates`。传入 `--out-dir` 可以导出到其他目录，导出不会注册模板。`detect-environment.mjs` 输出候选路径，不创建目录。

`create-template.mjs --config` 接收 JSON 文件路径或 `-`（标准输入），默认打印预览。`--write` 必须同时指定 `--out-dir`。新增以禁止覆盖的方式发布；文件系统不支持硬链接时报告失败，不改用会覆盖的操作。明确授权的覆盖用 `--write --overwrite`，先备份为同目录的 `.bak` 文件。已有模板或备份可能含敏感值，检查时不要回显原文或分享文件。
