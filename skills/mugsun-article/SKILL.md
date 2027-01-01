---
name: mugsun-article
description: Writes Mugsun technical articles when sharing a release, benchmark or case study. 撰写公众号、掘金、知乎和独立博客稿，按渠道导出。不用于官网指南或双语文档同步。
license: MIT
compatibility: Markdown by default. Optional exports use a browser, Mermaid CLI or Wenyan CLI as needed.
metadata:
  author: mugsun
  version: "2.0.0"
  group: engineering
---

# 技术文章与渠道交付

先确定读者、核心论点、素材和目标渠道。默认交付 Markdown 主稿和证据清单，其他文件按需导出。官网、演示指南与双语技术文档交 `mugsun-doc`，生产源为 `mugsun-docs`。禁止修改归档仓 `mugsun-site` 或向其发布稿件。

## 写作与交付

1. 把事实与推断分开。记录版本、路径、实测条件、结果和局限。缺证据的数字删去或标待实测。
2. 从具体问题切入，尽早给出结论。围绕读者能复现的步骤说明取舍、结果和边界。只写有依据的经历。
3. 按[渠道导出与发布前检查](references/channel-export-gates.md)选择截图和图表。仅为指定渠道启用相应导出工具，在本地副本中转换、预览。
4. **任何远端操作前**逐稿检查隐私、事实、链接和图片等资产。任一项未通过或未核实，只交付本地待修稿。修订后重新检查。
5. 全部通过且取得相应授权后才上传素材或发送远端草稿。复核远端副本后，凭明确的发布授权公开发布。仅要求本地稿时不外发。

交付清单区分已生成、已预览、受限、未验证和已发布。缺工具时保留主稿，说明受影响的产物。
