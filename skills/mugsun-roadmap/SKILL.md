---
name: mugsun-roadmap
description: Tracks Mugsun milestones when resuming work across sessions. 更新 ROADMAP.md，核对上次进度、阻塞项和下一步。不用于单次任务拆解或学习计划。
license: MIT
metadata:
  author: mugsun
  version: "2.0.0"
  group: engineering
---

# Mugsun 跨会话里程碑

用于持续多个会话、需要保存进度的目标。先确认最终验收标准、现有进度文件、优先顺序和本轮范围。

单次实施步骤用 `mugsun-plan`，需求契约用 `mugsun-spec`。执行巡检用 `mugsun-patrol`，维护其问题队列时复用已有报告。

## 执行

1. 查找实际进度文件并与代码和提交核对。以用户指定位置优先。无文件时按项目约定确定位置，避免重复建表。
2. 每次只选一个未完成且可推进的里程碑，保留明确的阻塞条件。拆出目标、路径和验证命令。
3. 按[执行与交接约定](references/execution.md)选择串行或经授权的独立任务。按任务类型调用相应技能，常规计划无需先排错。
4. 每项完成或中断时立即写回状态、产出、证据、日期和下一步。以实际验证为准，有差异时更正并告知用户。
5. 复查最多一个进行中项目。无提交的里程碑以可核验产物和验收记录作为完成依据。

汇报本轮完成项、独立审查状态、阻塞解除条件和下一项可直接执行的动作。未授权的发布和删除操作不随进度更新执行。
