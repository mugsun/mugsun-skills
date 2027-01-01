#!/usr/bin/env bash
set -euo pipefail
unset CDPATH
root=$(cd -P "$(dirname "$0")/.." && pwd -P)
sources="$root/skills"
# Retired names are opt-in. Never infer them from the destination.
LEGACY_SKILLS=(mugsun-design)
readonly LEGACY_SKILLS
[[ -d $sources && ! -L $sources ]] || { printf 'Invalid skills directory\n' >&2; exit 2; }

usage() {
  printf '%s\n' \
    'Usage: scripts/install.sh [options]' \
    '  --group stack|engineering|all    Filter skills (default: all)' \
    '  --skill NAME                    Select a skill, repeatable within the group' \
    '  --project DIR                   Project root for tool paths (default: .)' \
    '  --tool TOOL                     Add a project tool, repeatable, or all' \
    '    antigravity, codex (.agents/skills), claude, cursor, trae, qoder,' \
    '    windsurf, cline, roo, hbuilderx (.hbuilderx/uni-agent/skills)' \
    '  --target DIR                    Add an exact skills directory, repeatable' \
    '  --with-mcp                      Configure PROJECT/.mcp.json (Node.js)' \
    '  --with-hooks                    Configure PROJECT/.claude/hooks.json (Node.js)' \
    '  --symlink                       Link instead of copying' \
    '  --clean                         Remove selected installed directories or links' \
    '  --prune-legacy                  Also remove retired mugsun-design installations' \
    '  --dry-run                       Show operations without writing' \
    '  --list                          Print selected names and groups only' \
    '  --help                          Show this help' \
    'Default destination with no --tool or --target: PROJECT/.agents/skills.'
}

fail() {
  printf 'install.sh: %s\n' "$*" >&2
  exit 2
}

project=.
group=all
action=copy
dry_run=false
list=false
clean=false
prune_legacy=false
with_mcp=false
with_hooks=false
tools=()
requested=()
targets=()
while (( $# )); do
  case $1 in
    --group|--skill|--tool|--project|--target)
      [[ $# -ge 2 && -n $2 && $2 != --* ]] || fail "missing value for $1"
      case $1 in
        --group) group=$2 ;;
        --skill) requested+=("$2") ;;
        --tool) tools+=("$2") ;;
        --project) project=$2 ;;
        --target) targets+=("$2") ;;
      esac
      shift 2
      ;;
    --with-mcp) with_mcp=true; shift ;;
    --with-hooks) with_hooks=true; shift ;;
    --symlink) action=symlink; shift ;;
    --clean) clean=true; shift ;;
    --prune-legacy) prune_legacy=true; shift ;;
    --dry-run) dry_run=true; shift ;;
    --list) list=true; shift ;;
    --help|-h) usage; exit 0 ;;
    *) fail "unknown option: $1" ;;
  esac
done
case $group in stack|engineering|all) ;; *) fail "unknown group: $group" ;; esac
if $clean; then action=clean; fi

