#!/usr/bin/env bash
set -euo pipefail

# mugsun-patrol 确定性体检雷达：
# 覆盖：
#   1. mugsun-boot 全 5 模块 *GuardTest,*I18nBundleTest
#   2. mugsun-boot-server 契约检查（带 -am，防吃到 ~/.m2 旧 jar）
#   3. 仓内 CI 守卫脚本（check-released-migrations.sh + check-offline-icons-vs-boot.sh）
#   4. mugsun-pc typecheck + lint + vitest 全部单测
#   5. 在线全链路：golden-smoke + 全菜单无头爬虫（若 :3006 与 :8080 可达）
#   6. 可选：--with-fast（后端 -Pfast 单测）、--with-mutation（默认 PITest + StrykerJS）
# 输出：
#   - 保留完整日志于 $MUGSUN_ROOT/.patrol-logs/<timestamp>/（自动保留最近 10 次）
#   - 合并更新 $MUGSUN_ROOT/PATROL_REPORT.md（保留已有「已完成 / 已阻塞」行不覆写丢失）
# 退出码：0=全绿，1=有 P1，2=有 P0 或探针执行异常（--no-fail 时恒返回 0）

SCRIPT_DIR="$(cd -P "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
DEFAULT_ROOT="$(cd -P "$SCRIPT_DIR/../../.." && pwd -P)"
MUGSUN_ROOT="${MUGSUN_ROOT:-$DEFAULT_ROOT}"
BOOT_DIR="${BOOT_DIR:-$MUGSUN_ROOT/mugsun-boot}"
PC_DIR="${PC_DIR:-$MUGSUN_ROOT/mugsun-pc}"
REPORT_FILE="${REPORT_FILE:-$MUGSUN_ROOT/PATROL_REPORT.md}"
SMOKE_BASE_URL="${SMOKE_BASE_URL:-http://localhost:3006}"
BOOT_HEALTH_URL="${BOOT_HEALTH_URL:-http://localhost:8080/actuator/health}"

WITH_MUTATION=0
WITH_FAST=0
WITH_ALL_REPOS=0
WITH_UI_CHECK=0
WITH_PRUNING=0
WITH_AUDIT=0
REQUIRE_LIVE=0
OFFLINE=0
NO_FAIL=0

usage() {
  cat <<'EOF'
用法: run-patrol.sh [选项]
  --all-repos      追加全生态多仓门禁（cloud/core/track/app/ui/sdk/start/docs，严格 fail-closed）
  --with-ui-check  加跑 mugsun-pc 全 4 组合真浏览器 UI 自检（pnpm test:ui-check）
  --with-pruning   加跑 mugsun-pc 三矩阵可选模块裁剪真构建门禁（check-module-pruning.sh）
  --with-audit     前后端在线时加跑全路由交互验收（playwright.audit.config.ts）
  --require-live   强制要求 :3006 与 :8080 在线，不可达时按 P0 FAIL 阻断（禁降级 SKIPPED）
  --with-fast      加跑 mugsun-boot 全仓 -Pfast 并行单测
  --with-mutation  加跑默认 PITest（5 个核心安全类）+ StrykerJS 变异探针
  --offline        Maven 传 -o 离线模式（确认本地 ~/.m2 齐全时提速）
  --no-fail        即使存在 P0/P1 也返回退出码 0（仅生成报告）
  -h, --help       显示帮助
环境变量: MUGSUN_ROOT, BOOT_DIR, PC_DIR, REPORT_FILE, SMOKE_BASE_URL, BOOT_HEALTH_URL
EOF
}

for arg in "$@"; do
  case "$arg" in
    --all-repos) WITH_ALL_REPOS=1 ;;
    --with-ui-check) WITH_UI_CHECK=1 ;;
    --with-pruning) WITH_PRUNING=1 ;;
    --with-audit) WITH_AUDIT=1 ;;
    --require-live) REQUIRE_LIVE=1 ;;
    --with-mutation) WITH_MUTATION=1 ;;
    --with-fast) WITH_FAST=1 ;;
    --offline) OFFLINE=1 ;;
    --no-fail) NO_FAIL=1 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "[patrol] ERROR: 未知参数 '$arg'" >&2; usage >&2; exit 2 ;;
  esac
done

# 前置工具与目录检查（缺工具直接显式失败，不伪装成业务测试红灯）
for cmd in node pnpm curl; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[patrol] ERROR: 缺少必需命令 '$cmd'" >&2
    exit 2
  fi
done
for dir in "$BOOT_DIR" "$PC_DIR"; do
  if [ ! -d "$dir" ]; then
    echo "[patrol] ERROR: 目录不存在: $dir（可通过 MUGSUN_ROOT / BOOT_DIR / PC_DIR 指定）" >&2
    exit 2
  fi
done

MVN_BIN=""
if command -v mvnd >/dev/null 2>&1; then
  MVN_BIN="mvnd"
elif [ -x "${HOME}/.local/bin/mvnd" ]; then
  MVN_BIN="${HOME}/.local/bin/mvnd"
elif command -v mvn >/dev/null 2>&1; then
  MVN_BIN="mvn"
elif [ -x "$BOOT_DIR/mvnw" ]; then
  MVN_BIN="$BOOT_DIR/mvnw"
else
  echo "[patrol] ERROR: 未找到 mvnd / mvn / mvnw" >&2
  exit 2
fi

MVN_FLAGS=(-B)
if [ "$OFFLINE" -eq 1 ]; then
  MVN_FLAGS+=(-o)
fi

