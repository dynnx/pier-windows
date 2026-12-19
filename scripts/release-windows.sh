#!/bin/bash
# Releases Pier for Windows to its own GitHub (dynnx/pier-windows), where the app's updater finds it
# (src/lib/updater/plus.ts, src-tauri/src/plus_update.rs). Runs on the Mac, with a Pier-Setup.exe
# that scripts/windows-build.ps1 -Public made on a Windows PC.
#
#   scripts/release-windows.sh beta   --setup FILE [--dry-run]   pre-release (Beta channel only)
#   scripts/release-windows.sh public --setup FILE [--dry-run]   normal release (everyone)
#     --prepare     only make the files in build-windows/release/<tag>; nothing leaves this Mac
#     --prepared    publish the files --prepare made (no --setup needed)
#
# The version is the one in src-tauri/tauri.windows-plus.conf.json: set it there before building,
# X.Y.Z-beta.N for beta and X.Y.Z for public. A setup of another version, or one that was not built
# with -Public, is refused, so keep Pier-Setup.exe.txt next to the setup.
#
# It signs the setup for the updater with ~/.tauri/harbor-plus.key, writes latest.json for
# windows-x86_64, pushes only the tag, creates the GitHub release with every file, and last of all
# pushes `main` of the `windows` remote. install-windows.ps1 goes along as install.ps1.
#
# It refuses to publish unless HARBOR_RELEASE_OK=1 is set, so nothing releases by accident.
# --dry-run prints every step and changes nothing. The updater key is not a Windows code signing
# certificate: Windows still shows its "unknown publisher" warning.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"

REPO="dynnx/pier-windows"
REMOTE="${HARBOR_PLUS_WINDOWS_REMOTE:-windows}"
CONF="src-tauri/tauri.windows-plus.conf.json"
KEY="$HOME/.tauri/harbor-plus.key"
KEY_PASSWORD_FILE="$HOME/.tauri/harbor-plus.password"

channel="" setup="" dry=0 stage=all
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) dry=1 ;;
    --prepare) stage=prepare ;;
    --prepared) stage=publish ;;
    --setup) setup="${2:-}"; shift ;;
    beta | public) channel="$1" ;;
    -h | --help) sed -n '2,24p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  [ $# -eq 0 ] || shift
done
[ -n "$channel" ] || { echo "usage: scripts/release-windows.sh beta|public --setup FILE [--dry-run | --prepare | --prepared]" >&2; exit 2; }
if [ "$dry" = 0 ] && [ "$stage" != prepare ] && [ "${HARBOR_RELEASE_OK:-}" != 1 ]; then
  echo "Refusing to release without --dry-run or --prepare. Set HARBOR_RELEASE_OK=1 to release for real." >&2
  exit 1
fi

step() { echo "==> $*"; }
run() {
  if [ "$dry" = 1 ]; then printf '    would run:'; printf ' %q' "$@"; echo; else "$@"; fi
}
# A dry run goes on past what is missing, so it can show every step.
need() {
  if [ "$dry" = 1 ]; then echo "    note: $*"; else echo "$*" >&2; exit 1; fi
}

version="$(node -p "require('./$CONF').version")"
if [ "$channel" = beta ]; then
  [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+-beta\.[0-9]+$ ]] || need "A beta needs X.Y.Z-beta.N in $CONF, it has $version"
