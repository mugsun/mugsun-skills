# mugsun-skills

[English](./README_EN.md) | [文档](https://docs.mugsun.com/)

[![CI](https://github.com/mugsun/mugsun-skills/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mugsun/mugsun-skills/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

给 AI 编程助手用的 mugsun 技能包（`v1.0.0`）。装上以后，助手在 mugsun 的仓库里规划任务、设计模块、写多库迁移、排查问题、改文档、审代码和提交时，会按 mugsun 的工程约定执行。

技能采用 [Agent Skills](https://agentskills.io) 格式，每个技能是一个目录，里面有一份 `SKILL.md`。

## 安装

把技能目录复制到助手读取技能的位置。Claude Code 读的是项目里的 `.claude/skills/`：

```bash
git clone https://github.com/mugsun/mugsun-skills.git
mkdir -p your-project/.claude/skills
cp -r mugsun-skills/mugsun-* your-project/.claude/skills/
```

Cursor 读的是 `.cursor/skills/`，把上面的目标目录换掉即可。只想要其中一个技能时，只复制那一个目录。

## 有哪些技能

装好后不用记命令。直接对助手说要做的事，它会自己选用对应的技能。

| 技能 | 做什么 | 可以这样说 |
| --- | --- | --- |
| [mugsun-plan](./mugsun-plan/SKILL.md) | 把一句话需求拆成任务清单，先出待确认的计划，不写代码 | 「先列个计划」「拆任务」 |
| [mugsun-spec](./mugsun-spec/SKILL.md) | 先写规格并确认，再交给 mugsun-design 实施 | 「先写规格」「定接口契约」 |
| [mugsun-roadmap](./mugsun-roadmap/SKILL.md) | 把大目标拆成里程碑，维护进度文件，支持子 Agent 隔离推进与独立双审 | 「做路线图」「接着上次的进度」 |
| [mugsun-design](./mugsun-design/SKILL.md) | 为 mugsun-boot 设计新的业务模块，从建表迁移到接口和权限 | 「新建模块」「加一张业务表」 |
| [mugsun-db](./mugsun-db/SKILL.md) | 写 Flyway 六方言同号迁移、保留字/列宽约束、公共列和租户内唯一键，只管数据库层 | 「写迁移」「加一列」「唯一键怎么定」 |
| [mugsun-tdd](./mugsun-tdd/SKILL.md) | 红-绿-重构 TDD 硬纪律（先跑出真实红灯测试再写实现，高危类补变异测试） | 「用 TDD」「先写测试再改」 |
| [mugsun-debug](./mugsun-debug/SKILL.md) | 系统化根因排错（先复现取证与单假设验证，最多 2 轮重试刹车，修完焊守卫） | 「排查」「为什么报错」「修这个 bug」 |
| [mugsun-patrol](./mugsun-patrol/SKILL.md) | 确定性健康巡检雷达（后端守卫+契约+前端静态/单测+在线冒烟生成 `PATROL_REPORT.md`）并按 P0/P1/P2 修复 | 「巡检」「体检」「自己找问题」「自动清 P0」 |
| [mugsun-doc](./mugsun-doc/SKILL.md) | 修改文档站 docs.mugsun.com 的页面，中英文一起改 | 「更新文档」「补一页文档」 |
| [mugsun-audit](./mugsun-audit/SKILL.md) | 审查代码改动，按阻塞、建议、可选三级给出结论 | 「审一下」「能不能合」 |
| [mugsun-commit](./mugsun-commit/SKILL.md) | 写提交信息，更新 CHANGELOG，检查迁移和分支规则 | 「提交」「推上去」 |

## 技能里写了什么

各份 `SKILL.md` 的结构相同：

| 小节 | 内容 |
| --- | --- |
| 触发词 | 用户说什么话时使用这个技能 |
| 必问参数 | 动手前要向用户确认的事 |
| 默认值 | 用户没说时按什么做 |
| 不适用于 | 哪些事不归这个技能 |
| 步骤 | 一步一步怎么做 |
| 产出 | 做完要交付什么 |

例如 `mugsun-audit` 最后给出的审查结论是这个样子：

```text
结论：改后合（审查 SHA：abc1234..def5678）
阻塞
- B1 src/xxx/Foo.java:42 跨租户查询没有包在 TenantContext.ignore 里。改法：……
建议
- S1 ……
可选
- O1 ……
需要安全审查：是 / 否（原因）
```

## 和 AGENTS.md 的关系

技能写的是各仓库通用的约定。每个仓库根目录的 `AGENTS.md` 写得更细，两者不一致时以 `AGENTS.md` 为准。

## 目前的限制

- 技能正文只有中文。
- 技能里的约定只针对 mugsun 的仓库，不是通用的编码规范。

## 参与贡献

改技能时，请对照对应仓库现在的代码和 `AGENTS.md`，不要写代码里没有的约定。

提交前请读[贡献指南](./CONTRIBUTING.md)，变更历史见 [CHANGELOG.md](./CHANGELOG.md)。安全问题请按 [SECURITY.md](./SECURITY.md) 私下报告，不要开公开 Issue。

## 许可

MIT，见 [LICENSE](./LICENSE)。
