#!/usr/bin/env bash
# scripts/release/cut in a throwaway repository, with gh stood in for: the
# branch it pushes names the tag plugin-releases.yml makes, and its commit moves
# the version in package.json and its lock, names the changelog's section for
# it and runs the plug-in's manifest and listing builds. A second cut of the
# same version is refused.

set -euo pipefail

cut="$(cd "$(dirname "$0")" && pwd)/cut"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

git init --quiet --bare --initial-branch=main "$work/origin.git"
git init --quiet --initial-branch=main "$work/repo"
cd "$work/repo"
git config user.name test
git config user.email test@example.invalid
git remote add origin "$work/origin.git"

dir=plugins/demo
mkdir -p "$dir" registry/sources
echo 1.2.3 >registry/sources/demo
# The builds leave a mark of having run, as the real ones rewrite the manifest
# and the registry source.
cat >"$dir/package.json" <<'EOF'
{
  "name": "initiative-demo",
  "version": "1.2.3",
  "private": true,
  "scripts": {
    "manifest": "node -e \"require('fs').writeFileSync('built', require('./package.json').version)\"",
    "listing": "node -e \"require('fs').writeFileSync('../../registry/sources/demo', require('./package.json').version)\""
  }
}
EOF
cat >"$dir/package-lock.json" <<'EOF'
{
  "name": "initiative-demo",
  "version": "1.2.3",
  "lockfileVersion": 3,
  "requires": true,
  "packages": {
    "": {
      "name": "initiative-demo",
      "version": "1.2.3"
    }
  }
}
EOF
echo '{"default_name": "Demo"}' >"$dir/manifest.json"
printf '# Changelog\n\n## [Unreleased]\n\n### Added\n\n- New.\n\n## [1.2.3]\n\n- Old.\n' >"$dir/CHANGELOG.md"
git add -A
git commit --quiet -m one
git push --quiet origin main

mkdir "$work/bin"
printf '#!/bin/sh\necho https://example.invalid/pull/1\n' >"$work/bin/gh"
chmod +x "$work/bin/gh"

PATH="$work/bin:$PATH" "$cut" demo minor >/dev/null

[[ "$(git branch --show-current)" == main ]] || fail "cut did not return to main"
ref=origin/release/demo-plugin-v1.3.0
git rev-parse --quiet --verify "$ref" >/dev/null || fail "no $ref on origin"
version() { git show "$ref:$dir/$1" | node -e 'const j = JSON.parse(require("fs").readFileSync(0, "utf8")); process.stdout.write(j.version + " " + (j.packages?.[""]?.version ?? ""))'; }
[[ "$(version package.json)" == "1.3.0 " ]] || fail "package.json's version is not 1.3.0"
[[ "$(version package-lock.json)" == "1.3.0 1.3.0" ]] || fail "package-lock.json's versions are not 1.3.0"
[[ "$(git show "$ref:$dir/built")" == 1.3.0 ]] || fail "the manifest build did not run at 1.3.0"
[[ "$(git show "$ref:registry/sources/demo")" == 1.3.0 ]] || fail "the listing build did not run at 1.3.0"
expected="$(printf '## [Unreleased]\n\n## [1.3.0]\n\n### Added\n\n- New.\n\n## [1.2.3]')"
[[ "$(git show "$ref:$dir/CHANGELOG.md")" == *"$expected"* ]] || fail "the changelog's section is not named 1.3.0"
[[ "$(git log -1 --format=%s "$ref")" == "Release the Demo plug-in as 1.3.0" ]] || fail "the commit is not 'Release the Demo plug-in as 1.3.0'"

if PATH="$work/bin:$PATH" "$cut" demo minor >/dev/null 2>&1; then
  fail "a second cut of 1.3.0 was not refused"
fi

echo "ok: cut pushes release/demo-plugin-v1.3.0 with its version, changelog and builds"
