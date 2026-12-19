#!/bin/bash
# Builds only the web half of Pier for Windows (dist/) on a Mac or Linux computer, so a Windows PC
# with little memory can skip it:
#   scripts/windows-web.sh                       here
#   scripts/windows-build.ps1 ... -SkipWeb       there, with this dist/ copied along
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=10240}"
export VITE_HARBOR_PLUS=1 VITE_HARBOR_PLUS_REPO=dynnx/pier-windows HARBOR_BUILD_ID=pier
VITE_HARBOR_PLUS_VERSION="$(node -p "require('./src-tauri/tauri.windows-plus.conf.json').version")"
export VITE_HARBOR_PLUS_VERSION
npx --yes pnpm@11.9.0 build
node scripts/windows-scan-paths.mjs --forbid "$PWD" --forbid "$HOME" dist
printf '%s\n' "$VITE_HARBOR_PLUS_VERSION" >dist/.pier-windows-web
echo "Built dist/ of Pier $VITE_HARBOR_PLUS_VERSION for Windows"
