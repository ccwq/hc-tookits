# app/ — herdr-app 资产真源

> **本目录是 herdr-app 侧资产的唯一真源**，布局**镜像** herdr-app 家目录 `~/.config/herdr-app/`。
> 导出即整目录同步到家目录对应位置。

## 家目录结构（2026-12-16 实测）

```
~/.config/herdr-app/
├─ AGENTS.md            herdr-app 自带说明（非本仓库资产）
├─ herdr.d.ts           类型定义
├─ gpui-kit.d.ts        类型定义
├─ installed.json  keys.json  view.json  window.json
├─ shared.json  settings.json  seen.json
├─ layouts/             main.json  terminals.json  win98.json
├─ mods/<模块>/mod.json     模块定义（agents changes confirm files help machine-add menu …）
├─ data/<模块>/store.json   模块数据
├─ frame/<页面>/mod.json    页面框架
└─ telemetry/  update-notes*.md/json
```

**herdr-app 侧全是 JSON，没有 .toml**（旧版 herdr 的 `%APPDATA%\herdr\config.toml` 才是 TOML，那是另一个产品）。

## 本目录约定

- 子目录与家目录**同名同层**：`app/mods/<模块>/mod.json` → `~/.config/herdr-app/mods/<模块>/mod.json`。
- 只放**本仓库拥有**的资产。不拷贝家目录自带的 `AGENTS.md` / `*.d.ts` / `telemetry/`。
- `app/layouts/` 放自定义布局；`app/frame/` 放自定义页面。

## 导出

整目录同步到 `~/.config/herdr-app/`，带 `--dry-run` 与**逐文件覆盖确认**，覆盖前备份。

## 校验

`node ../scripts/validate-all.mjs` 会递归解析本目录所有 `.json`，任一解析失败即 FAIL。

## 当前状态

2026-12-16 建库时为空——尚未落任何 app 侧资产。首个资产落地时，同步补上本文件的「当前资产」表。
