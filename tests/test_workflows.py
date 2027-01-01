"""Check workflow shell and validation logic without accessing any remotes."""

import os
import re
import select
import shlex
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

if __package__:
    from .git_fixture import git, snapshot
else:
    from git_fixture import git, snapshot

ROOT = Path(__file__).resolve().parents[1]
MASK_SCRIPT = ROOT / "scripts/mask-mirror.py"
MAIN = "refs/remotes/origin/main"
BRANCH = "refs/heads/main"
RELEASE = "refs/tags/v1.0.0"
NOTES = "refs/tags/notes-1"


def mirror_blocks():
    # Extract the two literal shell blocks only. Never execute a hosted workflow.
    source = (ROOT / ".github/workflows/mirror-cn.yml").read_text()
    blocks = re.findall(r"^        run: \|\n((?:(?:          .*)?\n)+)", source + "\n", re.M)
    return [textwrap.dedent(block) for block in blocks]


class MirrorTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir="/tmp", prefix="mirror test ")
        self.addCleanup(tmp.cleanup)
        self.src = Path(tmp.name) / "source.git"
        self.dst = Path(tmp.name) / "mirror.git"
        for repo in (self.src, self.dst):
            repo.mkdir()
            git(repo, "init", "--bare", "-q")
        self.tip = snapshot(self.src, "a")
        git(self.src, "update-ref", MAIN, self.tip)

        blocks = mirror_blocks()
        self.assertEqual(len(blocks), 2)
        for script in blocks:
            command = script.split("git push ", 1)[1].split("2>&1 | ", 1)[0]
            args = shlex.split(command.replace("\\\n", " "))
            self.assertEqual(args[:2], ["--no-follow-tags", "$REMOTE_URL"])
            self.specs = args[2:]
            self.assertEqual(self.specs, [MAIN + ":" + BRANCH, "refs/tags/v*:refs/tags/v*"])

    def transfer(self, rejection=None):
        # Both jobs use identical refspecs. Drive Git's transport only against our bare fixture.
        result = git(self.src, "send-pack", str(self.dst), *self.specs, check=False)
        if rejection:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("[rejected]", result.stderr)
            self.assertIn(rejection, result.stderr)
        else:
            self.assertEqual(result.returncode, 0, result.stderr)
        refs = git(self.dst, "for-each-ref", "--format=%(refname) %(objectname)").stdout
        return dict(line.split() for line in refs.splitlines())

    def test_release_only_and_unrelated_tag_untouched(self):
        other = snapshot(self.dst, "b")
        git(self.dst, "update-ref", NOTES, other)
        git(self.src, "update-ref", NOTES, self.tip)
        git(self.src, "update-ref", RELEASE, self.tip)
        self.assertEqual(self.transfer(), {BRANCH: self.tip, RELEASE: self.tip, NOTES: other})

    def test_no_release_tags_still_fast_forwards_main(self):
        git(self.src, "update-ref", NOTES, self.tip)
        self.assertEqual(self.transfer(), {BRANCH: self.tip})
        newer = snapshot(self.src, "b", parent=self.tip)
        git(self.src, "update-ref", MAIN, newer)
        self.assertEqual(self.transfer(), {BRANCH: newer})

    def test_release_tag_divergence_rejected(self):
        git(self.src, "update-ref", RELEASE, self.tip)
        before = self.transfer()
        git(self.src, "update-ref", RELEASE, snapshot(self.src, "b"))
        self.assertEqual(self.transfer("v1.0.0"), before)

    def test_main_divergence_rejected(self):
        before = self.transfer()
        git(self.src, "update-ref", MAIN, snapshot(self.src, "b"))
        self.assertEqual(self.transfer("main"), before)

    def test_shell_syntax_and_binary_literal_masking(self):
        for script in mirror_blocks():
            subprocess.run(["bash", "-n"], input=script, text=True, check=True)
            self.assertTrue(script.startswith("set -euo pipefail\n"))
            self.assertIn('if [[ -z "${MIRROR_TOKEN//[[:space:]]/}" ]]; then', script)
            self.assertIn("python3 -IBS scripts/mask-mirror.py --register", script)
            self.assertIn('export GIT_ASKPASS="$ASKPASS"', script)
            self.assertNotIn("--force", script)
            self.assertNotIn("refs/tags/*", script)
            self.assertNotIn("sed ", script)
            filter_cmd = script.split("2>&1 | ", 1)[1].strip()
            self.assertEqual(filter_cmd, "python3 -IBS scripts/mask-mirror.py")
            self.assertNotIn("$MIRROR_TOKEN", filter_cmd)
            self.assertNotIn("${MIRROR_TOKEN}", filter_cmd)
            for token in (b"tok-a", b"a|b", b"a[b", b"a*b", b"a&b", b"a\\b", b"a%b", b"a\xfeb"):
                with self.subTest(token=token):
                    env = {"PATH": os.environ["PATH"], "MIRROR_TOKEN": token}
                    reg = subprocess.run(
                        [sys.executable, "-IBS", str(MASK_SCRIPT), "--register"],
                        cwd=ROOT, env=env, capture_output=True, check=True,
                    )
                    self.assertEqual(reg.stdout, b"::add-mask::" + token.replace(b"%", b"%25") + b"\n")
                    sample = b"\xffab " + token + b"\x80" + token + b" aab\n" + token + b"\xff"
                    result = subprocess.run(
                        ["bash", "-o", "pipefail", "-c", "(tee; exit 7) | " + filter_cmd],
                        cwd=ROOT, env=env, input=sample, capture_output=True,
                    )
                    self.assertEqual(result.returncode, 7, result.stderr)
                    self.assertEqual(result.stdout, b"\xffab ***\x80*** aab\n***\xff")

    def test_mirror_pipefail_and_token_guards(self):
        stub = r"""
fail_transfer() {
  printf 'error %s\n' "$MIRROR_TOKEN" >&2
  return 17
}
"""
        cases = [
            ("tok-a", 17, "::add-mask::tok-a\nerror ***\n"),
            ("", 0, "::notice::"),
            (" \t", 0, "::notice::"),
            ("\r\n \n", 0, "::notice::"),
            ("tok-a\n", 1, "::add-mask::tok-a\n::error::"),
            ("a|b\r\nv1", 1, "::add-mask::a|b\n::add-mask::v1\n::error::"),
        ]
        for shell in mirror_blocks():
            self.assertEqual(shell.count('git push --no-follow-tags "$REMOTE_URL"'), 1)
            script = stub + shell.replace(
                'git push --no-follow-tags "$REMOTE_URL"',
                'fail_transfer --no-follow-tags "$REMOTE_URL"',
            )
            self.assertNotIn("git push", script)
            for token, status, expected in cases:
                with self.subTest(token=token), tempfile.TemporaryDirectory() as tmp:
                    env = dict(
                        PATH=os.environ["PATH"], RUNNER_TEMP=tmp, MIRROR_TOKEN=token,
                        MIRROR_HOST="mirror.example.test", MIRROR_ORG="org",
                        MIRROR_USER="user", REPO_NAME="skills",
                    )
                    result = subprocess.run(
                        ["bash", "-c", script], cwd=ROOT, env=env,
                        text=True, capture_output=True,
                    )
                    self.assertEqual(result.returncode, status, result.stderr)
                    self.assertEqual(result.stderr, "")
                    if status == 17:
                        self.assertEqual(result.stdout, expected)
                    else:
                        self.assertTrue(result.stdout.startswith(expected), result.stdout)
                    self.assertEqual(list(Path(tmp).iterdir()), [])

    def test_mask_mirror_blank_and_multiline_tokens(self):
        command = [sys.executable, "-IBS", str(MASK_SCRIPT)]
        for token in ("", " \t", "\r\n \n"):
            for flags in ([], ["--register"]):
                with self.subTest(token=token, flags=flags):
                    result = subprocess.run(
                        [*command, *flags],
                        env={"PATH": os.environ["PATH"], "MIRROR_TOKEN": token},
                        input=b"v1", capture_output=True,
                    )
                    self.assertEqual(result.returncode, 1)
                    self.assertEqual(result.stdout, b"")
                    self.assertNotIn(b"v1", result.stderr)

        env = {"PATH": os.environ["PATH"], "MIRROR_TOKEN": "tok\r\ntok-a\n \t\nv%1\r"}
        mask = subprocess.check_output([*command, "--register"], env=env)
        self.assertEqual(mask, b"::add-mask::tok\n::add-mask::tok-a\n::add-mask::v%251\n")
        data = b"\xfftok-a\x00v%1\r\ntok\xfe"
        self.assertEqual(subprocess.check_output(command, env=env, input=data),
                         b"\xff***\x00***\r\n***\xfe")

        bad_flag = subprocess.run([*command, "--unknown"], env=env, capture_output=True)
        self.assertNotEqual(bad_flag.returncode, 0)

    def test_mask_mirror_streams_line_by_line(self):
        proc = subprocess.Popen(
            [sys.executable, "-IBS", str(MASK_SCRIPT)],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            env={"PATH": os.environ["PATH"], "MIRROR_TOKEN": "secret-stream-1"},
        )
        try:
            proc.stdin.write(b"line1 secret-stream-1\n")
            proc.stdin.flush()
            ready, _, _ = select.select([proc.stdout], [], [], 2.0)
            self.assertTrue(ready, "expected scrubbed line before EOF")
            self.assertEqual(proc.stdout.readline(), b"line1 ***\n")

            proc.stdin.write(b"line2 secret-stream-1\n")
            proc.stdin.close()
            self.assertEqual(proc.stdout.read(), b"line2 ***\n")
            self.assertEqual(proc.stderr.read(), b"")
            self.assertEqual(proc.wait(timeout=2.0), 0)
        finally:
            for stream in (proc.stdin, proc.stdout, proc.stderr):
                if stream and not stream.closed:
                    stream.close()
            if proc.poll() is None:
                proc.kill()
                proc.wait(timeout=2.0)
