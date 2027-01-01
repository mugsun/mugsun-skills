"""Validate the repository from its root using only the Python standard library.

SKILL.md uses a restricted YAML subset: string scalars and a single metadata
mapping. Do not expand aliases, tags, merge keys or implicit scalar types.
"""

import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote


VERSION = "2.0.0"
GROUP_COUNTS = {"stack": 10, "engineering": 10}
FIELDS = {"name", "description", "license", "compatibility", "allowed-tools", "metadata"}
NAME = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
CONTROL = re.compile(r"[\x00-\x1f\x7f-\x9f\ud800-\udfff\ufffe\uffff]")
NON_STRING = re.compile(
    r"~|null|true|false|yes|no|on|off|"
    r"[-+]?(?:0x[0-9a-f_]+|0b[01_]+|0o[0-7_]+|\.inf|\.nan|"
    r"(?:[0-9][0-9_]*(?:\.[0-9_]*)?|\.[0-9_]+)(?:e[-+]?[0-9_]+)?|"
    r"[0-9][0-9_]*(?::[0-5]?[0-9])+(?:\.[0-9_]*)?)|"
    r"[0-9]{4}-[0-9]{1,2}-[0-9]{1,2}(?:[T ].*)?", re.I
)
ENTRY = re.compile(r"""( *)("(?:\\.|[^"\\])*"|'(?:''|[^'])*'|[^'"].*?):(?: +(.*))?""")
PLUGIN_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json"
MARKET_SCHEMA = "https://anthropic.com/claude-code/marketplace.schema.json"


def scalar(value):
    if value.startswith('"'):
        text, end = json.JSONDecoder().raw_decode(value)
        if value[end:] and not re.fullmatch(r" +#.*", value[end:]):
            raise ValueError("双引号后有多余内容")
    elif value.startswith("'"):
        match = re.fullmatch(r"'((?:[^']|'')*)'(?: +#.*)?", value)
        if not match:
            raise ValueError("单引号字符串无效")
        text = match[1].replace("''", "'")
    else:
        text = re.split(r" +#", value, maxsplit=1)[0]
        if (not text or text[0] in "[]{}#,&*!|>%@`" or
                re.search(r"(?:^[-?]|:)(?: |$)", text)):
            raise ValueError("需要 YAML 字符串，特殊字符请用引号包裹")
        if NON_STRING.fullmatch(text):
            raise ValueError("非字符串值需要引号")
    if CONTROL.search(text):
        raise ValueError("字符串中不允许控制字符")
    return text


def block(lines, i, parent_indent, style):
    """Read an indented literal or folded scalar, preserving internal blank lines."""
    content = []
    indent = None
    leading_spaces = 0
    while i < len(lines):
        line = lines[i]
        spaces = len(line) - len(line.lstrip(" "))
        if line.strip() and spaces <= parent_indent:
            break
        if not line.strip():
            if indent is None:
                leading_spaces = max(leading_spaces, spaces)
            content.append("")
        else:
            if indent is None:
                indent = spaces
            if spaces < indent or spaces < leading_spaces:
                raise ValueError("多行字符串缩进错误")
            content.append(line[indent:])
        i += 1

    text = "\n".join(content)
    if style.startswith(">"):
        text = re.sub(r"(?m)(^[^ \n].*?)(\n+)(?=[^ \n])",
                      lambda m: m[1] + (" " if len(m[2]) == 1 else m[2][1:]), text)
    if style.endswith("+"):
        text += "\n" if content else ""
    else:
        text = text.rstrip("\n")
        if text and not style.endswith("-"):
            text += "\n"
    return text, i