RUN_STAMP="$(date '+%Y%m%d-%H%M%S')"
NOW="$(date '+%Y-%m-%d %H:%M:%S')"
LOG_ROOT="$MUGSUN_ROOT/.patrol-logs"
LOG_DIR="$LOG_ROOT/$RUN_STAMP"
mkdir -p "$LOG_DIR"
# 清理旧日志，仅保留最近 10 次运行（纯 Bash 循环，兼容含空格路径与非 GNU xargs）
if [ -d "$LOG_ROOT" ]; then
  idx=0
  while IFS= read -r old_dir; do
    [ -z "$old_dir" ] && continue
    idx=$((idx + 1))
    if [ "$idx" -gt 10 ]; then
      rm -rf -- "$old_dir"
    fi
  done < <(ls -1dt "$LOG_ROOT"/*/ 2>/dev/null || true)
fi

echo "[patrol] 开始体检 ($NOW) | root=$MUGSUN_ROOT | mvn=$MVN_BIN | logs=$LOG_DIR"

# 1. 后端全 5 模块架构与 i18n 守卫
BOOT_GUARD_STATUS="PASS"
BOOT_GUARD_LOG="$LOG_DIR/01-boot-guards.log"
echo "[patrol] 1/6 运行 mugsun-boot 全 5 模块架构与 i18n 守卫..."
if ! (cd "$BOOT_DIR" && "$MVN_BIN" "${MVN_FLAGS[@]}" test -Dtest='*GuardTest,*I18nBundleTest' -Dsurefire.failIfNoSpecifiedTests=false >"$BOOT_GUARD_LOG" 2>&1); then
  BOOT_GUARD_STATUS="FAIL"
fi

# 2. 后端契约红灯检查（带 -am，确保使用当前工作区源码而非 ~/.m2 旧 jar）
BOOT_CONTRACT_STATUS="PASS"
BOOT_CONTRACT_LOG="$LOG_DIR/02-boot-contract.log"
echo "[patrol] 2/6 运行 mugsun-boot-server 契约检查（-am）..."
if ! (cd "$BOOT_DIR" && "$MVN_BIN" "${MVN_FLAGS[@]}" -pl mugsun-boot-server -am test -Dtest=DemoReadOnlyEndpointsTest -Dsurefire.failIfNoSpecifiedTests=false >"$BOOT_CONTRACT_LOG" 2>&1); then
  BOOT_CONTRACT_STATUS="FAIL"
fi

# 3. 仓内 CI 门禁脚本。必查项按 FAIL > SKIPPED > PASS 汇总，条件不适用不阻断。
CI_SCRIPTS_STATUS="PASS"
CI_SKIPPED=""
CI_SCRIPTS_LOG="$LOG_DIR/03-ci-scripts.log"
echo "[patrol] 3/6 运行仓内迁移守卫与离线图标门禁..."
: >"$CI_SCRIPTS_LOG"

skip_ci_check() {
  echo "[SKIPPED] $1" >>"$CI_SCRIPTS_LOG"
  CI_SKIPPED="${CI_SKIPPED:+${CI_SKIPPED}；}$1"
  if [ "$CI_SCRIPTS_STATUS" != "FAIL" ]; then
    CI_SCRIPTS_STATUS="SKIPPED"
  fi
}

# 参数为工作目录、脚本路径、可选的解释器及其参数（兼容 macOS Bash 3.2 set -u 空 "$@"）。
run_ci_check() {
  local dir="$1" script="$2"
  shift 2
  echo "=== $script ===" >>"$CI_SCRIPTS_LOG"
  if [ ! -f "$dir/$script" ]; then
    skip_ci_check "$script 文件不存在"
  elif [ "$#" -gt 0 ]; then
    if (cd "$dir" && "$@" "$script") >>"$CI_SCRIPTS_LOG" 2>&1; then
      echo "[PASS] $script" >>"$CI_SCRIPTS_LOG"
    else
      echo "[FAIL] $script" >>"$CI_SCRIPTS_LOG"
      CI_SCRIPTS_STATUS="FAIL"
    fi
  else
    if (cd "$dir" && "$script") >>"$CI_SCRIPTS_LOG" 2>&1; then
      echo "[PASS] $script" >>"$CI_SCRIPTS_LOG"
    else
      echo "[FAIL] $script" >>"$CI_SCRIPTS_LOG"
      CI_SCRIPTS_STATUS="FAIL"
    fi
  fi
}

BASE_REF=""
if git -C "$BOOT_DIR" rev-parse --verify origin/main >/dev/null 2>&1; then
  BASE_REF="origin/main"
elif git -C "$BOOT_DIR" rev-parse --verify HEAD~1 >/dev/null 2>&1; then
  BASE_REF="HEAD~1"
fi
if [ -n "$BASE_REF" ]; then
  BASE_SHA="$BASE_REF" run_ci_check "$BOOT_DIR" scripts/check-released-migrations.sh
else
  skip_ci_check "check-released-migrations.sh 无法解析 BASE_SHA（origin/main 和 HEAD~1 均不可用）"
fi
if command -v python3 >/dev/null 2>&1; then
  run_ci_check "$BOOT_DIR" scripts/ci/test_migration_guard.py python3 -B
else
  skip_ci_check "test_migration_guard.py 缺少 python3"
fi
BOOT_DIR="$BOOT_DIR" BOOT_REF='' run_ci_check "$PC_DIR" scripts/ci/check-offline-icons-vs-boot.sh
if [ -f "$PC_DIR/scripts/gate/check-wild-buttons-ast.mjs" ]; then
  run_ci_check "$PC_DIR" scripts/gate/check-wild-buttons-ast.mjs node
fi
if [ -f "$PC_DIR/scripts/gate/check-cross-stack-cdc.mjs" ]; then
  echo "=== scripts/gate/check-cross-stack-cdc.mjs ===" >>"$CI_SCRIPTS_LOG"
  if curl -fsS --max-time 3 "$BOOT_HEALTH_URL" >/dev/null 2>&1; then
    if (cd "$PC_DIR" && node scripts/gate/check-cross-stack-cdc.mjs --boot "$BOOT_DIR") >>"$CI_SCRIPTS_LOG" 2>&1; then
      echo "[PASS] scripts/gate/check-cross-stack-cdc.mjs" >>"$CI_SCRIPTS_LOG"
    else
      echo "[FAIL] scripts/gate/check-cross-stack-cdc.mjs" >>"$CI_SCRIPTS_LOG"
      CI_SCRIPTS_STATUS="FAIL"
    fi
  else
    if (cd "$PC_DIR" && node scripts/gate/check-cross-stack-cdc.mjs --boot "$BOOT_DIR" --skip-openapi) >>"$CI_SCRIPTS_LOG" 2>&1; then
      echo "[PASS] scripts/gate/check-cross-stack-cdc.mjs (offline)" >>"$CI_SCRIPTS_LOG"
    else
      echo "[FAIL] scripts/gate/check-cross-stack-cdc.mjs (offline)" >>"$CI_SCRIPTS_LOG"
      CI_SCRIPTS_STATUS="FAIL"
    fi
  fi
fi
if [ -f "$PC_DIR/scripts/gate/run-security-scans.mjs" ]; then
  echo "=== scripts/gate/run-security-scans.mjs (SAST) ===" >>"$CI_SCRIPTS_LOG"
  SAST_OUT="$(cd "$PC_DIR" && node scripts/gate/run-security-scans.mjs --boot "$BOOT_DIR" 2>&1 || true)"
  printf '%s\n' "$SAST_OUT" >>"$CI_SCRIPTS_LOG"
  if printf '%s' "$SAST_OUT" | grep -q 'sast_err=0' && printf '%s' "$SAST_OUT" | grep -q 'canary=true'; then
    echo "[PASS] scripts/gate/run-security-scans.mjs (SAST sast_err=0)" >>"$CI_SCRIPTS_LOG"
  else
    echo "[FAIL] scripts/gate/run-security-scans.mjs (SAST error or canary failed)" >>"$CI_SCRIPTS_LOG"
    CI_SCRIPTS_STATUS="FAIL"
  fi
fi
if [ "$WITH_PRUNING" -eq 1 ]; then
  run_ci_check "$PC_DIR" scripts/ci/check-module-pruning.sh bash
fi
if [ -d "$PC_DIR/dist/assets" ]; then
  run_ci_check "$PC_DIR" scripts/ci/check-dist-no-eval.sh bash
  if [ -f "$PC_DIR/scripts/ci/check-dist-budget.sh" ]; then
    run_ci_check "$PC_DIR" scripts/ci/check-dist-budget.sh bash
  else
    echo "[N/A] 未提供可选脚本 check-dist-budget.sh" >>"$CI_SCRIPTS_LOG"
  fi
else
  echo "[N/A] 无构建产物，check-dist-no-eval.sh 和 check-dist-budget.sh 不适用" >>"$CI_SCRIPTS_LOG"
fi

# 4. 前端静态检查 + 全部单测（typecheck + lint + vitest）
PC_TYPE_STATUS="PASS"
PC_TYPE_LOG="$LOG_DIR/04a-pc-typecheck.log"
echo "[patrol] 4/6 运行 mugsun-pc typecheck / lint / vitest..."
if ! (cd "$PC_DIR" && pnpm run typecheck >"$PC_TYPE_LOG" 2>&1); then
  PC_TYPE_STATUS="FAIL"
fi

PC_LINT_STATUS="PASS"
PC_LINT_LOG="$LOG_DIR/04b-pc-lint.log"
if ! (cd "$PC_DIR" && pnpm run lint >"$PC_LINT_LOG" 2>&1); then
  PC_LINT_STATUS="FAIL"
fi

PC_UNIT_STATUS="PASS"
PC_UNIT_LOG="$LOG_DIR/04c-pc-unit.log"
if ! (cd "$PC_DIR" && pnpm test >"$PC_UNIT_LOG" 2>&1); then
  PC_UNIT_STATUS="FAIL"
fi

# 5. 在线真链路：黄金冒烟 + 交互冒烟 + 全菜单无头爬虫（可选 --with-audit / --require-live）
PC_SMOKE_STATUS="SKIPPED"
PC_SMOKE_LOG="$LOG_DIR/05a-pc-smoke.log"
PC_PATROL_STATUS="SKIPPED"
PC_PATROL_NOTE="前后端服务未同时在线（$SMOKE_BASE_URL / ${BOOT_HEALTH_URL}），跳过在线探测"
PC_PATROL_JSON="$LOG_DIR/menu-patrol.json"
PC_PATROL_LOG="$LOG_DIR/05b-pc-menu-patrol.log"
PC_AUDIT_STATUS="SKIPPED"
PC_AUDIT_LOG="$LOG_DIR/05c-pc-e2e-audit.log"

if curl -fsS --max-time 3 "$SMOKE_BASE_URL" >/dev/null 2>&1 && curl -fsS --max-time 3 "$BOOT_HEALTH_URL" >/dev/null 2>&1; then
  echo "[patrol] 5/6 运行黄金冒烟与全菜单无头爬虫（前后端在线）..."
  PC_SMOKE_STATUS="PASS"
  if ! (cd "$PC_DIR" && SMOKE_BASE_URL="$SMOKE_BASE_URL" pnpm run test:smoke >"$PC_SMOKE_LOG" 2>&1); then
    PC_SMOKE_STATUS="FAIL"
  fi
  if [ -f "$PC_DIR/e2e-smoke/interactive-smoke.spec.ts" ]; then
    if ! (cd "$PC_DIR" && SMOKE_BASE_URL="$SMOKE_BASE_URL" pnpm exec playwright test -c playwright.smoke.config.ts e2e-smoke/interactive-smoke.spec.ts >>"$PC_SMOKE_LOG" 2>&1); then
      PC_SMOKE_STATUS="FAIL"
    fi
  fi
  if [ -f "$PC_DIR/e2e-smoke/bigtech-features-smoke.spec.ts" ]; then
    if ! (cd "$PC_DIR" && SMOKE_BASE_URL="$SMOKE_BASE_URL" pnpm exec playwright test -c playwright.smoke.config.ts e2e-smoke/bigtech-features-smoke.spec.ts >>"$PC_SMOKE_LOG" 2>&1); then
      PC_SMOKE_STATUS="FAIL"
    fi
  fi
  if (cd "$PC_DIR" && SMOKE_BASE_URL="$SMOKE_BASE_URL" PATROL_REPORT_ONLY=1 PATROL_REPORT_FILE="$PC_PATROL_JSON" pnpm run test:patrol >"$PC_PATROL_LOG" 2>&1) && [ -f "$PC_PATROL_JSON" ]; then
    PC_PATROL_STATUS="DONE"
    PC_PATROL_NOTE="已完成全菜单无头巡检"
  else
    PC_PATROL_STATUS="ERROR"
    PC_PATROL_NOTE="全菜单巡检脚本执行异常或登录/菜单接口失败"
  fi
  if [ "$WITH_AUDIT" -eq 1 ] && [ -f "$PC_DIR/playwright.audit.config.ts" ]; then
    echo "[patrol] 5c 运行全路由真实交互验收（e2e-audit）..."
    PC_AUDIT_STATUS="PASS"
    if ! (cd "$PC_DIR" && SMOKE_BASE_URL="$SMOKE_BASE_URL" pnpm exec playwright test -c playwright.audit.config.ts >"$PC_AUDIT_LOG" 2>&1); then
      PC_AUDIT_STATUS="FAIL"
    fi
  fi
elif [ "$REQUIRE_LIVE" -eq 1 ]; then
  echo "[patrol] 5/6 FAIL (--require-live): $SMOKE_BASE_URL 或 $BOOT_HEALTH_URL 不可达"
  PC_SMOKE_STATUS="FAIL"
  printf 'ERROR: --require-live 要求前后端同时在线，但 %s 或 %s 不可达\n' "$SMOKE_BASE_URL" "$BOOT_HEALTH_URL" >"$PC_SMOKE_LOG"
  PC_PATROL_STATUS="ERROR"
  PC_PATROL_NOTE="--require-live 启用但前后端未在线，拒绝降级跳过"
  printf 'ERROR: --require-live 要求前后端同时在线\n' >"$PC_PATROL_LOG"
else
  echo "[patrol] 5/6 跳过在线冒烟与菜单爬虫（$SMOKE_BASE_URL 或 $BOOT_HEALTH_URL 不可达）"
fi

# 5d. 可选：--with-ui-check 真浏览器全 4 组合 UI 自检（独立于后端，对应 CI 必过检查 UI self-check）
PC_UI_CHECK_STATUS="SKIPPED"
PC_UI_CHECK_LOG="$LOG_DIR/05d-pc-ui-check.log"
if [ "$WITH_UI_CHECK" -eq 1 ]; then
  echo "[patrol] 5d 运行全 4 组合真浏览器 UI 自检（pnpm test:ui-check）..."
  PC_UI_CHECK_STATUS="PASS"
  if ! (cd "$PC_DIR" && pnpm run test:ui-check >"$PC_UI_CHECK_LOG" 2>&1); then
    PC_UI_CHECK_STATUS="FAIL"
  fi
fi

# 6. 可选探针：--with-fast 与 --with-mutation
BOOT_FAST_STATUS="SKIPPED"
BOOT_FAST_LOG="$LOG_DIR/06a-boot-fast.log"
if [ "$WITH_FAST" -eq 1 ]; then
  echo "[patrol] 6a 运行 mugsun-boot 全仓 -Pfast 并行单测..."
  BOOT_FAST_STATUS="PASS"
  if ! (cd "$BOOT_DIR" && "$MVN_BIN" "${MVN_FLAGS[@]}" -T 1C -Pfast test >"$BOOT_FAST_LOG" 2>&1); then
    BOOT_FAST_STATUS="FAIL"
  fi
fi

MUT_BOOT_STATUS="SKIPPED"
MUT_BOOT_LOG="$LOG_DIR/06b-boot-mutation.log"
MUT_PC_STATUS="SKIPPED"
MUT_PC_LOG="$LOG_DIR/06c-pc-mutation.log"
if [ "$WITH_MUTATION" -eq 1 ]; then
  echo "[patrol] 6b 运行默认 PITest（5 个核心安全类）与 StrykerJS..."
  MUT_BOOT_STATUS="PASS"
  if ! (cd "$BOOT_DIR" && "$MVN_BIN" "${MVN_FLAGS[@]}" -pl mugsun-boot-core -Pmutation test-compile org.pitest:pitest-maven:mutationCoverage >"$MUT_BOOT_LOG" 2>&1); then
    MUT_BOOT_STATUS="FAIL"
  fi
  MUT_PC_STATUS="PASS"
  if ! (cd "$PC_DIR" && pnpm run test:mutation >"$MUT_PC_LOG" 2>&1); then
    MUT_PC_STATUS="FAIL"
  fi
fi

# 8. 可选：--all-repos 全生态多仓快速确定性门禁（FAIL > SKIPPED > PASS，严格 fail-closed）
ECO_REPOS_STATUS="N/A"
ECO_REPOS_SKIPPED=""
ECO_REPOS_LOG="$LOG_DIR/08-eco-repos.log"
if [ "$WITH_ALL_REPOS" -eq 1 ]; then
  ECO_REPOS_STATUS="PASS"
  echo "[patrol] 8/8 运行全生态多仓门禁（cloud/core/track/app/ui/sdk/start/docs）..."
  : >"$ECO_REPOS_LOG"

  skip_eco_check() {
    echo "[SKIPPED] $1" >>"$ECO_REPOS_LOG"
    ECO_REPOS_SKIPPED="${ECO_REPOS_SKIPPED:+${ECO_REPOS_SKIPPED}；}$1"
    if [ "$ECO_REPOS_STATUS" != "FAIL" ]; then
      ECO_REPOS_STATUS="SKIPPED"
    fi
  }

  run_eco_cmd() {
    local repo="$1" label="$2" req_cmd="$3"
    shift 3
    local dir="$MUGSUN_ROOT/$repo"
    echo "=== $repo: $label ===" >>"$ECO_REPOS_LOG"
    if [ ! -d "$dir" ]; then
      skip_eco_check "$repo 目录不存在"
    elif [ -n "$req_cmd" ] && ! command -v "$req_cmd" >/dev/null 2>&1; then
      skip_eco_check "$repo/$label 缺少 $req_cmd"
    elif (cd "$dir" && "$@") >>"$ECO_REPOS_LOG" 2>&1; then
      echo "[PASS] $repo: $label" >>"$ECO_REPOS_LOG"
    else
      echo "[FAIL] $repo: $label" >>"$ECO_REPOS_LOG"
      ECO_REPOS_STATUS="FAIL"
    fi
  }

  run_eco_cmd "mugsun-cloud" "domain-db-isolation" "python3" python3 -B scripts/check_domain_db_isolation.py --all-dialects
  run_eco_cmd "mugsun-cloud" "dev-databases" "bash" bash scripts/test_dev_databases.sh
  run_eco_cmd "mugsun-core" "workflows" "python3" python3 scripts/check-workflows.py
  run_eco_cmd "mugsun-track" "typecheck+test" "npm" bash -c 'npm run typecheck && npm test'
  run_eco_cmd "mugsun-app" "check:all" "npm" npm run check:all
  run_eco_cmd "mugsun-uniappx-ui" "verify-all" "node" node scripts/verify-all.mjs --ci
  run_eco_cmd "mugsun-uniappx-sdk" "check-sdk" "node" bash -c 'node scripts/check-sdk.mjs && node scripts/sync-shared.mjs --check && node scripts/api-snapshot.mjs --check'
  run_eco_cmd "mugsun-start" "prepare-archives" "bash" bash deploy/test-prepare-archives.sh
  run_eco_cmd "mugsun-docs" "workflows+sync-tests" "python3" bash -c 'python3 scripts/check-workflows.py && python3 scripts/test-upstream-sync.py'
fi

# 汇总生成统一 5 列状态表 PATROL_REPORT.md（保留已有「已完成」「已阻塞」历史行）
set +e
node - "$REPORT_FILE" "$NOW" "$LOG_DIR" "$NO_FAIL" \
  "$BOOT_GUARD_STATUS" "$BOOT_GUARD_LOG" \
  "$BOOT_CONTRACT_STATUS" "$BOOT_CONTRACT_LOG" \
  "$CI_SCRIPTS_STATUS" "$CI_SCRIPTS_LOG" "$CI_SKIPPED" \
  "$PC_TYPE_STATUS" "$PC_TYPE_LOG" \
  "$PC_LINT_STATUS" "$PC_LINT_LOG" \
  "$PC_UNIT_STATUS" "$PC_UNIT_LOG" \
  "$PC_SMOKE_STATUS" "$PC_SMOKE_LOG" \
  "$PC_PATROL_STATUS" "$PC_PATROL_NOTE" "$PC_PATROL_JSON" "$PC_PATROL_LOG" \
  "$PC_UI_CHECK_STATUS" "$PC_UI_CHECK_LOG" \
  "$PC_AUDIT_STATUS" "$PC_AUDIT_LOG" \
  "$BOOT_FAST_STATUS" "$BOOT_FAST_LOG" \
  "$MUT_BOOT_STATUS" "$MUT_BOOT_LOG" \
  "$MUT_PC_STATUS" "$MUT_PC_LOG" \
  "$ECO_REPOS_STATUS" "$ECO_REPOS_LOG" "$ECO_REPOS_SKIPPED" <<'NODE'
const fs = require('node:fs')
const path = require('node:path')
const [
  reportFile, now, logDir, noFailStr,
  bootGuardStatus, bootGuardLog,
  bootContractStatus, bootContractLog,
  ciScriptsStatus, ciScriptsLog, ciSkipped,
  pcTypeStatus, pcTypeLog,
  pcLintStatus, pcLintLog,
  pcUnitStatus, pcUnitLog,
  pcSmokeStatus, pcSmokeLog,
  pcPatrolStatus, pcPatrolNote, pcPatrolJson, pcPatrolLog,
  pcUiCheckStatus, pcUiCheckLog,
  pcAuditStatus, pcAuditLog,
  bootFastStatus, bootFastLog,
  mutBootStatus, mutBootLog,
  mutPcStatus, mutPcLog,
  ecoReposStatus, ecoReposLog, ecoReposSkipped
] = process.argv.slice(2)

const noFail = noFailStr === '1'
const readFile = (p) => (p && fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '')
const stripAnsi = (s) => String(s || '').replace(/\x1b\[[0-9;]*m/g, '')
const escCell = (s) => stripAnsi(s).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()

// 提取 Maven / JUnit 真实失败类名与断言行（跳过 BUILD FAILURE / [Help 1] 与模块前缀噪音）
function extractJunitFailure(logPath) {
  const text = readFile(logPath)
  if (!text) return '日志为空'
  const stripPrefix = (l) => l.replace(/^\[[^\]]+\]\s*/g, '').replace(/^\[(?:ERROR|INFO|WARNING)\]\s*/g, '').trim()
  const lines = text.split('\n')
  const picked = []
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    if (/Failures:\s*$|Errors:\s*$/.test(raw)) {
      for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
        const orig = lines[j].trim()
        if (!orig || /\[INFO\]|BUILD FAILURE/.test(orig)) break
        const s = stripPrefix(orig)
        if (!s || /^Tests run:/.test(s)) break
        picked.push(s)
      }
    }
    if (picked.length >= 3) break
  }
  if (picked.length) return picked.slice(0, 3).join(' ; ').slice(0, 260)
  const fallback = lines
    .filter((l) => /<<<\s*(FAILURE|ERROR)!|AssertionFailedError|Exception/.test(l))
    .map(stripPrefix)
    .slice(0, 3)
    .join(' ; ')
  return (fallback || '请查看对应日志').slice(0, 260)
}

