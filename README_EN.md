# mugsun-skills

[简体中文](./README.md) | [Docs](https://docs.mugsun.com/en/)

[![CI](https://github.com/mugsun/mugsun-skills/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mugsun/mugsun-skills/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

Skills that teach AI coding assistants the mugsun conventions. Once they are installed, the assistant follows those conventions when it designs a module, edits the docs, reviews code or commits in a mugsun repository.

The skills use the [Agent Skills](https://agentskills.io) format: one directory per skill, each holding a `SKILL.md`. The skill bodies are written in Chinese.

## Install

Copy the skill directories to where your assistant looks for skills. Claude Code reads `.claude/skills/` in your project:

```bash
git clone https://github.com/mugsun/mugsun-skills.git
mkdir -p your-project/.claude/skills
cp -r mugsun-skills/mugsun-* your-project/.claude/skills/
```

Cursor reads `.cursor/skills/`, so change the target directory. If you only want one skill, copy just that directory.

## Skills

There are no commands to remember. Tell the assistant what you want to do and it picks the matching skill.

| Skill | What it does | You can say |
| --- | --- | --- |
| [mugsun-design](./mugsun-design/SKILL.md) | Designs a new business module for mugsun-boot, from the table migration to the API and its permissions | "new module", "add entity" |
| [mugsun-doc](./mugsun-doc/SKILL.md) | Edits pages of docs.mugsun.com, Chinese and English together | "update docs" |
| [mugsun-audit](./mugsun-audit/SKILL.md) | Reviews a code change and grades each finding as blocker, suggestion or optional | "code review" |
| [mugsun-commit](./mugsun-commit/SKILL.md) | Writes the commit message, updates the CHANGELOG, checks the migration and branch rules | "commit", "push" |

## What a skill contains

All four `SKILL.md` files share one structure:

| Section | Content |
| --- | --- |
| 触发词 (triggers) | What the user says that should start the skill |
| 必问参数 (questions to ask) | What to confirm with the user before starting |
| 默认值 (defaults) | What to do when the user did not say |
| 不适用于 (out of scope) | What the skill does not cover |
| 步骤 (steps) | The procedure, step by step |
| 产出 (output) | What to hand over at the end |

For example, `mugsun-audit` ends with a verdict in this shape. It is translated here; the skill writes it in Chinese:

```text
Verdict: merge after changes (reviewed SHA: abc1234..def5678)
Blockers
- B1 src/xxx/Foo.java:42 The cross-tenant query is not wrapped in TenantContext.ignore. Fix: ...
Suggestions
- S1 ...
Optional
- O1 ...
Needs security review: yes / no (reason)
```

## Skills and AGENTS.md

The skills describe conventions shared by the repositories. The `AGENTS.md` at the root of each repository is more detailed, and it wins when the two disagree.

## Current limits

- The skill bodies are in Chinese only.
- The conventions apply to the mugsun repositories. They are not a general coding standard.

## Contributing

When you change a skill, check it against the current code and `AGENTS.md` of the repository it describes. Do not add conventions the code does not have.

Please read the [contributing guide](https://github.com/mugsun/.github/blob/main/CONTRIBUTING_EN.md) before you commit. Report security issues privately as described in [SECURITY.md](https://github.com/mugsun/.github/blob/main/SECURITY.md), and do not open a public issue.

## License

MIT, see [LICENSE](./LICENSE).
