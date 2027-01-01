---
name: mugsun-doc
description: Updates Mugsun docs when syncing the website, bilingual guides or screenshots. 维护官网首页、演示指南和中英文技术文档，核对上游基线。不用于渠道文章或发布稿。
license: MIT
compatibility: Mugsun Docs checkout with Node.js 22, pnpm 11 and Python 3.11+. Screenshots use Playwright and Chromium.
metadata:
  author: mugsun
  version: "2.0.0"
  group: engineering
---

# 官网页面与双语文档

`mugsun-docs` 发布到 `mugsun.com`。禁止修改或发布归档仓 `mugsun-site`，不得恢复 CNAME、绑定域名或覆盖生产站。独立博客与渠道稿交 `mugsun-article`。

- 官网与演示指南使用 `index.md`、`demo.md` 及其 `en/` 同名页。区分指南与独立的 `/demo/` H5。
- 技术文档覆盖 `guide/`、`pc/`、`boot/`、`cloud/`、`app/`、`start/`、`track/`、`core/`、`uniappx/`。对照源码核实默认值、限制和验证方式。
- 组件演示以 `mugsun-uniappx-ui` 为准，埋点查 `mugsun-track`。基线未覆盖的 `mugsun-uniappx-sdk` 原生插件单独核对。

## 同步与验收

1. 读本仓 AGENTS.md、docs/STYLE.md 与来源提交。按[同步与验收](references/sync-and-qa-gates.md)核对旧基线与上游 main，列出受影响的中英页面、导航、示例和截图。缺仓注明缺口，保留原基线。
2. 同步双语内容与示例。先跑 `node scripts/capture-screenshots.mjs --dry-run`，逐项对账请求、清单、可拍与保护 ID。漏项未解释前停止实拍，实拍后逐张复查。
3. 提交前检查构建、工作树和暂存区的日志新增行。逐仓核准后更新基线，再独立复核。获授权时文档、截图与对应基线同提交。
4. 提交后、推送前运行 `python3 scripts/check-changelog.py "${BASE_SHA}"`。它只比到 HEAD。仅在获准且上游已合入后推送。
5. 交付页面清单、来源、截图结果与跳过原因。分别报告基线、构建、远端 CI 和生产部署状态。
