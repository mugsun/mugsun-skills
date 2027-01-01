# 贡献指南

感谢参与 `mugsun-skills` 的维护与改进。本仓库以 MIT 协议开源，版权归属
`北京定旭晨信息科技工作室 (mugsun)`，详见 [LICENSE](./LICENSE)。

安全漏洞请按 [SECURITY.md](./SECURITY.md) 私密报告，不要公开开 Issue。

## 贡献约定

- 从默认分支 `main` 创建功能分支。修改技能前，核对目标仓库的源码、测试和根目录 `AGENTS.md`。
- 提交信息遵循 Conventional Commits，格式为 `<type>(<scope>): <中文主题>`。主题不超过 50 字，句末无句号，不使用 emoji。
- 用户可见的改动写入 [CHANGELOG.md](./CHANGELOG.md) 的 `## [Unreleased]` 分组，每行不超过 80 个字符。

## v2.0.0 技能结构

每套技能只维护一份源码，位于 `skills/mugsun-*/`。以 [mugsun-patrol](./skills/mugsun-patrol/SKILL.md) 为例，按渐进式披露组织内容。

1. `SKILL.md` 写适用范围、执行顺序、交接条件和验收方法。含 YAML 头在内，整个文件最多 80 行、6,000 字节（UTF-8）、1,500 个估算 token。
2. `references/` 放详细规则、长示例与检查表。从入口用技能内的相对路径链接，例如 `references/probes.md`。交接其他技能时只写技能名。禁止上级目录路径、跨技能相对链接和依赖相邻技能仓的路径。
3. `scripts/` 放可独立运行的工具。保持脚本可移植，避免写死本机路径或内网地址。保留执行权限，在 `tests/` 为行为变化补充回归测试。

### 元数据与分组

- `name` 与目录名相同。`description` 用第三人称写中英双语触发场景和概念边界，建议 100–155 个字符。具体的技能分派留在正文。
- 声明 `license: MIT`。在 `metadata` 下写 `author: mugsun`、`version: "2.0.0"` 和 `group: stack` 或 `group: engineering`。依赖特定工具时用 `compatibility` 说明。
- [plugin.json](./plugin.json) 通过 `skills/` 自动发现技能，无需手写技能列表。
- 在 [.claude-plugin/marketplace.json](./.claude-plugin/marketplace.json) 中按组登记 `./skills/<name>`，每项只登记一次。当前 `mugsun-stack` 有 9 套，`mugsun-engineering` 有 10 套。两份清单的版本须一致。
- 全目录按每套技能的 `name` 和 `description` 两行合并估算，合计不超过 1,450 个 token。每个非 ASCII 字符计 1，ASCII 字符总数除以 4 后向上取整。描述余弦相似度达到 0.18 时复核触发边界。

## 本地检查

在仓库根目录运行。两个 Shell 脚本分别做语法检查。[校验器](./scripts/validate_skills.py) 检查技能结构、清单和日志行宽。另按上面的预算复核入口与描述。

```bash
bash -n scripts/install.sh && bash -n skills/mugsun-patrol/scripts/run-patrol.sh
python3 -IBS - <<'PY'
import ast
from pathlib import Path

files = [Path("skills/mugsun-db/scripts/convert-new.py")]
for folder in ("scripts", "tests"):
    files.extend(sorted(Path(folder).glob("*.py")))
for path in files:
    ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
PY
python3 -IBS scripts/validate_skills.py
python3 -B -S -m unittest discover -s tests -v
```

检查本地发现结果时，运行 `npx -y skills add . --list`，核对列出的 19 个名称。已安装 gitleaks 和 lychee 时，还可在本地检查历史和 Markdown 链接。

```bash
gitleaks git --log-opts="--all" --redact --no-banner --exit-code 1 .
lychee --config lychee.toml --no-progress './**/*.md'
```

## 提交 Pull Request

从 Fork 的功能分支提交 Pull Request。说明改动原因、对应的源码或测试依据和已运行的检查。若有跳过项，写明原因和影响范围。
