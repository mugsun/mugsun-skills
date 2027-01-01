"""Small, local-only repositories for exercising Git's actual ref and index handling."""

import os
import subprocess


def git_env(repo):
    return {"PATH": os.environ["PATH"], "HOME": str(repo), "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_ALLOW_PROTOCOL": "file", "LC_ALL": "C"}


def git(repo, *args, data="", check=True):
    return subprocess.run(
        ["git", *args], cwd=repo, check=check, input=data, text=True,
        capture_output=True, timeout=15,
        env=git_env(repo),
    )


def snapshot(repo, label, parent=None, tree=None):
    """Build a synthetic revision in the fixture object store, with no working tree."""
    if tree is None:
        tree = git(repo, "hash-object", "-w", "-t", "tree", "--stdin").stdout.strip()
    parents = f"parent {parent}\n" if parent else ""
    actor = "a <a@example.test> 1234567890 +0000"
    body = f"tree {tree}\n{parents}author {actor}\ncommitter {actor}\n\n{label}\n"
    return git(repo, "hash-object", "-w", "-t", "commit", "--stdin", data=body).stdout.strip()