def frontmatter(text):
    lines = text.split("\n")
    if lines[0] != "---" or "---" not in lines[1:]:
        raise ValueError("缺少 YAML frontmatter")
    end = lines.index("---", 1)
    body = "\n".join(lines[end + 1:])
    lines = lines[1:end]
    if any(CONTROL.search(line) for line in lines):
        raise ValueError("YAML 元数据中不允许制表符或控制字符")

    fields = {}
    in_metadata = False
    nested_indent = None
    i = 0
    while i < len(lines):
        line = lines[i]
        i += 1
        if not line.strip() or line.lstrip(" ").startswith("#"):
            continue
        entry = ENTRY.fullmatch(line)
        if not entry:
            raise ValueError(f"第 {i + 1} 行不是有效的 YAML 字段")
        indent = len(entry[1])
        key = scalar(entry[2].rstrip(" "))
        value = (entry[3] or "").strip(" ")
        if indent:
            if not in_metadata or (nested_indent is not None and indent != nested_indent):
                raise ValueError(f"第 {i + 1} 行仅允许一级 metadata 子字段")
            nested_indent = indent
            target = fields["metadata"]
        else:
            if key not in FIELDS:
                raise ValueError(f"未知字段 {key}")
            in_metadata = key == "metadata"
            target = fields
        if not key or key == "<<":
            raise ValueError("无效的 YAML 字段名")
        if key in target:
            raise ValueError(f"重复字段 {key}")
        if not indent and in_metadata:
            if value and not value.startswith("#"):
                raise ValueError("metadata 必须是缩进的字符串映射")
            fields[key] = {}
        elif re.fullmatch(r"[|>][-+]?(?: +#.*)?", value):
            target[key], i = block(lines, i, indent, value.split()[0])
        else:
            target[key] = scalar(value)
    if "metadata" in fields and not fields["metadata"]:
        raise ValueError("metadata 必须包含子字段")
    return fields, body


# Resolve links and inline code paths within each skill's own references.
LINK = re.compile(r"(\]\(\s*|^\s*\[[^\]]+\]:\s*|\x60)<?([^\x60>\s)#?]+)", re.M)


def validate_links(skill, path, text):
    # Also reject literal ../mugsun-skills/ mentions outside Markdown links.
    decoded = unquote(text).replace("\\", "/")
    if "../" in decoded:
        raise ValueError(f"{path.name}: 禁止上级目录路径 (../)")
    references = skill / "references"
    for marker, ref in LINK.findall(text):
        relative = Path(unquote(ref).replace("\\", "/"))
        if ".." in relative.parts:
            raise ValueError(f"{path.name}: 禁止上级目录链接 {ref}")
        if relative.parts[:1] == ("references",):
            target = skill / relative
        elif (path.parent != skill and marker != "\x60" and
              ref.endswith(".md") and "://" not in ref):
            target = path.parent / relative
        else:
            continue
        if (target.is_symlink() or references.resolve() not in target.resolve().parents
                or not target.is_file()):
            raise ValueError(f"{path.name}: 无效 references/ 链接 {ref}")


def validate_skill(skill):
    path = skill / "SKILL.md"
    if skill.is_symlink() or path.is_symlink():
        raise ValueError("技能目录与 SKILL.md 不允许符号链接")
    raw = path.read_bytes()
    text = raw.decode("utf-8").replace("\r\n", "\n")
    fields, _ = frontmatter(text)
    name = fields.get("name", "")
    if name != skill.name or len(name) > 64 or not NAME.fullmatch(name):
        raise ValueError(f"name 必须匹配目录 {skill.name}，使用小写字母、数字和单连字符，最多 64 字符")
    description = fields.get("description", "")
    if not description.strip() or len(description) > 1024:
        raise ValueError("description 必须非空且不超过 1024 字符")
    if "compatibility" in fields and not 1 <= len(fields["compatibility"]) <= 500:
        raise ValueError("compatibility 必须为 1 至 500 字符")
    metadata = fields.get("metadata", {})
    group = metadata.get("group")
    if group not in GROUP_COUNTS:
        raise ValueError("metadata.group 必须为 stack 或 engineering")
    if (fields.get("license") != "MIT" or metadata.get("author") != "mugsun" or
            metadata.get("version") != VERSION):
        raise ValueError(f"需要 MIT、metadata.author mugsun 和 metadata.version {VERSION}")
    if len(text.splitlines()) > 80 or len(raw) > 6000:
        raise ValueError(f"{group} SKILL.md 超过 80 行或 6000 字节")
    references = skill / "references"
    if references.is_symlink() or (references.exists() and not references.is_dir()):
        raise ValueError("references/ 必须为本地目录")
    validate_links(skill, path, text)
    for ref in sorted(references.rglob("*.md")):
        if ref.is_symlink() or references.resolve() not in ref.resolve().parents:
            raise ValueError(f"无效参考文档 {ref.name}")
        validate_links(skill, ref, ref.read_text(encoding="utf-8"))
    return group