function extractTailMatching(logPath, re, maxLines = 4) {
  const text = readFile(logPath)
  if (!text) return '日志为空'
  const lines = text.split('\n').filter((l) => re.test(l))
  const chosen = lines.length ? lines.slice(0, maxLines) : text.trim().split('\n').slice(-maxLines)
  return chosen.join(' ; ').slice(0, 260)
}

// 读取旧报告中保留的历史记录（已完成 / 已阻塞）：用非转义竖线切列，且排除全绿占位行
const preservedRows = []
if (fs.existsSync(reportFile)) {
  const prev = fs.readFileSync(reportFile, 'utf8')
  for (const line of prev.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) continue
    const cols = trimmed
      .slice(1, -1)
      .split(/(?<!\\)\|/)
      .map((c) => c.trim())
    if (cols.length < 5) continue
    if (cols[0] === '-' && cols[1] === '-') continue
    if (cols[3] === '已完成' || cols[3] === '已阻塞') {
      const key = `${cols[1]}|${cols[2]}|${cols[3]}|${cols[4]}`
      if (!preservedRows.some((r) => r.key === key)) {
        preservedRows.push({ key, level: cols[1], summary: cols[2], status: cols[3], note: cols[4] })
      }
    }
  }
}

const activeItems = []
const addItem = (level, summary, note) => {
  activeItems.push({ level, summary: escCell(summary), status: '待处理', note: escCell(note) })
}

