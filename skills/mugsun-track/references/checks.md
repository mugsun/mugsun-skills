# 构建与保护范围

## 改动边界

- package.json 暴露主入口、./core、./vue、./replay 的类型及双格式导出。公开 API 变更核对 typesVersions。修改版本时手动同步 src/version.ts 的 SDK_VERSION，构建不会注入，发布检查也不会代查。
- 浏览器专用功能、默认插件和非必需代码留在 src/core/ 外。rrweb 保持外置、运行时加载。
- 普通功能改动避开 `.github/`、`scripts/vuln-gate.py`、`scripts/gate-audit.py`、相关自测与变异脚本、`scripts/vuln-gate.sha256`、`osv-scanner.toml` 及 gitleaks 策略。部分路径变更会触发 gate audit。确需调整时按 AGENTS.md 安全复核，改门禁脚本需同步哈希、自测与变异检查。脱敏默认值、采集范围、新依赖也需复核。

## 同环境比较

从 SDK 根目录记录 Node 版本、改动前后的类型、相关测试与体积。临时目录受限、默认加载器在 .vite-temp 遇到 EPERM 时，直接使用 native 和 --no-cache。下列测试按改动追加新文件。同页撤回用 [可观察信号](privacy.md) 断言。

```sh
node --version
./node_modules/.bin/tsc --noEmit
./node_modules/.bin/vitest run --configLoader native --no-cache tests/china-compliance.test.ts tests/privacy-hardening.test.ts tests/client.test.ts
./node_modules/.bin/tsup && node scripts/report-size.mjs
```

先看 tsup 的 ESM、CJS 和声明构建，再看 scripts/report-size.mjs 的退出码。核对 core.js、core.cjs 各自的 23 个运行时导出，以及两种 replay 重试检查。若 API 有意变化，按脚本复核导出清单。导出检查通过仍可能有体积失败。

## 报告格式

以下为 Round 1 的 gzip 字节示例。每次重测替换数字。增量为改后减改前，余量为阈值减改后。负值代表超出。

| 格式 | 改前 B | 改后 B | 增量 B | 目标余量 B | 硬上限余量 B |
| --- | ---: | ---: | ---: | ---: | ---: |
| core ESM | 7718 | 7718 | 0 | -38 | 474 |
| core CJS | 7724 | 7724 | 0 | -44 | 468 |
| replay ESM | 5633 | 5633 | 0 | — | 511 |
| replay CJS | 5915 | 5915 | 0 | — | 229 |

core 每种格式同时检查 7680 B standalone target 与 8192 B 硬上限。超目标即可退出 1。replay 每种格式上限 6144 B。基线失败且增量为零时，两项事实都须报告。另列实际受影响的主入口。不要调宽门禁或在无关插件改动中重写名称配置。
