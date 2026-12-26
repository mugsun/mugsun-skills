# 贡献指南

感谢参与 `mugsun-skills` 的维护与改进。本仓库以 MIT 协议开源，版权归属
`北京定旭晨信息科技工作室 (mugsun)`，详见 [LICENSE](./LICENSE)。

安全漏洞请按 [SECURITY.md](./SECURITY.md) 私密报告，不要公开开 Issue。

## 贡献约定

- **默认分支**：`main`
- **提交信息**：遵循 Conventional Commits（`<type>(<scope>): <中文主题>`），主题不超过 50 字、句末无句号、不使用 emoji
- **变更日志**：用户可见改动同步记录到 [CHANGELOG.md](./CHANGELOG.md) 的 `## [Unreleased]` 下，每行不超过 80 字
- **与代码一致**：修改技能前须对照目标仓库最新源码与根目录 `AGENTS.md`，不写入代码里尚未实现的约定
- **目录规范**：每个技能为一个独立目录，包含 `SKILL.md`（带 YAML frontmatter 的 `name` 与 `description`，其中 `name` 与目录名一致）
- **脚本要求**：技能附带的脚本须保持可移植，不写死个人本机路径或内网地址，且能通过 `bash -n` 语法校验

## 本地检查

提交前建议在仓库根目录运行以下检查：

```bash
# 1. Shell 脚本语法检查
bash -n mugsun-patrol/scripts/run-patrol.sh

# 2. 技能 frontmatter 与 CHANGELOG 行宽检查
python3 - <<'PY'
from pathlib import Path
import sys

errors = []
for skill_dir in sorted(Path('.').glob('mugsun-*')):
    skill_md = skill_dir / 'SKILL.md'
    if not skill_md.is_file():
        errors.append(f'{skill_dir}: 缺少 SKILL.md')
        continue
    text = skill_md.read_text(encoding='utf-8')
    if not text.startswith('---\n') or f'\nname: {skill_dir.name}\n' not in text:
        errors.append(f'{skill_md}: frontmatter 缺少匹配的 name')
    if '\ndescription: ' not in text:
        errors.append(f'{skill_md}: frontmatter 缺少 description')

for idx, line in enumerate(Path('CHANGELOG.md').read_text(encoding='utf-8').splitlines(), 1):
    if len(line) > 80:
        errors.append(f'CHANGELOG.md:{idx}: 超过 80 字符 ({len(line)})')

if errors:
    print('\n'.join(errors), file=sys.stderr)
    sys.exit(1)
print('skills validation passed')
PY

# 3. 密钥扫描与链接检查（已安装 gitleaks / lychee 时）
gitleaks detect --no-git --source .
lychee --config lychee.toml --no-progress ./**/*.md
```

## 提交流程

1. Fork 本仓库并从 `main` 创建功能分支。
2. 完成修改后运行上述本地检查并更新 `CHANGELOG.md`。
3. 提交 Pull Request，在说明中写清改动原因与对照的目标仓库依据。