# Read only direct children of metadata in the opening YAML block.
skill_group() {
  awk '
    { sub(/\r$/, "") }
    NR == 1 { if ($0 != "---") exit 1; next }
    /^---$/ { exit }
    /^ *($|#)/ { next }
    /^[^ ]/ { meta = /^metadata: *(#.*)?$/; indent = 0; next }
    meta {
      match($0, /^ +/)
      if (!indent) indent = RLENGTH
      if (RLENGTH != indent || $0 !~ /^ +group: +/) next
      sub(/^ +group: +/, "")
      sub(/ +#.*/, "")
      sub(/ +$/, "")
      gsub(/^["\047]|["\047]$/, "")
      print
    }
  ' "$1"
}

for ((i=0; i<${#requested[@]}; i++)); do
  name=${requested[i]}
  [[ $name =~ ^mugsun-[a-z0-9]+(-[a-z0-9]+)*$ && -f $sources/$name/SKILL.md ]] ||
    fail "unknown skill: $name"
done

selected=()
groups=()
for src in "$sources"/mugsun-*; do
  [[ -d $src ]] || continue
  name=${src##*/}
  # The app owns its suffixed skills. The retired v1 name is opt-in only.
  case $name in mugsun-app-*|mugsun-design) continue ;; esac
  [[ ! -L $src && ! -L $src/SKILL.md && -f $src/SKILL.md &&
     $name =~ ^mugsun-[a-z0-9]+(-[a-z0-9]+)*$ ]] || fail "invalid skill: $name"
  kind=$(skill_group "$src/SKILL.md") || fail "cannot read $name"
  case $kind in stack|engineering) ;; *) fail "invalid metadata.group in $name" ;; esac
  [[ $group == all || $kind == "$group" ]] || continue
  if (( ${#requested[@]} )); then
    for ((i=0; i<${#requested[@]}; i++)); do
      [[ $name != "${requested[i]}" ]] || break
    done
    (( i < ${#requested[@]} )) || continue
  fi
  selected+=("$name")
  groups+=("$kind")
done
(( ${#selected[@]} )) || fail 'no matching skills'

# Listing reads the source catalog only. No project directory is required.
if $list; then
  for ((i=0; i<${#selected[@]}; i++)); do
    printf '%s\t%s\n' "${selected[i]}" "${groups[i]}"
  done
  exit 0
fi

# Keep arrays indexed for the Bash 3.2 shipped with macOS.
add_tool() {
  local tool=$1 part
  case $tool in
    all)
      for part in codex claude cursor trae qoder windsurf cline roo hbuilderx; do
        add_tool "$part"
      done
      return ;;
    antigravity|codex) part=.agents/skills ;;
    claude|cursor|trae|qoder|windsurf|cline|roo) part=".$tool/skills" ;;
    hbuilderx) part=.hbuilderx/uni-agent/skills ;;
    *) fail "unknown tool: $tool" ;;
  esac
  [[ ! -L "$project/${part%%/*}" ]] || fail "linked tool directory: $project/${part%%/*}"
  if [[ $tool == hbuilderx && -L "$project/.hbuilderx/uni-agent" ]]; then
    fail "linked uni-agent directory"
  fi
  targets+=("$project/$part")
}

if (( ${#targets[@]} + ${#tools[@]} == 0 )); then add_tool codex; fi
for ((i=0; i<${#tools[@]}; i++)); do add_tool "${tools[i]}"; done

# Resolve existing parents without creating anything, even for a dry run.
destination() {
  local path=$1 suffix= leaf
  [[ $path == /* ]] || path=$PWD/$path
  while [[ $path != / && $path == */ ]]; do path=${path%/}; done
  [[ ! -L $path ]] || fail "linked target: $path"
  while [[ ! -d $path ]]; do
    [[ ! -e $path && ! -L $path ]] || fail "invalid target: $path"
    leaf=${path##*/}
    case $leaf in
      ..) fail "unresolved parent in $1" ;;
      .|'') ;;
      *) suffix="/$leaf$suffix" ;;
    esac
    path=${path%/*}
    [[ -n $path ]] || path=/
  done
  path=$(cd -P "$path" && pwd -P) || fail "cannot access $path"
  path="${path%/}$suffix"
  case ${path:-/} in
    /|"$root"|"$root"/*) fail "unsafe destination: $1" ;;
  esac
  printf '%s\n' "$path"
}

dirs=()
for raw in "${targets[@]}"; do
  dir=$(destination "$raw")
  for ((i=0; i<${#dirs[@]}; i++)); do
    [[ $dir != "${dirs[i]}" ]] || continue 2
  done
  dirs+=("$dir")
done

# Check the link itself first, including dangling links. Do not follow it.
installed_skill() {
  [[ -L "$1" || ( -d "$1" && -f "$1/SKILL.md" && ! -L "$1/SKILL.md" ) ]]
}

# Only unlink an exact name. A symlink can point at an unrelated user skill.
remove_skill() {
  if [[ -L $1 ]]; then
    rm -f "$1"
  elif [[ -d $1 ]]; then
    rm -rf "$1"
  fi
}

# Preflight every destination before replacing any skill.
for dir in "${dirs[@]}"; do
  for name in "${selected[@]}"; do
    dst=$dir/$name
    if ! $clean && ! installed_skill "$dst" && [[ -e "$dst" ]]; then
      fail "refusing to replace non-skill: $dst"
    fi
  done
done

# The optional project configs reference this checkout even for copied skills.
if $with_mcp || $with_hooks; then
  project_root=$(destination "$project")
  if $with_hooks; then
    [[ ! -L "$project_root/.claude" ]] || fail "linked tool directory: $project_root/.claude"
  fi
  node "$root/scripts/install-harness.mjs" "$project_root" "$with_mcp" "$with_hooks" "$dry_run" "$clean"
fi

stage=
backup=
cleanup() {
  # An unsuccessful publish exits under set -e. Restore the old entry before
  # discarding the stage, including when the old entry is a dangling link.
  if [[ -n $backup ]]; then
    if [[ ! -e $backup/$name && ! -L $backup/$name ]]; then
      rmdir "$backup"
    elif [[ ! -e $dst && ! -L $dst ]] && mv "$backup/$name" "$dir/"; then
      rmdir "$backup"
    else
      printf 'could not restore %s, previous installation kept at %s\n' "$dst" "$backup/$name" >&2
    fi
  fi
  if [[ -n $stage ]]; then rm -rf "$stage"; fi
}
trap cleanup EXIT
for dir in "${dirs[@]}"; do
  for name in "${selected[@]}"; do
    dst=$dir/$name
    if $clean && ! installed_skill "$dst"; then
      continue
    fi
    if $dry_run; then
      printf 'dry-run %s %s\n' "$action" "$dst"
      continue
    fi
    if $clean; then
      remove_skill "$dst"
    else
      mkdir -p "$dir"
      stage=$(mktemp -d "$dir/.mugsun-install.XXXXXX")
      if [[ $action == symlink ]]; then
        ln -s "$sources/$name" "$stage/$name"
      else
        cp -R -P "$sources/$name" "$stage/$name"
      fi
      if installed_skill "$dst"; then
        backup=$(mktemp -d "$dir/.mugsun-backup.XXXXXX")
        mv "$dst" "$backup/$name"
      fi
      mv "$stage/$name" "$dst"
      if [[ -n $backup ]]; then
        rm -rf "$backup"
        backup=
      fi
      rmdir "$stage"
      stage=
    fi
    printf '%s %s\n' "$action" "$dst"
  done
done

# Finish all selected installations before retiring any v1 skill. As with clean,
# leave regular files and unrecognized directories alone.
if $prune_legacy; then
  for dir in "${dirs[@]}"; do
    for name in "${LEGACY_SKILLS[@]}"; do
      dst=$dir/$name
      installed_skill "$dst" || continue
      if $dry_run; then
        printf 'dry-run prune-legacy %s\n' "$dst"
      else
        remove_skill "$dst"
        printf 'prune-legacy %s\n' "$dst"
      fi
    done
  done
fi
