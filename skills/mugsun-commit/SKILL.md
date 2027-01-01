---
name: mugsun-commit
description: Prepares Mugsun Git commits when staging changes, updating CHANGELOG or pushing a branch. 编写提交信息，按授权本地提交或推送远端。不处理合并评审。
license: MIT
compatibility: Git and project checks. Remote CI verification can use gh or the hosting platform.
metadata:
  author: mugsun
  version: "2.0.0"
  group: engineering
---

# Mugsun 提交与推送

先区分拟提交信息、本地提交、推送分支和合入发布。只执行用户授权的动作。仅要求拟稿时返回建议文本后停止。

只读 diff 或 PR 评审用 `mugsun-audit`。仓库健康检查用 `mugsun-patrol`。不改写已发布历史或已发布数据库迁移。

## 执行

1. 核对仓库、分支、工作区和暂存差异。保护已有修改，按请求范围选择文件，保留必要的依赖锁定更新，排除日志及私有配置。
2. 按[提交与发布检查](references/publishing.md)确认目标仓的评审要求、变更日志、测试和迁移规则。敏感改动补齐独立审查。数据库变更按 `mugsun-db` 核对。主库 `V` 迁移在六个方言目录同号同名，埋点库 `T` 迁移在 PG、MySQL 两个目录同号同名。两组版本号独立。
3. 一次提交一个主题。运行适用门禁，核对最终暂存内容，使用项目规定的提交格式。不得跳过钩子。
4. 仅在请求本地提交时创建提交并记录修订。需要推送时单独核实授权、远端和分支策略，确认同一修订的审查及必需检查。
5. 推送分支不自动合入默认分支、发布版本或删除远端分支。不强推，不以缺少 CI 记录作为通过依据。

交付时说明已执行的动作、提交信息、实际修订、验证结果、变更日志和推送状态。明确尚待授权、审查或 CI 的部分。