else
  [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || need "A public release needs X.Y.Z in $CONF, it has $version"
fi
tag="v$version"
step "Pier $version for Windows ($channel, tag $tag, repo $REPO)"

[ -f "$KEY" ] || { echo "Missing updater key $KEY" >&2; exit 1; }
[ -f "$KEY_PASSWORD_FILE" ] || { echo "Missing $KEY_PASSWORD_FILE" >&2; exit 1; }
if [ "$stage" != prepare ]; then
  remote_url="$(git remote get-url "$REMOTE" 2>/dev/null || true)"
  [[ "$remote_url" == *"github.com"*"$REPO"* ]] ||
    need "Remote '$REMOTE' must point at github.com/$REPO (now: ${remote_url:-missing}). Add it with: git remote add $REMOTE https://github.com/$REPO.git"
  grep -q "$REPO" README.md || need "README.md is not the one for Windows, and it becomes the page of $REPO"
fi
if [ "$dry" = 0 ] && [ "$stage" != prepare ]; then
  gh repo view "$REPO" --json visibility -q .visibility | grep -qx PUBLIC ||
    echo "warning: $REPO is not public; installed apps cannot download this update." >&2
  # The Mac's releases use the same version names in this repository, so only the remote counts.
  if [ -n "$(git ls-remote --tags "$REMOTE" "refs/tags/$tag")" ]; then echo "$REPO already has $tag" >&2; exit 1; fi
  if [ "${ALLOW_DIRTY:-}" != 1 ] && [ -n "$(git status --porcelain)" ]; then
    echo "Commit your changes first (or set ALLOW_DIRTY=1), so the release matches the code." >&2; exit 1
  fi
fi

# Is this file the public setup of this very version?
check_setup() {
  node -e '
    const fs = require("fs");
    const [file, version, note] = process.argv.slice(1);
    const bytes = fs.readFileSync(file);
    const stop = (why) => { console.error(`${file}: ${why}`); process.exit(1); };
    if (bytes.toString("latin1", 0, 2) !== "MZ") stop("not a Windows program");
    // Version details are UTF-16 pairs: the name, padding, the value.
    const value = (name) => {
      const key = Buffer.from(`${name}\0`, "utf16le");
      const at = bytes.indexOf(key);
      if (at < 0) return "";
      return bytes.toString("utf16le", at + key.length, at + key.length + 200).replace(/^\0+/, "").split("\0")[0].trim();
    };
    if (value("ProductName") !== "Pier") stop(`it installs "${value("ProductName")}", not Pier`);
    if (value("ProductVersion") !== version) stop(`it is version "${value("ProductVersion")}", not ${version}`);
    const said = fs.existsSync(note) ? fs.readFileSync(note, "utf8") : "";
    if (!said.startsWith("public build")) stop(`${note} does not say it was built with -Public`);
    const hash = require("crypto").createHash("sha256").update(bytes).digest("hex");
    if (!said.toLowerCase().includes(hash)) stop("it changed after it was built");
  ' "$1" "$version" "$2"
}

out="$root/build-windows/release/$tag"
files=(Pier-Setup.exe Pier-Setup.exe.sig install.ps1 latest.json)

if [ "$stage" = publish ]; then
  step "Use the files in $out"
  for file in "${files[@]}"; do
    [ -f "$out/$file" ] || need "Missing $out/$file: run with --prepare first"
  done
  if [ "$dry" = 0 ]; then
    check_setup "$out/Pier-Setup.exe" "$out/.Pier-Setup.exe.txt"
    [ "$(node -p "require('$out/latest.json').version")" = "$version" ] || { echo "latest.json is for another version" >&2; exit 1; }
  fi
else
  step "Check the setup"
  if [ -f "$setup" ]; then check_setup "$setup" "$setup.txt"; else need "Give the Pier-Setup.exe of scripts/windows-build.ps1 -Public with --setup FILE"; fi

  step "Collect the release files in $out"
  run rm -rf "$out"
  run mkdir -p "$out"
  run cp "$setup" "$out/Pier-Setup.exe"
  run cp "$setup.txt" "$out/.Pier-Setup.exe.txt"
  run cp install-windows.ps1 "$out/install.ps1"
  if [ "$dry" = 1 ]; then
    echo "    would sign Pier-Setup.exe with $KEY"
    echo "    would write $out/latest.json (windows-x86_64) pointing at https://github.com/$REPO/releases/download/$tag/"
  else
    TAURI_SIGNING_PRIVATE_KEY_PATH="$KEY" TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$(cat "$KEY_PASSWORD_FILE")" \
      npx --yes pnpm@11.9.0 tauri signer sign "$out/Pier-Setup.exe" >/dev/null
    notes="Pier $version"
    [ -n "${HARBOR_RELEASE_NOTES:-}" ] && [ -f "$HARBOR_RELEASE_NOTES" ] && notes="$(cat "$HARBOR_RELEASE_NOTES")"
    step "Write latest.json (windows-x86_64)"
    node -e '
      const fs = require("fs");
      const [dir, version, notes, url] = process.argv.slice(1);
      const signature = fs.readFileSync(`${dir}/Pier-Setup.exe.sig`, "utf8").trim();
      const manifest = {
        version,
        notes,
        pub_date: new Date().toISOString(),
        platforms: { "windows-x86_64": { signature, url: `${url}/Pier-Setup.exe` } },
      };
      fs.writeFileSync(`${dir}/latest.json`, JSON.stringify(manifest, null, 2) + "\n");
    ' "$out" "$version" "$notes" "https://github.com/$REPO/releases/download/$tag"
  fi
fi
if [ "$stage" = prepare ]; then
  step "Ready in $out. Publish with: HARBOR_RELEASE_OK=1 scripts/release-windows.sh $channel --prepared"
  exit 0
fi

# No tag in this repository: the Mac's release of the same version already uses that name here.
step "Push the tag"
run git push "$REMOTE" "HEAD:refs/tags/$tag"

step "Create the GitHub release"
flags=(--repo "$REPO" --verify-tag --title "Pier $version")
if [ -n "${HARBOR_RELEASE_NOTES:-}" ]; then flags+=(--notes-file "$HARBOR_RELEASE_NOTES"); else flags+=(--notes "Pier $version for Windows"); fi
if [ "$channel" = beta ]; then flags+=(--prerelease --latest=false); else flags+=(--latest); fi
run gh release create "$tag" "${flags[@]}" "${files[@]/#/$out/}"

step "Show the new code and README"
run git push "$REMOTE" HEAD:refs/heads/main

step "Done: https://github.com/$REPO/releases/tag/$tag"
