# 同步与验收

在完整的 mugsun-docs 根目录运行。使用 Node 22、package.json 固定的 pnpm 11 和 Python 3.11+（tomllib）。按 README 用冻结锁文件安装依赖。参考快照缺仓或资产时，记录未执行项目。

## 1. 先看旧基线

```sh
python3 scripts/check-upstream-sync.py --json --require-all
```

- 读取 scripts/sync-baseline.json 的 repos 和 rules。本次为 9 仓、19 条规则。仓库为 mugsun-pc、mugsun-boot、mugsun-cloud、mugsun-app、mugsun-start、mugsun-uniappx-ui、mugsun-track、mugsun-core、mugsun-skills。运行时以实际配置为准。
- 独立保留“仓名、旧 lastSyncedSha、已核准的完整 SHA、受影响内容、复核结论”表，包含无变化仓。检查 HEAD 对应已合入的 main、工作树状态、旧 SHA 是当前提交祖先。缺基线、回退、分叉或读取异常需查明，即便 commits 为零。
- 预检可能在 hasFailure 为真时返回 0。区分待处理提交漂移与其他错误。核对 git.errors、warnings、missingRepos、headShas、repos 和每仓 matchedRules。零变更条目可能没有 matchedRules。检查 git.impactedDocs、impactedHomepageSections、impactedScreenshots，再人工核对未命中规则的文件。
- 缺兄弟仓时，局部预检可用 `python3 scripts/check-upstream-sync.py --strict`。记录跳过项，保留草稿和已有基线。全量核准必须包含所有配置仓。
- 手工核对 mugsun-uniappx-sdk 的 sdk.registry.json、api-surface.lock.json、docs/API-INDEX.md 和设备证据。当前没有独立 SDK 文档区。正式接入前先确定路由与双语导航，然后增加仓库、初始核准 SHA、影响规则和回归用例。现行 9 仓报告不能证明 SDK 同步完成。

## 2. 写页面与同步示例

中文和 en/ 同名页同提交。新页同步 .vitepress/config/zh.ts 和 en.ts 的导航、侧栏与锚点。核实标题顺序、表格、示例、代码符号、默认值和限制。内部 docs/ 按仓库规则管理。若本仓计数、入口或日志受影响，同步 README.md、README_EN.md 与 CHANGELOG.md，保留 CLAUDE.md 软链。

组件 demo 变化时，即使版本规则未命中，也要将 `UI_ROOT` 设为已核实的 `mugsun-uniappx-ui` 仓库根目录，再执行下列命令。

```sh
python3 scripts/sync-demo-snippets.py "${UI_ROOT:?set UI_ROOT}"
```

唯一位置参数是 UI 仓根目录。脚本直接改写 uniappx/components 与 en/uniappx/components 中由 demo 字段定位的 .uvue 示例。先检查 demo-snippets:start 和 demo-snippets:end 是否成对。复核 skip、unresolved、缺标记和两侧差异，第二遍应无新变化。不要手改生成块。

## 3. 按截图 ID 对账

所有 public/screenshots/ 与 public/readme/ 图登记到 scripts/screenshots.manifest.json。只重拍 HOMEPAGE_SHOWCASE 与 DOC_PC_RECAPTURE。严禁覆盖 SKIP_SIMULATED_ERROR 或 OTHER_REPO_IMAGE。

```sh
node scripts/capture-screenshots.mjs --list
node scripts/capture-screenshots.mjs --dry-run --group homepage
node scripts/capture-screenshots.mjs --dry-run --only pc-login,pc-login-dark
```

- 分组可选 homepage、doc、all。逗号分隔的 ID 选择优先。核对请求 ID、清单、可执行与保护集合。未知 ID 仅告警，选中零项也可能退出 0。出现未解释的漏项时先停止实拍。
- 脚本从本仓或兄弟 PC 仓解析 @playwright/test，要求候选 Linux Chrome 或 Chromium 可执行文件。默认本地 PC 端口 3006。仅在可信应用上实拍，保留同源、跳转和验证码守卫。
- 可选参数按脚本支持范围使用。最后两行展示替代的鉴权方式，实际只选一种。在已确认 ID、目标来源与授权后才执行。也可使用 SCREENSHOT_USER、SCREENSHOT_PASS、可选 SCREENSHOT_TENANT 或 SCREENSHOT_STORAGE_STATE，禁止输出或提交其值与状态文件。

```sh
node scripts/capture-screenshots.mjs --only pc-login,pc-login-dark --base-url "${APP_URL}" --timeout 25000
node scripts/capture-screenshots.mjs --only pc-workbench --storage-state "${STATE_FILE}"
node scripts/capture-screenshots.mjs --only pc-workbench --creds-file "${CREDS_FILE}"
```

