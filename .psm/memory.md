<!-- <psm-store version="1" next_id="0002" group_dimension="" /> -->
<!-- <psm id="0001" type="fact" status="active" positive="0" negative="0" created_at="2026-12-24T07:54:06Z" last_scored_at="" /> -->
Agent Skills 规范（agentskills.io）SKILL.md frontmatter 顶层仅 name/description/license/compatibility/metadata/allowed-tools 六字段；version 非规范字段，应写 metadata.version（string→string 映射），顶层 version 在 claude.ai/Skills API 打包硬报错、Claude Code 静默忽略、skills-ref 校验器报 unexpected fields。

