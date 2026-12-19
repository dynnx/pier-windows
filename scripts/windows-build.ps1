#Requires -Version 5.1
<#
Builds Pier for Windows and its installer, Pier-Setup.exe.

  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows-build.ps1 -WorkRoot C:\pb -Jobs 2

  -Check     a test build, "Pier Check", with its own ID, data and install folder, that a script can
             ask questions (src-tauri\src\check_door.rs). It claims no links and no file types.
  -Public    the build for a release: also stops when a built file names a folder of this PC.
  -SkipWeb   use the dist\ that scripts/windows-web.sh made on another computer. The web half is the
             part that needs the most memory.

Everything this makes or downloads (Rust, Node, Python, Git, Java, .NET, caches, temporary files and
the build itself) stays under -WorkRoot, so this source folder must be inside it too, for example
C:\pb\src. Keep -WorkRoot short and without spaces. scripts\windows-clean.ps1 removes it all again.

The one thing it cannot bring along is Microsoft's C++ compiler: it stops and says what is missing.
#>
param(
  [Parameter(Mandatory = $true)][string]$WorkRoot,
  [int]$Jobs = 2,
  [int]$NodeMemoryMB = 4096,
  [switch]$Check,
  [switch]$Public,
  [switch]$SkipWeb
)
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$repo = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot)).TrimEnd('\')
$work = [IO.Path]::GetFullPath($WorkRoot).TrimEnd('\')
$realProfile = $env:USERPROFILE

function Stop-Build([string]$Message) { throw $Message }
function Step([string]$Message) { Write-Host ''; Write-Host "== $Message" }

if (-not [Environment]::Is64BitOperatingSystem) { Stop-Build 'This needs 64-bit Windows.' }
if ($Check -and $Public) { Stop-Build 'Use -Check or -Public, not both.' }
if ($Jobs -lt 1) { Stop-Build '-Jobs must be 1 or more.' }
if ($work.Length -le 3) { Stop-Build '-WorkRoot must be a folder, not a whole drive.' }
if ($work -match '\s') { Stop-Build '-WorkRoot must not have spaces in it: the compilers trip over them.' }
if ($work.Length -gt 30) { Write-Warning 'A long -WorkRoot can hit Windows'' 260 character path limit. C:\pb is safer.' }
if (-not $repo.StartsWith("$work\", [StringComparison]::OrdinalIgnoreCase)) {
  Stop-Build "The source folder $repo is not inside $work. Put it there, so everything can be removed in one go."
}

function Run {
  param([string]$Exe, [string[]]$Arguments = @(), [string]$In = $repo)
  Push-Location -LiteralPath $In
  try {
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { Stop-Build "$(Split-Path -Leaf $Exe) $($Arguments -join ' ') failed ($LASTEXITCODE)" }
  } finally { Pop-Location }
}
function New-Folder([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { New-Item -ItemType Directory -Path $Path -Force | Out-Null }
}
function Write-Text([string]$Path, [string]$Text) {
  # Windows PowerShell's own UTF-8 output starts with a mark that JSON readers refuse.
  [IO.File]::WriteAllText($Path, $Text, (New-Object Text.UTF8Encoding($false)))
}

$tools = "$work\tools"; $bin = "$tools\bin"; $cache = "$work\cache"; $userHome = "$work\home"; $out = "$work\out"
foreach ($dir in $work, $tools, $bin, $cache, "$work\downloads", "$work\tmp", $userHome, "$userHome\AppData\Roaming", "$userHome\AppData\Local", $out) {
  New-Folder $dir
}
# Notes which of the usual tool folders already existed, so cleaning up never takes someone else's.
& "$PSScriptRoot\windows-clean.ps1" -WorkRoot $work -Record

# ---- Everything below writes only under the work folder ----
$vars = @{
  USERPROFILE = $userHome; HOME = $userHome
  APPDATA = "$userHome\AppData\Roaming"; LOCALAPPDATA = "$userHome\AppData\Local"
  TEMP = "$work\tmp"; TMP = "$work\tmp"; TMPDIR = "$work\tmp"
  CARGO_HOME = "$tools\cargo"; RUSTUP_HOME = "$tools\rustup"; RUSTUP_INIT_SKIP_PATH_CHECK = 'yes'
  npm_config_cache = "$cache\npm"; npm_config_store_dir = "$cache\pnpm-store"; pnpm_config_store_dir = "$cache\pnpm-store"; npm_config_update_notifier = 'false'
  PNPM_HOME = "$cache\pnpm"; COREPACK_HOME = "$cache\corepack"; XDG_CACHE_HOME = "$cache\xdg"
  XDG_DATA_HOME = "$cache\xdg-data"; XDG_STATE_HOME = "$cache\xdg-state"; XDG_CONFIG_HOME = "$cache\xdg-config"
  PIP_CACHE_DIR = "$cache\pip"; PYINSTALLER_CONFIG_DIR = "$cache\pyinstaller"; PYTHONNOUSERSITE = '1'
  HARBOR_CAPSTAN_CACHE = "$cache\capstan-jdk"; HARBOR_CAPSTAN_JDK = "$tools\jdk"; JAVA_HOME = "$tools\jdk"
  DOTNET_CLI_HOME = "$cache\dotnet"; DOTNET_CLI_TELEMETRY_OPTOUT = '1'; DOTNET_NOLOGO = '1'
  DOTNET_SKIP_FIRST_TIME_EXPERIENCE = '1'; DOTNET_ADD_GLOBAL_TOOLS_TO_PATH = 'false'; DOTNET_GENERATE_ASPNET_CERTIFICATE = 'false'
  NUGET_PACKAGES = "$cache\nuget"; NUGET_HTTP_CACHE_PATH = "$cache\nuget-http"; NUGET_SCRATCH = "$work\tmp\nuget"
  MSBUILDDISABLENODEREUSE = '1'; DOTNET_CLI_USE_MSBUILD_SERVER = '0'; UseSharedCompilation = 'false'
  GIT_CONFIG_GLOBAL = "$userHome\gitconfig"; GIT_CONFIG_NOSYSTEM = '1'; GIT_TERMINAL_PROMPT = '0'
  # Memory: the build PC also runs other things.
  CARGO_BUILD_JOBS = "$Jobs"; CMAKE_BUILD_PARALLEL_LEVEL = "$Jobs"; CARGO_INCREMENTAL = '0'
  NODE_OPTIONS = "--max-old-space-size=$NodeMemoryMB"
  CMAKE_GENERATOR = 'Visual Studio 17 2022'
}
foreach ($name in $vars.Keys) { Set-Item -LiteralPath "Env:$name" -Value $vars[$name] }
foreach ($name in 'CARGO_TARGET_DIR', 'HARBOR_CAPSTAN_OPTIONAL', 'HARBOR_CAPSTAN_SRC', 'LIBCLANG_PATH', 'TAURI_CONFIG', 'TAURI_SIGNING_PRIVATE_KEY', 'PYTHONHOME', 'PYTHONPATH') {
  Remove-Item -LiteralPath "Env:$name" -ErrorAction SilentlyContinue
}
Write-Text "$userHome\gitconfig" "[core]`n`tautocrlf = false`n`tlongpaths = true`n[advice]`n`tdetachedHead = false`n"
$system = "$env:SystemRoot\System32"
$env:PATH = @($bin, "$tools\node", "$tools\git\cmd", "$tools\python", "$tools\cmake\bin", "$tools\cargo\bin", "$tools\dotnet", "$tools\jdk\bin",
  $system, $env:SystemRoot, "$system\Wbem", "$system\WindowsPowerShell\v1.0") -join ';'
# The PC's own services go first.
(Get-Process -Id $PID).PriorityClass = 'BelowNormal'

# ---- Microsoft C++ ----
Step 'Looking for the Microsoft C++ compiler'
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
$vs = $null
if (Test-Path -LiteralPath $vswhere) {
  $vs = & $vswhere -latest -products '*' -version '[17.0,18.0)' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
}
# The SDK can be put elsewhere, so Windows is asked where it is.
$kits = "${env:ProgramFiles(x86)}\Windows Kits\10\"
foreach ($key in 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows Kits\Installed Roots', 'HKLM:\SOFTWARE\Microsoft\Windows Kits\Installed Roots') {
  $roots = Get-Item -LiteralPath $key -ErrorAction SilentlyContinue
  if ($roots -and $roots.GetValue('KitsRoot10')) { $kits = $roots.GetValue('KitsRoot10'); break }
}
$sdk = @(Get-ChildItem -Path "$($kits.TrimEnd('\'))\Lib\*\um\x64\kernel32.lib" -ErrorAction SilentlyContinue)
if (-not $vs -or $sdk.Count -eq 0) {
  Stop-Build @'
Visual Studio 2022 Build Tools with the C++ compiler and a Windows SDK are missing. This script does
not install them, because they go outside the work folder and need an administrator:
  winget install --id Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --norestart --nocache --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 --add Microsoft.VisualStudio.Component.VC.Redist.14.Latest --add Microsoft.VisualStudio.Component.Windows11SDK.22621"
To take them away later: winget uninstall --id Microsoft.VisualStudio.2022.BuildTools
'@
}
Write-Host "Using $vs"

# ---- Pinned tools. Every download is checked before it is used ----
function Get-Pinned([string]$Url, [string]$Hash, [string]$Name) {
  $file = "$work\downloads\$Name"
  $kind = 'SHA256'; if ($Hash.Length -eq 128) { $kind = 'SHA512' }
  if ((Test-Path -LiteralPath $file) -and (Get-FileHash -LiteralPath $file -Algorithm $kind).Hash -ieq $Hash) { return $file }
  Write-Host "Downloading $Name"
  Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $file
  $have = (Get-FileHash -LiteralPath $file -Algorithm $kind).Hash
  if ($have -ine $Hash) {
    Remove-Item -LiteralPath $file -Force
    Stop-Build "$Name does not match its pinned checksum.`n  want $Hash`n  have $have"
  }
  return $file
}
# Unpacks an archive into a folder of its own, dropping the archive's single top folder.
function Expand-Tool([string]$Archive, [string]$To, [string]$Top, [string]$Proof) {
  if (Test-Path -LiteralPath "$To\$Proof") { return }
  $part = "$work\tmp\unpack"
  if (Test-Path -LiteralPath $part) { Run "$system\cmd.exe" @('/c', 'rd', '/s', '/q', $part) }
  New-Folder $part
  Run "$system\tar.exe" @('-xf', $Archive, '-C', $part)
  $from = $part
  if ($Top) { $from = @(Get-ChildItem -LiteralPath $part -Directory | Where-Object { $_.Name -like $Top })[0].FullName }
  if (Test-Path -LiteralPath $To) { Run "$system\cmd.exe" @('/c', 'rd', '/s', '/q', $To) }
  Move-Item -LiteralPath $from -Destination $To
  if (-not (Test-Path -LiteralPath "$To\$Proof")) { Stop-Build "$Archive did not contain $Proof" }
}

Step 'Getting the build tools'
Expand-Tool (Get-Pinned 'https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip' '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc' 'node.zip') "$tools\node" 'node-*' 'node.exe'
Expand-Tool (Get-Pinned 'https://github.com/Kitware/CMake/releases/download/v3.31.12/cmake-3.31.12-windows-x86_64.zip' '0c4baa40f28b3f8225eb3fdf6946c987b4fe901403b4eaf2fbbd9378100aaa0c' 'cmake.zip') "$tools\cmake" 'cmake-*' 'bin\cmake.exe'
Expand-Tool (Get-Pinned 'https://github.com/astral-sh/python-build-standalone/releases/download/20261215/cpython-3.12.16%2B20261215-x86_64-pc-windows-msvc-install_only.tar.gz' 'b5bd28026facbca690b9bd546d98e638a1fa9351298de0896f0d31073c4e7a81' 'python.tar.gz') "$tools\python" 'python' 'python.exe'
Expand-Tool (Get-Pinned 'https://builds.dotnet.microsoft.com/dotnet/Sdk/10.0.401/dotnet-sdk-10.0.401-win-x64.zip' '24b670ad3d923bfcf47df6c3b034152398b42f6dbc388e10d783aee1cfb5e5817d399fc0ae2a12cfa822a55e61d34830ccb15c50ef6efee437ab874bb7c79430' 'dotnet.zip') "$tools\dotnet" '' 'dotnet.exe'
Expand-Tool (Get-Pinned 'https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.21.1%2B2/OpenJDK17U-jdk_x64_windows_hotspot_17.0.21.1_2.zip' 'eafba0944f777abdc74d5aad16049c9b5a1275b6ce99e2939ba9f7f3e6f08c87' 'jdk.zip') "$tools\jdk" 'jdk-*' 'bin\jlink.exe'
$sevenZip = Get-Pinned 'https://github.com/ip7z/7zip/releases/download/26.06/7zr.exe' 'e80db2dad715a6c5adabe292d31ed54e11f4e9b99ca349827b50573b175891bc' '7zr.exe'
Copy-Item -LiteralPath $sevenZip -Destination "$bin\7z.exe" -Force
$git = Get-Pinned 'https://github.com/git-for-windows/git/releases/download/v2.56.1.windows.2/PortableGit-2.56.1.2-64-bit.7z.exe' '61c3b2828a05e801c8b0f70abfd6df3d8af8c25dfd117d96aadb28f6f326f391' 'git.7z.exe'
if (-not (Test-Path -LiteralPath "$tools\git\cmd\git.exe")) { Run "$bin\7z.exe" @('x', '-y', '-bso0', '-bsp0', $git, "-o$tools\git") }
if (-not (Test-Path -LiteralPath "$tools\git\usr\bin\sh.exe")) { Stop-Build 'Git was not unpacked completely.' }
# That Git has no unzip. Windows' own tar is the same bsdtar the extension scripts look for.
Copy-Item -LiteralPath "$system\tar.exe" -Destination "$bin\bsdtar.exe" -Force

$rust = '1.99.1-x86_64-pc-windows-msvc'
$env:RUSTUP_TOOLCHAIN = $rust
if (-not (Test-Path -LiteralPath "$tools\rustup\toolchains\$rust\bin\cargo.exe")) {
  $rustup = Get-Pinned 'https://static.rust-lang.org/rustup/archive/1.29.4/x86_64-pc-windows-msvc/rustup-init.exe' '0dc87b5146cae6cc2f7dd73ba0c44d5937cdbb50b3937d6a5bb3b9a8f303876b' 'rustup-init.exe'
  Run $rustup @('-y', '--no-modify-path', '--profile', 'minimal', '--default-toolchain', $rust)
}
if (-not (Test-Path -LiteralPath "$tools\pnpm\node_modules\.bin\pnpm.cmd")) {
  New-Folder "$tools\pnpm"
  Run "$tools\node\npm.cmd" @('install', '--prefix', "$tools\pnpm", '--no-audit', '--no-fund', '--no-save', 'pnpm@11.9.0')
}
Write-Text "$bin\pnpm.cmd" "@call `"$tools\pnpm\node_modules\.bin\pnpm.cmd`" %*`r`n"
$node = "$tools\node\node.exe"

# ---- Parts that ship inside the app ----
Step 'Getting the parts Pier ships with'
Run "$bin\pnpm.cmd" @('install', '--frozen-lockfile')

$native = "$repo\src-tauri"; $triple = 'x86_64-pc-windows-msvc'
New-Folder "$native\binaries"
$ytdlp = Get-Pinned 'https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe' '4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6' 'yt-dlp.exe'
Copy-Item -LiteralPath $ytdlp -Destination "$native\binaries\yt-dlp-$triple.exe" -Force
$ffmpegZip = Get-Pinned 'https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip' 'b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd' 'ffmpeg.zip'
Expand-Tool $ffmpegZip "$tools\ffmpeg" 'ffmpeg-*' 'bin\ffprobe.exe'
foreach ($name in 'ffmpeg', 'ffprobe') {
  Copy-Item -LiteralPath "$tools\ffmpeg\bin\$name.exe" -Destination "$native\binaries\$name-$triple.exe" -Force
}
foreach ($script in 'fetch-libmpv', 'fetch-mpv', 'fetch-vcruntime', 'fetch-fonts') { Run $node @("scripts\$script.mjs") }

# No folder of this PC inside the built files: Rust's and C++'s source names, and the debug file's.
# The last match wins, so the widest folder comes first.
$env:RUSTFLAGS = @("--remap-path-prefix=$work=build", "--remap-path-prefix=$tools\rustup=rustup", "--remap-path-prefix=$tools\cargo=cargo",
  "--remap-path-prefix=$repo=pier", '-Clink-arg=/PDBALTPATH:%_PDB%') -join ' '
$env:CL = "/d1trimfile:$repo\ /d1trimfile:$work\"

Step 'Building the extension runtime'
Run $node @('scripts\capstan-stage.mjs')
Run $node @('scripts\capstan-stage.mjs', '--check')

Step 'Building the game engine'
if (-not (Test-Path -LiteralPath "$native\resources\pokemon-engine\engine.json")) {
  $env:PathMap = "$work=build"; $env:DebugType = 'none'; $env:Deterministic = 'true'
  Run $node @('tools\pokemon-engine\build.mjs', '--fetch-source', "$work\engine-src", '--output', "$native\resources\pokemon-engine",
    '--artifacts', "$work\engine-build", '--dotnet', "$tools\dotnet\dotnet.exe", '--rid', 'win-x64')
  Remove-Item Env:PathMap, Env:DebugType, Env:Deterministic
}

Step 'Building the speech worker'
& "$repo\scripts\build-moonshine-worker.ps1"

# ---- Nothing may be missing without anyone noticing ----
Step 'Checking that every part is there'
$parts = @(
  "binaries\yt-dlp-$triple.exe", "binaries\ffmpeg-$triple.exe", "binaries\ffprobe-$triple.exe", "binaries\mpv-$triple.exe",
  'libmpv\libmpv-2.dll', 'libmpv\mpv.lib', 'vcruntime\msvcp140.dll', 'vcruntime\vcruntime140.dll', 'vcruntime\vcruntime140_1.dll',
  'resources\capstan\harbor-extensions-module.exe', 'resources\capstan\extensions-module.json', 'resources\capstan\STAGE.json',
  'resources\pokemon-engine\Harbor.PokemonEngine.exe', 'resources\pokemon-engine\engine.json',
  'resources\moonshine\moonshine-worker.exe',
  'resources\harbor-stream-blocker\manifest.json', 'THIRD-PARTY-NOTICES.txt', 'installer\eula-pier.txt', 'installer\pier-hooks.nsh', 'icons\icon.ico'
)
$missing = @($parts | Where-Object {
  $item = Get-Item -LiteralPath "$native\$_" -ErrorAction SilentlyContinue
  -not $item -or $item.Length -eq 0
})
if (-not (Get-ChildItem -Path "$native\fonts\*.ttf", "$native\fonts\*.otf" -ErrorAction SilentlyContinue)) { $missing += 'fonts' }
if (-not (Get-ChildItem -Path "$native\resources\capstan" -Recurse -Filter 'java*.exe' -ErrorAction SilentlyContinue)) { $missing += 'resources\capstan (Java)' }
if (-not (Test-Path -LiteralPath "$repo\public\games\launchers")) { $missing += 'public\games' }
if ($missing.Count) { Stop-Build "These parts of Pier are missing:`n  $($missing -join "`n  ")" }
foreach ($name in 'yt-dlp', 'ffmpeg', 'ffprobe') {
  $flag = '-version'; if ($name -eq 'yt-dlp') { $flag = '--version' }
  $said = @(& "$native\binaries\$name-$triple.exe" $flag)
  if ($LASTEXITCODE -ne 0) { Stop-Build "$name does not run on this PC" }
  Write-Host "$name $($said[0])"
}

# ---- The app ----
$conf = Get-Content -Raw -LiteralPath "$native\tauri.windows-plus.conf.json" | ConvertFrom-Json
$version = $conf.version
$env:VITE_HARBOR_PLUS = '1'
$env:VITE_HARBOR_PLUS_REPO = 'dynnx/pier-windows'
$env:VITE_HARBOR_PLUS_VERSION = $version
$env:HARBOR_BUILD_ID = 'pier'

$binary = 'Pier'
# The installer maker's own tools also stay in this build's folder.
$extra = @{ bundle = @{ useLocalToolsDir = $true } }
$features = @()
if ($Check) {
  $binary = 'PierCheck'
  $extra.productName = 'Pier Check'
  $extra.mainBinaryName = $binary
  $extra.identifier = 'io.github.dynnx.harborplus.check'
  # Two copies must not fight over the same links and file types.
  $extra.bundle.fileAssociations = @()
  $extra.plugins = @{ 'deep-link' = @{ desktop = @{ schemes = @() } } }
  $features = @('--features', 'check')
}
if ($SkipWeb) {
  $stamp = "$repo\dist\.pier-windows-web"
  if (-not (Test-Path -LiteralPath $stamp) -or (Get-Content -Raw -LiteralPath $stamp).Trim() -ne $version) {
    Stop-Build "-SkipWeb needs the dist\ that scripts/windows-web.sh made for version $version."
  }
  $extra.build = @{ beforeBuildCommand = 'node -e 0' }
}
Write-Text "$work\tmp\pier-build.json" ($extra | ConvertTo-Json -Depth 8)
$configs = @('--config', 'src-tauri\tauri.windows-plus.conf.json', '--config', "$work\tmp\pier-build.json")

# The speech engine would otherwise tune itself to this PC's processor and crash on others. Pier asks
# for AVX2, FMA and F16C before it uses the engine (src-tauri\src\subling_made).
Write-Text "$work\tmp\speech.cmake" "set(GGML_NATIVE OFF CACHE BOOL `"`" FORCE)`n"
$env:CMAKE_PROJECT_INCLUDE = "$work\tmp\speech.cmake".Replace('\', '/')
function Get-SpeechSettings { @(Get-ChildItem -Path "$native\target\release\build\whisper-rs-sys-*\out\build\CMakeCache.txt" -ErrorAction SilentlyContinue) }
if (@(Get-SpeechSettings | Where-Object { -not (Select-String -LiteralPath $_.FullName -Pattern '^GGML_NATIVE:BOOL=OFF' -Quiet) }).Count) {
  Run "$tools\cargo\bin\cargo.exe" @('clean', '--release', '-p', 'whisper-rs-sys') $native
}

Step "Building Pier $version"
# scripts\tauri.mjs adds the whisper speech engine (asr-whisper) on Windows.
Run $node (@('scripts\tauri.mjs', 'build', '--no-bundle') + $features + $configs)
$release = "$native\target\release"
$speech = @(Get-SpeechSettings)
if (-not $speech.Count) { Stop-Build 'The speech engine was not built.' }
foreach ($file in $speech) {
  # Microsoft's compiler has no FMA and F16C switches: its AVX2 switch turns both on.
  foreach ($want in 'GGML_NATIVE:BOOL=OFF', 'GGML_AVX2:BOOL=ON', 'GGML_AVX512:BOOL=OFF') {
    if (-not (Select-String -LiteralPath $file.FullName -Pattern "^$want" -Quiet)) { Stop-Build "The speech engine was built without $want, so it could crash on other PCs." }
  }
}
if (-not (Test-Path -LiteralPath "$release\$binary.exe")) { Stop-Build "$release\$binary.exe was not made." }
if (-not (Get-Item -LiteralPath "$repo\dist\index.html" -ErrorAction SilentlyContinue)) { Stop-Build 'dist\index.html is missing.' }

# The speech engines load DirectML.dll from beside the app. The compiler leaves links there, so copy
# the real files.
$dlls = "$work\tmp\runtime"
if (Test-Path -LiteralPath $dlls) { Remove-Item -LiteralPath $dlls -Recurse -Force }
New-Folder $dlls
$beside = @{}
foreach ($dll in @(Get-ChildItem -LiteralPath $release -Filter '*.dll' | Where-Object { $_.Name -match '^(onnxruntime.*|DirectML)\.dll$' })) {
  [IO.File]::WriteAllBytes("$dlls\$($dll.Name)", [IO.File]::ReadAllBytes($dll.FullName))
  if ((Get-Item -LiteralPath "$dlls\$($dll.Name)").Length -eq 0) { Stop-Build "$($dll.Name) is empty." }
  $beside["$dlls\$($dll.Name)".Replace('\', '/')] = $dll.Name
}
if (-not (Test-Path -LiteralPath "$dlls\DirectML.dll")) { Stop-Build 'DirectML.dll is missing, so Pier would not start.' }
Write-Text "$work\tmp\pier-dlls.json" (@{ bundle = @{ resources = $beside } } | ConvertTo-Json -Depth 6)

Step 'Looking for folder names of this PC in the built files'
$scan = @('scripts\windows-scan-paths.mjs', '--forbid', $work, '--forbid', $realProfile, "$release\$binary.exe",
  "$native\resources\capstan", "$native\resources\pokemon-engine", "$native\resources\moonshine", "$repo\dist")
Push-Location -LiteralPath $repo
try { & $node @scan; $clean = $LASTEXITCODE -eq 0 } finally { Pop-Location }
if (-not $clean) {
  if ($Public) { Stop-Build 'A public build must not name folders of this PC.' }
  Write-Warning 'Fine for a test, but -Public would stop here.'
}

Step 'Making the installer'
$nsis = "$release\bundle\nsis"
if (Test-Path -LiteralPath $nsis) { Remove-Item -LiteralPath $nsis -Recurse -Force }
Run $node (@('scripts\tauri.mjs', 'bundle', '--bundles', 'nsis') + $features + $configs + @('--config', "$work\tmp\pier-dlls.json"))
$made = @(Get-ChildItem -LiteralPath $nsis -Filter '*-setup.exe')
if ($made.Count -ne 1) { Stop-Build "Expected one installer in $nsis, found $($made.Count)." }
$name = 'Pier-Setup.exe'; if ($Check) { $name = 'Pier-Check-Setup.exe' }
Copy-Item -LiteralPath $made[0].FullName -Destination "$out\$name" -Force
$kind = 'test on this PC only'; if ($Public) { $kind = 'public' } elseif ($Check) { $kind = 'check' }
Write-Text "$out\$name.txt" "$kind build of Pier $version`nSHA256 $((Get-FileHash -LiteralPath "$out\$name").Hash)`n"
Write-Host ''
Write-Host "Built $out\$name ($kind, $([math]::Round((Get-Item -LiteralPath "$out\$name").Length / 1MB)) MB)"
