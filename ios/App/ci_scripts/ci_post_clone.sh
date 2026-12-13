#!/usr/bin/env bash
# Xcode Cloud runs this immediately after cloning, before package resolution.
#
# CapApp-SPM/Package.swift references plugins by local path into node_modules/
# (e.g. ../../../node_modules/@capacitor/geolocation). node_modules/ is not
# committed, so without this script resolution fails and the archive never
# starts. This also produces dist/ and copies it to ios/App/App/public, which
# likewise is not committed.
#
# This build has never succeeded on Xcode Cloud (red since 2026-05-03). Three
# rounds of fixes were made without ever reading the failure log, because the log
# is only retrievable through the App Store Connect UI. The environment probe
# below exists so the next run names the cause on its own: it prints what the
# image actually provides before anything can fail. Read the probe block first,
# in Build Report -> Archive - iOS -> Custom Scripts.
#
# Verified locally from a clean clone (2026-07-29): bun install -> bun run build
# -> npx cap sync ios all succeed, and Package.swift regenerates byte-identical.
# The repo half is sound; only the toolchain bootstrap below is unproven on CI.
set -eu
set -x

export HOMEBREW_NO_INSTALL_CLEANUP=TRUE
export HOMEBREW_NO_AUTO_UPDATE=1

cd "${CI_PRIMARY_REPOSITORY_PATH:-"$(cd "$(dirname "$0")/../../.." && pwd)"}"

# ─── Environment probe ────────────────────────────────────────────────────────
# Diagnostics only; never allowed to fail the build.
{
  set +x
  echo "===== CI ENVIRONMENT PROBE ====="
  echo "macOS:     $(sw_vers -productVersion 2>/dev/null || echo unknown)"
  echo "arch:      $(uname -m)"
  echo "pwd:       $(pwd)"
  echo "PATH:      $PATH"
  echo "brew:      $(command -v brew || echo ABSENT)"
  echo "node:      $(command -v node || echo ABSENT) $(node --version 2>/dev/null || true)"
  echo "npm:       $(command -v npm || echo ABSENT) $(npm --version 2>/dev/null || true)"
  echo "bun:       $(command -v bun || echo ABSENT) $(bun --version 2>/dev/null || true)"
  echo "curl:      $(command -v curl || echo ABSENT)"
  echo "xcode:     $(xcodebuild -version 2>/dev/null | head -1 || echo unknown)"
  echo "================================"
  set -x
} || true

# ─── Node ─────────────────────────────────────────────────────────────────────
# Capacitor 8's CLI is a Node program (needs >= 20). Prefer Homebrew when the
# image provides it, but fall back to the official binary tarball so the build
# does not depend on Homebrew existing at all — that assumption was never
# checked against the actual image, and `brew: ABSENT` in the probe above would
# have explained every failure so far.
if ! command -v node >/dev/null 2>&1; then
  if command -v brew >/dev/null 2>&1; then
    brew install node
  else
    NODE_VERSION=v22.11.0
    if [ "$(uname -m)" = "arm64" ]; then NODE_ARCH="darwin-arm64"; else NODE_ARCH="darwin-x64"; fi
    curl -fsSL "https://nodejs.org/dist/${NODE_VERSION}/node-${NODE_VERSION}-${NODE_ARCH}.tar.xz" -o /tmp/node.tar.xz
    mkdir -p "$HOME/.node"
    tar -xJf /tmp/node.tar.xz -C "$HOME/.node" --strip-components=1
    export PATH="$HOME/.node/bin:$PATH"
  fi
fi
node --version

# ─── bun ──────────────────────────────────────────────────────────────────────
# bun.lock is this repo's only lockfile (package-lock.json is gitignored), so
# npm ci cannot work. The version is pinned to the one that wrote bun.lock so CI
# resolves what a local install resolves — this matters because `cap sync`
# compiles the resolved Capacitor version into the native binary, and an
# unpinned CI could ship a runtime nobody has tested.
BUN_VERSION="1.3.14"
if ! command -v bun >/dev/null 2>&1; then
  curl -fsSL https://bun.sh/install | bash -s "bun-v${BUN_VERSION}"
  export BUN_INSTALL="$HOME/.bun"
  export PATH="$BUN_INSTALL/bin:$PATH"
fi
bun --version

bun install

bun run build           # vite build -> dist/
npx cap sync ios        # dist/ -> ios/App/App/public, and regenerates Package.swift

# Fail loudly and specifically if the two artefacts this script exists to produce
# are still missing. A bare exit code told us nothing across three builds.
test -d node_modules/@capacitor/geolocation \
  || { echo "FATAL: node_modules/@capacitor/geolocation absent — Package.swift's local path dependency cannot resolve"; exit 1; }
test -d ios/App/App/public \
  || { echo "FATAL: ios/App/App/public absent — cap sync did not copy the web build"; exit 1; }
echo "ci_post_clone.sh completed: node_modules and App/public are in place"