def unique_object(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError(f"重复 JSON 字段 {key}")
        obj[key] = value
    return obj


def invalid_constant(value):
    raise ValueError(f"非法 JSON 常量 {value}")


def local_file(path):
    target = Path(path)
    if target.is_absolute() or ".." in target.parts or "\\" in path:
        raise ValueError(f"非法本地路径 {path}")
    if any(p.is_symlink() for p in (*target.parents, target)) or not target.is_file():
        raise ValueError(f"文件缺失或含符号链接 {path}")
    return target


def read_object(path):
    data = json.loads(local_file(path).read_text(encoding="utf-8"), object_pairs_hook=unique_object,
                      parse_constant=invalid_constant)
    if not isinstance(data, dict):
        raise ValueError(f"{path} 需要 JSON 对象")
    return data


def validate_harness(plugin):
    configs = {}
    for field, path in (("hooks", "./hooks/hooks.json"), ("mcpServers", "./.mcp.json")):
        if plugin.get(field) != path:
            raise ValueError(f"{field} 必须引用 {path}")
        try:
            configs[field] = read_object(path)
        except ValueError as error:
            raise ValueError(f"{path}: {error}") from error
    servers = configs["mcpServers"].get("mcpServers")
    server = servers.get("mugsun") if isinstance(servers, dict) else None
    prefix = "${CLAUDE_PLUGIN_ROOT}/"
    script = prefix + "mcp/mugsun-mcp-server.mjs"
    if not isinstance(server, dict) or server.get("command") != "node" or server.get("args") != [script]:
        raise ValueError(f".mcp.json 需要 mcpServers.mugsun 指向 node {script}")
    local_file(script[len(prefix):])

    hooks = configs["hooks"].get("hooks")
    events = hooks.get("PostToolUse") if isinstance(hooks, dict) else None
    guard = "scripts/post-edit-guard.mjs"
    command = f'node "${{CLAUDE_PLUGIN_ROOT}}/{guard}"'
    if not isinstance(events, list) or not events:
        raise ValueError("hooks/hooks.json 需要 PostToolUse 数组")
    for event in events:
        if not isinstance(event, dict) or event.get("matcher") != "Write|Edit|MultiEdit":
            raise ValueError("hooks/hooks.json 需要匹配 Write|Edit|MultiEdit")
        actions = event.get("hooks")
        if not isinstance(actions, list) or not actions or not all(
            isinstance(action, dict) and action.get("type") == "command" and action.get("command") == command
            for action in actions
        ):
            raise ValueError(f"hooks/hooks.json 需要指向 {guard} 的 command")
    local_file(guard)


def manifest(path):
    data = read_object(path)
    if data.get("name") != "mugsun-skills":
        raise ValueError(f"{path} 需要 mugsun-skills 清单对象")
    return data


def validate_manifests(skills):
    plugin = manifest("plugin.json")
    market = manifest(".claude-plugin/marketplace.json")
    if plugin.get("$schema") != PLUGIN_SCHEMA or market.get("$schema") != MARKET_SCHEMA:
        raise ValueError("清单 $schema 不匹配")
    if plugin.get("author") != {"name": "mugsun"}:
        raise ValueError('plugin.json 的 author 必须为 {"name": "mugsun"}')
    if market.get("owner") != {"name": "mugsun"}:
        raise ValueError('marketplace.json 的 owner 必须为 {"name": "mugsun"}')
    metadata = market.get("metadata")
    if not isinstance(metadata, dict) or not isinstance(market.get("plugins"), list):
        raise ValueError("marketplace.json 需要 metadata 对象和 plugins 列表")
    for data in (plugin, metadata):
        if not isinstance(data.get("description"), str) or not data["description"].strip():
            raise ValueError("清单缺少 description")
    version = plugin.get("version")
    if version != VERSION or version != metadata.get("version"):
        raise ValueError("清单 version 不匹配")
    if "skills" in plugin:
        raise ValueError("plugin.json 自动发现 skills/，不支持 skills 字段")

    validate_harness(plugin)
    remaining = {f"mugsun-{kind}": size for kind, size in GROUP_COUNTS.items()}
    seen = set()
    for entry in market["plugins"]:
        if not isinstance(entry, dict) or not isinstance(entry.get("name"), str):
            raise ValueError("插件必须包含 name")
        name = entry["name"]
        if name not in remaining:
            raise ValueError(f"重复或未知插件 {name}")
        expected = remaining.pop(name)
        if name == "mugsun-stack":
            for field in ("hooks", "mcpServers"):
                if entry.get(field) != plugin[field]:
                    raise ValueError(f"{name} 的 {field} 必须与 plugin.json 一致")
        if entry.get("source") != "./" or entry.get("strict") is not False:
            raise ValueError(f"{name} 必须使用 source ./ 和 strict false")
        if not isinstance(entry.get("skills"), list):
            raise ValueError(f"{name} 缺少 skills 列表")
        if len(entry["skills"]) != expected:
            raise ValueError(f"{name} 必须登记 {expected} 个技能")
        for path in entry["skills"]:
            if not isinstance(path, str) or path not in skills:
                raise ValueError(f"{name} 无效技能路径 {path}")
            if path in seen:
                raise ValueError(f"重复登记技能 {path}")
            seen.add(path)
            group = skills[path]
            if group is not None and f"mugsun-{group}" != name:
                raise ValueError(f"{path} metadata.group 与 {name} 不匹配")
    if remaining:
        raise ValueError(f"缺少插件 {sorted(remaining)}")
    if skills.keys() - seen:
        raise ValueError(f"未登记技能 {sorted(skills.keys() - seen)}")


def main():
    errors = []
    for stray in sorted(Path(".").glob("mugsun-*")):
        errors.append(f"{stray}: 根目录不允许 mugsun-* 技能，请移入 skills/")
    root = Path("skills")
    if root.is_symlink():
        sys.exit("skills/ 不允许符号链接")
    skills = {}
    for skill in sorted(root.glob("mugsun-*")):
        if not skill.is_dir() and not skill.is_symlink():
            continue
        key = f"./{skill}"
        skills[key] = None
        try:
            skills[key] = validate_skill(skill)
        except (OSError, ValueError, RuntimeError) as error:
            errors.append(f"{skill}/SKILL.md: {error}")
    if len(skills) != sum(GROUP_COUNTS.values()):
        errors.append(f"skills/ 需要 {sum(GROUP_COUNTS.values())} 个技能，找到 {len(skills)} 个")
    try:
        validate_manifests(skills)
    except (OSError, ValueError, RecursionError) as error:
        errors.append(f"plugin.json / .claude-plugin/marketplace.json: {error}")

    changelog = Path("CHANGELOG.md")
    try:
        lines = changelog.read_text(encoding="utf-8").splitlines()
        for number, line in enumerate(lines, 1):
            if len(line) > 80:
                errors.append(f"{changelog}:{number}: 超过 80 字符 ({len(line)})")
    except (OSError, UnicodeError) as error:
        errors.append(f"{changelog}: {error}")
    if errors:
        sys.exit("\n".join(errors))
    print(f"validated {len(skills)} skills and {changelog} "
          f"({len(lines)} lines, max {max(map(len, lines), default=0)}/80)")


if __name__ == "__main__":
    main()