if (bootGuardStatus === 'FAIL') {
  addItem('P0', `[boot] 架构/i18n 守卫失败：${extractJunitFailure(bootGuardLog)}`, `日志: ${bootGuardLog}`)
}
const ciSkipNote = ciSkipped ? `SKIPPED（未执行）：${ciSkipped}` : ''
const ciSummary = ciScriptsStatus === 'PASS' ? '适用项全部通过'
  : [ciScriptsStatus === 'FAIL' ? '门禁失败，见队列' : '门禁未完成', ciSkipNote].filter(Boolean).join('；')
if (ciScriptsStatus === 'FAIL') {
  addItem('P0', `[ci] 仓内门禁脚本失败：${extractTailMatching(ciScriptsLog, /error|fail|缺失|mismatch/i)}`, `日志: ${ciScriptsLog}`)
} else if (ciScriptsStatus === 'SKIPPED') {
  addItem('P0', `[ci] 仓内门禁未完成，${ciSkipNote}`, `日志: ${ciScriptsLog}`)
}
const ecoSkipNote = ecoReposSkipped ? `SKIPPED（未执行）：${ecoReposSkipped}` : ''
const ecoSummary = ecoReposStatus === 'N/A' ? '未启用（加 --all-repos 开启）'
  : ecoReposStatus === 'PASS' ? '全生态 8 仓门禁通过'
  : [ecoReposStatus === 'FAIL' ? '多仓门禁存在失败，见队列' : '多仓门禁未完成', ecoSkipNote].filter(Boolean).join('；')
