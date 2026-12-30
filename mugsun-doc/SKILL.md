---
name: mugsun-doc
description: 修改或新增 mugsun 官网首页（index.md / demo.md）与文档站 mugsun.com 的页面，中英文同步更新。任何代码改动进 main 后都要同步官网与文档站；当用户说「更新文档」「补一页文档」「文档站」「官网首页」「同步英文文档」时也使用。
---

# mugsun-doc：官网与文档站同步

## 触发词

更新文档、补文档、文档站、官网首页、docs.mugsun.com、mugsun.com、英文文档、同步文档、update docs。

## 必问参数

1. 改动来源：对应哪个仓库的哪次改动（提交 SHA 或分支）。
2. 影响范围：新功能、行为变化、配置改名、接口变化，还是只是纠错。
3. 页面位置：官网首页 / demo 页、改哪一页，或新页面放在哪个章节下。

## 官网写法 vs 文档站写法

| 维度 | 官网（`index.md` / `en/index.md` / `demo.md` / `en/demo.md`） | 技术文档（`guide/`、`pc/`、`boot/`、`app/`、`start/`、`track/`、`core/`、`uniappx/`） |
| --- | --- | --- |
| 目标 | 5 秒看清差异，60 秒跑通验证 | 查证与执行，与 `main` 源码逐字对齐 |
| 语气 | 实证先行（Proof-first），克制有力，只亮可核验数据 | 零修辞、零营销形容词，事实/默认值/限制条件直写 |
| 排版 | 按视觉块短句组织，中英文 YAML 列表长度 1:1 | ZH 每段/列表项单行、可见字符 ≤80（`check-doc-width.py`） |
| 代码/路径 | 只放入口级符号与一键命令（如 `authStage.ts`、`up -d`） | 核对真实类名、路径、环境变量、默认端口与 SQL 行为 |
| 截图 | `1440×900 @2x`（`2880×1800`，16:10）亮暗成对 | 随功能页重拍，故障/空态图独立标记防覆盖 |

## 默认值

- 中文和英文页面在同一次提交里一起改，不留单边。
- 文风：短句、说事实，不写空泛的形容词，不写「里程碑」「全面升级」之类的话。
- 配置项、类名、命令都写成代码格式，并和代码里的实际名字一致。
- 截图只在文字说不清时才加；重拍后必须人工目视核验无报错弹窗与加载态。
- 中文文档每段不超过 80 字，不硬换行，不用加粗的小标签。
- 直接在 main 上提交，不开 PR。
- 文档改动 CI 绿即可进 main；安全相关文档除外，须先通过安全审查。
- 对应代码进 main 之后才推文档。
- 只用普通推送，禁止 force、rebase、`--no-verify`；main 已前移时先 `git merge origin/main` 再推。

## 不适用于

- 各仓库自己的 README、CHANGELOG、AGENTS.md（用 mugsun-commit 或直接改该仓）。
- 没有对应代码依据的「规划中」功能：不要写成已有功能。

## 步骤

0. 先用 `python3 scripts/check-upstream-sync.py --json --require-all` 扫描旧基线。按 `scripts/sync-baseline.json` 的 `repos` 全集，逐仓记录 `lastSyncedSha` 到当前 HEAD 的差异和待核准的完整 SHA，列出受影响的中英文页面、官网分区与截图 ID。缺仓、报告不全、`git.warnings` 或 `git.errors` 非空时先排查并重跑，跳过项不能视为已同步。
1. 读改动对应的代码或提交，列出用户可见的变化。
2. 在文档站源码里找到相关页面（中文页和英文页各一份），没有就按章节结构新建两份。
3. 先改中文，再按中文改英文；两边的标题、小节、代码块、配置表与首页 YAML 列表长度一一对应。
4. 每个配置项、类名、命令都回到代码里核对一遍名字和默认值。
5. 如涉及界面或截图变更，按 `scripts/screenshots.manifest.json` 分类执行 `node scripts/capture-screenshots.mjs --only <ids>`（严禁覆盖 `SKIP_SIMULATED_ERROR` / `OTHER_REPO_IMAGE`），并逐张目视检查新截图无报错弹窗、加载圈、空数据或对比度问题。
6. 验证内容与资产。运行 `pnpm docs:build`、`python3 scripts/check-doc-width.py --all`、`python3 scripts/check-workflows.py`、`python3 scripts/check-vulns.py selftest`、`python3 scripts/check-vulns.py ignores`、`python3 scripts/check-changelog.py <base_sha>`。重跑第 0 步，逐项检查报告中的版本、数量、首页双语和图片，确认无死链、孤儿图或缺失引用。旧基线仍会显示已核对的提交差异，不能只看退出码。
7. 逐仓核准后，在候选基线之外保留「仓名 → 核准 SHA」全表（含无变化的仓）。确认第 6 步复查无警告、报告完整且各仓 HEAD 与核准 SHA 一致，才运行 `python3 scripts/check-upstream-sync.py --update-baseline`。它会写入所有可见仓的 HEAD，须逐仓复核 `scripts/sync-baseline.json` 的候选差异，禁止用更新结果替代核准记录。
8. 单独执行 `python3 scripts/check-upstream-sync.py --strict --require-all --json` 检查候选基线。以下条件必须同时满足：
   - 命令退出码为 0，JSON 可解析，`hasFailure` 和 `git.hasDrift` 均为 `false`。`git.warnings` 和 `git.missingRepos` 必须均为空数组 `[]`，如报告提供 `git.errors` 也必须为空数组。旧版脚本读取 HEAD 或 `git log` 失败时可能只给警告并返回 0。
   - `git.repos` 按 `repo` 逐仓恰有一条报告，无遗漏、重复或额外仓。仓名集合、`git.headShas` 的键和候选基线的 `repos` 键都须与核准表完全一致。
   - 每仓 `commits` 为 0，报告的 `head`、`git.headShas[仓名]`、报告和候选基线的 `lastSyncedSha` 均与该仓核准的完整 SHA 一致。缺字段、读取异常或 HEAD 前移均停止提交，回到第 0 步排查并重新核准。全部通过后才将基线与文档/截图改动一并按 Conventional Commits 提交（例如 `docs(boot): 补充数据权限配置说明`）。
9. 普通推送到 main 后，用 `gh run list --commit <sha>` 确认 `Docs CI`（含 `main` 上的 `deploy` 作业）与 `Security scan` 均绿。

## 产出

- 中英两份页面的改动与 `scripts/sync-baseline.json` 基线更新，在同一个提交里。
- 如重拍截图，附受影响截图清单与目视核验结论。
- 一份核对清单：每个写进文档的名字和它在代码里的位置。