- 首页桌面亮暗成对，1440×900、DPR 2，PNG 为 2880×1800。按清单复核语言、主题、路由、准备状态和尺寸。逐张核对 CAPTURE、SKIP、FAIL、consoleErr、pageErr、errToast。异常可被记录后继续，人工查看弹窗、空态、加载圈、遮挡、字体、敏感像素和对比度。
- 交付请求、成功、保护、失败及遗漏 ID 和原因。鉴权受阻时保留旧图。plannedNew 仅豁免清单中计划新增文件缺失，正文缺图仍须处理。

## 4. 提交前检查工作区与候选基线

提交前不要以 `check-changelog.py` 代替工作区检查。分别用 `git diff -- CHANGELOG.md` 和 `git diff --staged -- CHANGELOG.md` 核对未暂存与已暂存的新增行。新页面先纳入 Git 跟踪。中文段落和列表项各占一行，可见长度 ≤80。链接文字与行内代码计长，URL 不计。硬换行会合并计长且只提示折行。另查标题、表格、HTML、代码块和首页 YAML。行宽脚本全量模式按 git ls-files 选文件，跳过 CHANGELOG.md。提交前单独复核工作树和暂存日志的新增行，每行 ≤80 个 Unicode 字符，子项缩进两格。

```sh
pnpm run docs:build
python3 scripts/check-doc-width.py --all
python3 scripts/check-workflows.py
python3 scripts/check-vulns.py selftest
python3 scripts/check-vulns.py ignores
python3 scripts/check-upstream-sync.py --require-all --json
```

构建核对站内死链，另查外链和 CI 离线链接。校验下列各项，更新前只允许已经逐仓核准的 Git 漂移。

- versionIssues 为空，核对 cloud-java、ms-ui-version 和 start-catalog。counts.issues 为空，核对双语路径、Skills 数、PC 测试数、App 实际清单。
- homepageParityIssues 为空。自动检查 facts、showcase.items、products.items、features.items、paths.items、modules.menuItems 长度。顺序、内容和其他字段人工复查。
- images 下 orphans、missingRefs、untrackedInManifest、manifestMissingFiles 均为空数组。git.errors、git.warnings、git.missingRepos 同样为空且字段完整。

逐仓确认 HEAD 与独立核准表一致，才运行写命令。更新会接纳所有可见仓的变化并写 updatedAt，成功 JSON 仅含 hasFailure 与 updatedRepos。核对此计数和候选差异。没有需要确认的变化时跳过写入。始终另跑第二条命令。

```sh
python3 scripts/check-upstream-sync.py --update-baseline --require-all --json
python3 scripts/check-upstream-sync.py --strict --require-all --json
```

最终退出 0、JSON 可解析、hasFailure 和 git.hasDrift 均为 false，所有问题数组仍为空。git.repos 每仓恰有一项，仓名集合与 git.headShas、候选 repos、核准表完全一致。每仓 commits 为 0，head、headShas 对应值、报告和候选的 lastSyncedSha 均等于核准 SHA。缺字段、缺仓或 HEAD 移动时返回第 1 步。

## 5. 提交后检查与发布

- 遵守 Conventional Commits，中文主题 ≤50 字、无 emoji。相关文档、两种语言、截图和基线同提交。提交后、推送前执行 `python3 scripts/check-changelog.py "${BASE_SHA}"`，可加第二个文件参数。用本次变更前的有效提交作基准，脚本只比到 HEAD，无法验证未提交改动。全零基准回退 HEAD~1 或孤儿根空树。可用 `python3 scripts/check-doc-width.py "${BASE_SHA}"` 检查已提交差分。
- 内容按本仓 main 约定交付。获授权后用完整 refspec 普通推送，例如 `git push origin "${SHA}:refs/heads/main"`。禁止强推、改写已推送历史或跳过钩子。远端前移先合并，复核新 SHA 并重跑门禁。
- 按最终 SHA 查 Docs CI、Security scan 和部署作业的实际结论。生产由 deploy-docs.yml 复用同次构建产物。手动 Docs CI 默认只检查，发布需明确选择 main 和 deploy。归档仓的 Site CI 不代表生产状态。
- 改 .github、.gitleaks.toml、osv-scanner.toml、安装白名单前完成安全复核。工作流顶层 contents 只读，额外权限放 job。禁 pull_request_target，外部 Action 固定 40 位 SHA。人工核对分支推送、手动触发、main 并发不互相取消与差分基准。
- selftest 与 ignores 只验证脚本和例外配置。确认 osv-scanner.toml 存在，忽略项有 reason、added、未过期的 ignoreUntil，跨度 ≤90 天。实际扫描由 CI 单列，以下命令使用对应报告与扫描器原始退出码，缺退出码不能验收。

```sh
python3 scripts/check-vulns.py osv-config "${OUTPUT_FILE}"
python3 scripts/check-vulns.py gate "${OSV_REPORT}" "${OSV_RC}"
python3 scripts/check-vulns.py audit-gate "${AUDIT_REPORT}" "${AUDIT_RC}"
```
