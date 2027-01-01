---
name: mugsun-patrol
description: Checks Mugsun project health when running Git checks or an E2E patrol. 执行仓库巡检与全菜单体检，按 P0/P1/P2 报告失败和跳过的探针。不用于变更评审或单点故障诊断。
license: MIT
compatibility: Bash, Node.js and Git. Boot probes use Maven and a JDK. PC probes use pnpm and curl.
metadata:
  author: mugsun
  version: "2.0.0"
  group: engineering
---

# Mugsun 项目巡检

默认只出报告。先确认目标目录和适用技术栈，只有用户明确授权清理指定范围时才改业务代码。

单个已知故障入口先用 `mugsun-debug`。只读评审改动用 `mugsun-audit`。新模块设计不在巡检范围内。

1. 从本技能目录执行 `bash scripts/run-patrol.sh --help`。从源码或指向源码的软链接调用时，显式设置 `MUGSUN_ROOT` 为目标项目或多仓工作区。
2. 核对[目标、开关和探针](references/probes.md)。默认自动识别 Boot、PC 或两者。普通 Git 项目只做工作区及暂存区检查，不能据此宣称全栈绿灯。
3. 读取报告中的实际范围、未执行项、优先级及日志。默认报告为 `MUGSUN_ROOT/PATROL_REPORT.md`。输出目录必须存在。
4. 汇报实际命令、退出码和未验证边界。仅巡检时到此结束。需要浏览器验收时使用[视觉检查指引](references/visual-review.md)。

## 已授权的修复批次

1. 保留原有工作，按 P0、P1、P2 顺序一次认领一项。更新五列状态表，避免并发重写同一份报告。
2. 先定位根因再用 `mugsun-tdd` 补回归。查找同类问题，超出授权范围的另列。两轮未收敛就仅撤回失败实验，记为已阻塞并说明原因。
3. 由独立只读审查者核对契约、质量与新鲜实证。未完成审查时保留待验状态。仅在获准提交后执行 `mugsun-commit`。
4. 回写产出或提交标识，重跑同范围探针，对比问题数和未执行项。不得通过缩小检查范围制造改善。
