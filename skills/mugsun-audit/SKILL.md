---
name: mugsun-audit
description: Reviews Mugsun diffs when a pull request needs a read-only merge verdict. 只读审查 PR 与分支差异，标注文件行号、阻塞项和缺失的测试证据。不负责改代码或发版。
license: MIT
metadata:
  author: mugsun
  version: "2.0.0"
  group: engineering
---

# Mugsun 只读代码审查

确定仓库、基线与目标修订、改动类型和现有 CI 证据。对工作区差异注明是否包含暂存区。全程不改代码、不提交、不推送。

创建提交或发布交给 `mugsun-commit`。主动项目体检交给 `mugsun-patrol`。普通文案可按仓库规则简审，安全文档与有视觉影响的样式仍需相应证据。

## 执行

1. 列出提交和改动文件，读差异及相关上下文，按目标仓约定核对需求、兼容性、回归风险和遗漏测试。
2. 根据[分领域门禁](references/review-gates.md)检查实际命中的规则。区分强制约束、工程建议和个人偏好。
3. 核实验证记录对应当前修订。涉及 UI 时检查实际状态证据。涉及认证、租户、密钥、依赖、公开 API 或 CI 时标记独立安全审查要求。
4. 对系统性问题查找同类风险，指出受影响范围和可复现的验证办法。缺少必要实证时明确阻塞条件。

按阻塞、建议、可选排序，每条写明文件行号、影响、证据和改法。给出审查范围、可合或改后合或不可合的结论、剩余风险和需补的独立审查。无发现时也说明验证边界。