if (ecoReposStatus === 'FAIL') {
  addItem('P0', `[eco] 全生态多仓门禁失败：${extractTailMatching(ecoReposLog, /\[FAIL\]|error|fail/i)}`, `日志: ${ecoReposLog}`)
} else if (ecoReposStatus === 'SKIPPED') {
  addItem('P0', `[eco] 全生态多仓门禁未完成，${ecoSkipNote}`, `日志: ${ecoReposLog}`)
}
if (pcSmokeStatus === 'FAIL') {
  addItem('P0', `[pc] 黄金/交互/特性冒烟失败（test:smoke）：${extractTailMatching(pcSmokeLog, /Error:|Expected:|Received:|✘|failed/i)}`, `日志: ${pcSmokeLog}`)
}
if (pcUiCheckStatus === 'FAIL') {
  addItem('P0', `[pc] 真浏览器 UI 自检失败（test:ui-check）：${extractTailMatching(pcUiCheckLog, /Error:|Expected:|Received:|✘|failed/i)}`, `日志: ${pcUiCheckLog}`)
}
if (pcAuditStatus === 'FAIL') {
  addItem('P1', `[pc] 全路由交互验收失败（e2e-audit）：${extractTailMatching(pcAuditLog, /Error:|Expected:|Received:|✘|failed/i)}`, `日志: ${pcAuditLog}`)
}
if (bootFastStatus === 'FAIL') {
  addItem('P1', `[boot] -Pfast 单测存在失败：${extractJunitFailure(bootFastLog)}`, `日志: ${bootFastLog}`)
}
if (bootContractStatus === 'FAIL') {
  addItem('P1', `[boot] 契约清单红灯（DemoReadOnlyEndpointsTest）：${extractJunitFailure(bootContractLog)}`, `日志: ${bootContractLog}`)
}
if (pcTypeStatus === 'FAIL') {
  addItem('P1', `[pc] TypeScript 类型检查失败：${extractTailMatching(pcTypeLog, /error TS/i)}`, `日志: ${pcTypeLog}`)
}
if (pcLintStatus === 'FAIL') {
  addItem('P1', `[pc] ESLint 检查失败：${extractTailMatching(pcLintLog, /\berror\b|✖/i)}`, `日志: ${pcLintLog}`)
}
if (pcUnitStatus === 'FAIL') {
  addItem('P1', `[pc] Vitest 单测失败：${extractTailMatching(pcUnitLog, /FAIL|AssertionError|Expected/i)}`, `日志: ${pcUnitLog}`)
}

