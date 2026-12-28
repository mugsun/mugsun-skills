# 更新日志

本文件记录 `mugsun-skills` 的公开版本变更，遵循 Keep a Changelog 约定。

## [Unreleased]

### 变更

- 升级 `mugsun-doc` 技能为官网与文档站双轨同步及提交驱动防漂移规范
  - 移除「不适用于官网首页」盲区，新增官网写法与文档站写法对照表
  - 增加 `check-upstream-sync.py` 扫描、截图重拍目视核验与基线更新步骤
  - 修正 `check-changelog.py <base_sha>` 参数并补齐 `check-workflows` 门禁

## [1.0.0] - 2026-12-26

### 新增

- 发布 11 套公开 Agent Skills，覆盖 mugsun 全流程研发规范：
  - 规划与契约：`mugsun-plan`、`mugsun-spec`、`mugsun-roadmap`
  - 设计与数据：`mugsun-design`、`mugsun-db`（六方言同号迁移与保留字守卫）
  - 质量与排错：`mugsun-tdd`、`mugsun-debug`、`mugsun-patrol`（附巡检脚本）
  - 文档与交付：`mugsun-doc`、`mugsun-audit`、`mugsun-commit`
- 补齐 `CONTRIBUTING.md`、`SECURITY.md` 与中英文 `README` 文档。
- 提供 GitHub Actions CI：gitleaks 密钥扫描、markdown 链接检查与技能结构校验。