let patrolSummaryLine = `${pcPatrolStatus}（${pcPatrolNote}）`
if (pcPatrolStatus === 'DONE' && fs.existsSync(pcPatrolJson)) {
  const data = JSON.parse(fs.readFileSync(pcPatrolJson, 'utf8'))
  patrolSummaryLine = `巡检 ${data.totalRoutes} 页，通过 ${data.passedRoutes} 页，异常项 ${data.failedRoutes} 条`
  for (const issue of data.issues || []) {
    const hasHttp5xx = (issue.httpErrors || []).some((e) => /HTTP 5\d\d/.test(e))
    const hasBiz5xx = (issue.bizErrors || []).some((e) => /biz code=5\d\d/.test(e))
    const hasCrash =
      (issue.pageErrors || []).length > 0 ||
      Boolean(issue.blankContent) ||
      Boolean(issue.exceptionPage) ||
      issue.route === '__BOOT_LOGIN__'
    const parts = []
    if (issue.httpErrors?.length) parts.push(`HTTP: ${issue.httpErrors.join(', ')}`)
    if (issue.bizErrors?.length) parts.push(`Biz: ${issue.bizErrors.join(', ')}`)
    if (issue.requestFailures?.length) parts.push(`ReqFail: ${issue.requestFailures.join(', ')}`)
    if (issue.pageErrors?.length) parts.push(`PageError: ${issue.pageErrors.join(', ')}`)
    if (issue.consoleErrors?.length) parts.push(`Console: ${issue.consoleErrors.slice(0, 2).join(', ')}`)
    if (issue.errorToasts?.length) parts.push(`Toast: ${issue.errorToasts.slice(0, 2).join(', ')}`)
    if (issue.exceptionPage) parts.push(`异常页: ${issue.exceptionPage}`)
    if (issue.unexpectedRedirect) parts.push(`跳转: ${issue.unexpectedRedirect}`)
    if (issue.blankContent) parts.push(issue.blankContent)
    const level = hasHttp5xx || hasBiz5xx || hasCrash ? 'P0' : 'P1'
    addItem(level, `[pc 菜单] \`${issue.route}\`（${issue.title}）：${parts.join(' ; ')}`, `报告: ${pcPatrolJson}`)
  }
} else if (pcPatrolStatus === 'ERROR') {
  addItem('P0', `[pc] 全菜单无头巡检脚本异常/登录失败：${extractTailMatching(pcPatrolLog, /Error:|Expected:|Timeout|failed/i)}`, `日志: ${pcPatrolLog}`)
}

let mutBootSummary = '未启用（加 --with-mutation 开启）'
if (mutBootStatus === 'FAIL') {
  mutBootSummary = '执行失败'
  addItem('P1', `[boot] PITest 默认变异测试未达 100% 硬门禁或执行失败`, `日志: ${mutBootLog}`)
} else if (mutBootStatus === 'PASS') {
  const txt = readFile(mutBootLog)
  const m = txt.match(/Generated\s+(\d+)\s+mutations\s+Killed\s+(\d+)\s+\((\d+)%\)/)
  if (!m) {
    mutBootSummary = '得分解析失败（需核查日志）'
    addItem('P2', `[boot] PITest 得分无法解析，请核查输出格式`, `日志: ${mutBootLog}`)
  } else {
    mutBootSummary = `击杀 ${m[2]}/${m[1]}（${m[3]}%）`
    if (Number(m[3]) < 100) {
      addItem('P1', `[boot] 核心安全类 PITest 变异得分低于 100% 门禁（${m[3]}%，${m[2]}/${m[1]}）`, `日志: ${mutBootLog}`)
    }
  }
}

let mutPcSummary = '未启用（加 --with-mutation 开启）'
if (mutPcStatus === 'FAIL') {
  mutPcSummary = '执行失败'
  addItem('P1', `[pc] StrykerJS 默认变异测试低于硬门禁或执行失败`, `日志: ${mutPcLog}`)
} else if (mutPcStatus === 'PASS') {
  const txt = stripAnsi(readFile(mutPcLog))
  const m = txt.match(/All files\s*\|\s*([0-9.]+)/)
  if (!m) {
    mutPcSummary = '得分解析失败（需核查日志）'
    addItem('P2', `[pc] StrykerJS 得分无法解析，请核查输出格式`, `日志: ${mutPcLog}`)
  } else {
    mutPcSummary = `总分 ${m[1]}%`
    if (Number(m[1]) < 90) {
      addItem('P1', `[pc] 核心工具 StrykerJS 变异得分低于 90% 门禁（${m[1]}%）`, `日志: ${mutPcLog}`)
    }
  }
}

const order = { P0: 0, P1: 1, P2: 2 }
activeItems.sort((a, b) => order[a.level] - order[b.level])

const p0Count = activeItems.filter((x) => x.level === 'P0').length
const p1Count = activeItems.filter((x) => x.level === 'P1').length
const p2Count = activeItems.filter((x) => x.level === 'P2').length

const activeTable = activeItems.length
  ? activeItems
      .map((item, idx) => `| H${idx + 1} | ${item.level} | ${item.summary} | ${item.status} | ${item.note} |`)
      .join('\n')
  : '| - | - | （当前探针未发现待处理问题） | 已完成 | - |'

const historyTable = preservedRows.length
  ? preservedRows
      .map((item, idx) => `| R${idx + 1} | ${item.level} | ${item.summary} | ${item.status} | ${item.note} |`)
      .join('\n')
  : '| - | - | （暂无） | - | - |'

const md = `# mugsun 健康巡检报告（PATROL_REPORT）

> 最近巡检时间：${now} | 范围：${ecoReposStatus === 'N/A' ? '\`mugsun-boot\` + \`mugsun-pc\`' : '全系列生态仓（\`boot\`/\`pc\`/\`cloud\`/\`core\`/\`track\`/\`app\`/\`ui\`/\`sdk\`/\`start\`/\`docs\`）'} | 原始日志：\`${logDir}\`
> 待处理汇总：**P0 = ${p0Count}**，**P1 = ${p1Count}**，**P2 = ${p2Count}**

## 探针总览

| 探针 | 状态 | 摘要 | 日志 |
| --- | --- | --- | --- |
| 后端全 5 模块架构与 i18n 守卫 | ${bootGuardStatus} | ${bootGuardStatus === 'PASS' ? '全部守卫通过' : '存在失败，见队列'} | \`${path.basename(bootGuardLog)}\` |
| 后端契约清单（\`DemoReadOnlyEndpointsTest\`，\`-am\`） | ${bootContractStatus} | ${bootContractStatus === 'PASS' ? '契约同步' : '存在漂移红灯，见队列'} | \`${path.basename(bootContractLog)}\` |
| 仓内 CI 门禁（迁移守卫 + 离线图标 + 产物预算） | ${ciScriptsStatus} | ${escCell(ciSummary)} | \`${path.basename(ciScriptsLog)}\` |
| 前端 TypeScript（\`pnpm typecheck\`） | ${pcTypeStatus} | ${pcTypeStatus === 'PASS' ? '0 类型错误' : '存在 TS 错误'} | \`${path.basename(pcTypeLog)}\` |
| 前端 ESLint（\`pnpm lint\`） | ${pcLintStatus} | ${pcLintStatus === 'PASS' ? '0 报错' : '存在 lint 错误'} | \`${path.basename(pcLintLog)}\` |
| 前端单测（\`pnpm test\`） | ${pcUnitStatus} | ${pcUnitStatus === 'PASS' ? '全部通过' : '存在单测失败'} | \`${path.basename(pcUnitLog)}\` |
| 黄金/交互/特性冒烟（\`pnpm test:smoke\`） | ${pcSmokeStatus} | ${pcSmokeStatus === 'PASS' ? '全链路 0 报错' : pcSmokeStatus} | \`${path.basename(pcSmokeLog)}\` |
| 前端全菜单无头爬虫（\`pnpm test:patrol\`） | ${pcPatrolStatus} | ${patrolSummaryLine} | \`${path.basename(pcPatrolLog)}\` |
| 真浏览器四组合 UI 自检（\`--with-ui-check\`） | ${pcUiCheckStatus} | ${pcUiCheckStatus === 'SKIPPED' ? '未启用（加 --with-ui-check 开启）' : pcUiCheckStatus === 'PASS' ? '中/英 × 亮/暗 0 违例' : '存在失败，见队列'} | \`${path.basename(pcUiCheckLog)}\` |
| 全路由真实交互验收（\`--with-audit\`） | ${pcAuditStatus} | ${pcAuditStatus === 'SKIPPED' ? '未启用（加 --with-audit 开启）' : pcAuditStatus === 'PASS' ? '全组交互通过' : '存在失败，见队列'} | \`${path.basename(pcAuditLog)}\` |
| 后端全量快速单测（\`--with-fast\`） | ${bootFastStatus} | ${bootFastStatus === 'SKIPPED' ? '未启用' : bootFastStatus} | \`${path.basename(bootFastLog)}\` |
| 后端核心安全类 PITest（\`--with-mutation\`） | ${mutBootStatus} | ${mutBootSummary} | \`${path.basename(mutBootLog)}\` |
| 前端核心工具 StrykerJS（\`--with-mutation\`） | ${mutPcStatus} | ${mutPcSummary} | \`${path.basename(mutPcLog)}\` |
| 全生态多仓门禁（\`--all-repos\`） | ${ecoReposStatus} | ${escCell(ecoSummary)} | \`${path.basename(ecoReposLog)}\` |

## 待处理问题队列（与 mugsun-roadmap 共用统一状态表）

| 编号 | 级别 | 问题摘要 | 状态 | 产出 / 日志 / 阻塞说明 |
| --- | --- | --- | --- | --- |
${activeTable}

## 历史留痕（已完成 / 已阻塞，巡检重跑自动保留）

| 编号 | 级别 | 问题摘要 | 状态 | 产出 / 日志 / 阻塞说明 |
| --- | --- | --- | --- | --- |
${historyTable}
`

fs.writeFileSync(reportFile, md, 'utf8')
console.log(`[patrol] 已更新巡检报告：${reportFile}（P0=${p0Count}, P1=${p1Count}, P2=${p2Count}，保留历史=${preservedRows.length}）`)

if (!noFail) {
  if (p0Count > 0) process.exit(2)
  if (p1Count > 0) process.exit(1)
}
NODE
RC=$?
set -e
exit "$RC"
