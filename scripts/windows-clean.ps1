#Requires -Version 5.1
<#
Finds, and with -Confirm removes, everything scripts\windows-build.ps1 and a test install left on a PC.

  powershell -NoProfile -ExecutionPolicy Bypass -File windows-clean.ps1 -WorkRoot C:\pb
  powershell -NoProfile -ExecutionPolicy Bypass -File windows-clean.ps1 -WorkRoot C:\pb -Confirm

  -App check   the test app "Pier Check" (the default)
  -App pier    Pier itself, with its settings and downloads kept in its data folder
  -App all     both

Without -Confirm it only lists. It removes nothing that is not named in this file, and only after
checking that the thing is really ours: the work folder must carry the mark the build put in it, the
install must say it is from DYNNX, and links and shortcuts must open our own program.
Run it as the same Windows user that built and installed. Firewall rules and scheduled tasks need an
administrator. It does not touch Windows' own logs.
#>
param(
  [Parameter(Mandatory = $true)][string]$WorkRoot,
  [ValidateSet('check', 'pier', 'all')][string]$App = 'check',
  [switch]$Confirm,
  [switch]$Record # Used by windows-build.ps1: marks the work folder as the build's own.
)
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'

$work = [IO.Path]::GetFullPath($WorkRoot).TrimEnd('\')
$mark = "$work\.pier-build.json"
# Read from Windows itself, because the build points the variables of these names at the work folder.
$roaming = [Environment]::GetFolderPath('ApplicationData')
$local = [Environment]::GetFolderPath('LocalApplicationData')
$profileDir = [Environment]::GetFolderPath('UserProfile')
$desktop = [Environment]::GetFolderPath('Desktop')
$menu = [Environment]::GetFolderPath('Programs')
$temp = "$local\Temp"

# Where the tools would put things if one of them ignored the build's settings. Only the ones that
# did not exist before the first build are ever removed.
$spills = @(
  "$local\tauri", "$local\NuGet", "$roaming\NuGet", "$profileDir\.nuget", "$profileDir\.dotnet", "$profileDir\.templateengine",
  "$profileDir\.cargo", "$profileDir\.rustup", "$local\pnpm", "$local\pnpm-cache", "$local\pnpm-state", "$local\npm-cache", "$roaming\npm",
  "$local\node-gyp", "$local\pip", "$local\pyinstaller", "$local\moonshine_voice", "$local\ort.pyke.io", "$profileDir\.harbor"
)

function Test-WorkFolder {
  # Never a drive, a Windows folder, or a folder that holds one of them or the user's own files.
  if ($work -notmatch '^[A-Za-z]:\\[^\\]') { return 'it is not a folder on a drive' }
  $keep = @($env:SystemRoot, $env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:ProgramData, $profileDir, $roaming, $local, $desktop, $menu,
    [Environment]::GetFolderPath('MyDocuments'), "$profileDir\Downloads") | Where-Object { $_ }
  foreach ($path in $keep) {
    if ("$path\".StartsWith("$work\", [StringComparison]::OrdinalIgnoreCase)) { return "$path is in it" }
  }
  foreach ($path in $env:SystemRoot, $env:ProgramFiles, ${env:ProgramFiles(x86)}) {
    if ($path -and "$work\".StartsWith("$path\", [StringComparison]::OrdinalIgnoreCase)) { return "it is in $path" }
  }
  if ((Test-Path -LiteralPath $work) -and ((Get-Item -LiteralPath $work -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    return 'it is a link to another folder'
  }
  return $null
}
$problem = Test-WorkFolder
if ($problem) { throw "$work cannot be a work folder: $problem." }

if ($Record) {
  if (Test-Path -LiteralPath $mark) { return }
  # A folder with someone's files in it would be deleted with them later. src is the copied source.
  $others = @(Get-ChildItem -LiteralPath $work -Force | Where-Object { $_.Name -notin 'src', 'tools', 'cache', 'home', 'out', 'tmp', 'downloads' })
  if ($others.Count) {
    throw "$work already holds other files ($($others[0].Name)). Use an empty folder with only src in it: cleaning up removes all of it."
  }
  $new = @($spills | Where-Object { -not (Test-Path -LiteralPath $_) })
  $tempNow = @(Get-ChildItem -LiteralPath $temp -Filter 'harbor-*' -ErrorAction SilentlyContinue | ForEach-Object { [string]$_.Name })
  [IO.File]::WriteAllText($mark, (@{ workRoot = $work; notThereBefore = $new; tempBefore = $tempNow } | ConvertTo-Json))
  return
}

$found = New-Object Collections.ArrayList
$left = New-Object Collections.ArrayList
function Add-Found([string]$What, [scriptblock]$Remove) { [void]$found.Add([pscustomobject]@{ What = $What; Remove = $Remove }) }
function Test-Under([string]$Path, [string[]]$Folders) {
  foreach ($folder in $Folders) {
    if ($Path -and $folder -and $Path.Trim('"').StartsWith("$folder\", [StringComparison]::OrdinalIgnoreCase)) { return $true }
  }
  return $false
}
# rd does not walk through folder links into other places, and copes with long paths.
function Remove-Folder([string]$Path) {
  & "$env:SystemRoot\System32\cmd.exe" /d /c "rd /s /q `"\\?\$Path`" 2>nul"
  if (Test-Path -LiteralPath $Path) { Start-Sleep -Seconds 2; & "$env:SystemRoot\System32\cmd.exe" /d /c "rd /s /q `"\\?\$Path`" 2>nul" }
  if (Test-Path -LiteralPath $Path) { throw 'some files are still in use' }
}
function Add-Folder([string]$Path, [string]$Why) {
  # A closure does not see this script's functions, so it gets its own hold of this one.
  $rd = ${function:Remove-Folder}
  if (Test-Path -LiteralPath $Path) { Add-Found "Folder  $Path  ($Why)" { & $rd $Path }.GetNewClosure() }
}
function Read-Key([string]$Key, [string]$Name) {
  $item = Get-Item -LiteralPath "HKCU:\$Key" -ErrorAction SilentlyContinue
  if ($item) { return [string]$item.GetValue($Name) }
  return ''
}
function Add-Key([string]$Key) {
  if (Test-Path -LiteralPath "HKCU:\$Key") { Add-Found "Registry  HKCU\$Key" { Remove-Item -LiteralPath "HKCU:\$Key" -Recurse -Force -ErrorAction Stop }.GetNewClosure() }
}
function Add-RegistryValue([string]$Key, [string]$Name) {
  $item = Get-Item -LiteralPath "HKCU:\$Key" -ErrorAction SilentlyContinue
  if ($item -and $null -ne $item.GetValue($Name)) {
    Add-Found "Registry  HKCU\$Key, value '$Name'" {
      $open = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($Key, $true)
      $open.DeleteValue($Name, $false)
      $open.Close()
    }.GetNewClosure()
  }
}

# ---- The apps ----
$apps = @()
if ($App -ne 'pier') { $apps += @{ Name = 'Pier Check'; Exe = 'PierCheck.exe'; Id = 'io.github.dynnx.harborplus.check' } }
if ($App -ne 'check') { $apps += @{ Name = 'Pier'; Exe = 'Pier.exe'; Id = 'io.github.dynnx.harborplus' } }
$uninstall = 'Software\Microsoft\Windows\CurrentVersion\Uninstall'
$folders = @($work)
$installs = @()
foreach ($one in $apps) {
  $dir = "$local\$($one.Name)"
  if ((Read-Key "$uninstall\$($one.Name)" 'Publisher') -eq 'DYNNX') {
    $said = (Read-Key "$uninstall\$($one.Name)" 'InstallLocation').Trim('"').TrimEnd('\')
    # A custom install folder is only trusted to its own uninstaller.
    if ($said -and (Test-Path -LiteralPath "$said\$($one.Exe)")) { $dir = $said }
  }
  $one.Dir = $dir
  $installs += $dir
}
$folders += $installs

$running = @(Get-Process | Where-Object { $_.Id -ne $PID -and (Test-Under $_.Path $folders) })
if ($running.Count) {
  Add-Found "Running from these folders: $(($running | ForEach-Object { $_.Name } | Sort-Object -Unique) -join ', ')" {
    Get-Process | Where-Object { $_.Id -ne $PID -and (Test-Under $_.Path $folders) } | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
  }
}

# Tasks and firewall rules come before the files they point at.
foreach ($task in @(Get-ScheduledTask -ErrorAction SilentlyContinue)) {
  $ours = $false
  foreach ($action in @($task.Actions)) {
    if (-not $action.PSObject.Properties['Execute']) { continue }
    $ran = [Environment]::ExpandEnvironmentVariables([string]$action.Execute)
    if ((Test-Under $ran $folders) -or "$($action.Arguments) ".IndexOf("$work\", [StringComparison]::OrdinalIgnoreCase) -ge 0) { $ours = $true }
  }
  if ($ours) { Add-Found "Scheduled task  $($task.TaskPath)$($task.TaskName)" { $task | Unregister-ScheduledTask -Confirm:$false -ErrorAction Stop }.GetNewClosure() }
}
foreach ($filter in @(Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue)) {
  if (-not (Test-Under ([Environment]::ExpandEnvironmentVariables([string]$filter.Program)) $folders)) { continue }
  $rule = $filter | Get-NetFirewallRule
  Add-Found "Firewall rule  $($rule.DisplayName)  ($($filter.Program))" { $rule | Remove-NetFirewallRule -ErrorAction Stop }.GetNewClosure()
}

$shell = New-Object -ComObject WScript.Shell
function Add-Shortcut([string]$Path, [string[]]$Targets) {
  if (-not (Test-Path -LiteralPath $Path)) { return }
  if (Test-Under $shell.CreateShortcut($Path).TargetPath $Targets) { Add-Found "Shortcut  $Path" { Remove-Item -LiteralPath $Path -Force -ErrorAction Stop }.GetNewClosure() }
}
foreach ($one in $apps) {
  $dir = $one.Dir; $exe = "$dir\$($one.Exe)"
  if ((Test-Path -LiteralPath "$dir\uninstall.exe") -and (Read-Key "$uninstall\$($one.Name)" 'Publisher') -eq 'DYNNX') {
    Add-Found "Installed app  $($one.Name) in $dir, through its own uninstaller" {
      Start-Process -FilePath "$dir\uninstall.exe" -ArgumentList '/S', '/DELETEDATA' -Wait -ErrorAction Stop
      # It hands over to a copy of itself and returns early.
      for ($i = 0; $i -lt 120 -and (Test-Path -LiteralPath "$dir\uninstall.exe"); $i++) { Start-Sleep -Milliseconds 500 }
      Start-Sleep -Seconds 3
      if (Test-Path -LiteralPath "$dir\uninstall.exe") { throw 'the uninstaller did not finish' }
    }.GetNewClosure()
  }
  # What is left when the uninstaller was missing or stopped halfway.
  Add-Folder "$local\$($one.Name)" 'the app'
  Add-Folder "$roaming\$($one.Id)" 'its settings and data'
  Add-Folder "$local\$($one.Id)" 'its data and web cache'
  Add-Shortcut "$menu\$($one.Name).lnk" $folders
  Add-Shortcut "$desktop\$($one.Name).lnk" $folders
  Add-Shortcut "$roaming\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\$($one.Name).lnk" $folders
  Add-Key "$uninstall\$($one.Name)"
  Add-Key "Software\DYNNX\$($one.Name)"
  Add-Key "Software\Classes\AppUserModelId\$($one.Id)"
  Add-Key "Software\Microsoft\Windows\CurrentVersion\Notifications\Settings\$($one.Id)"
  Add-Key "Software\$($one.Id).stremio-before"
  Add-RegistryValue 'Software\Microsoft\Windows\CurrentVersion\Run' $one.Name
  foreach ($scheme in 'harbor', 'stremio') {
    $command = Read-Key "Software\Classes\$scheme\shell\open\command" ''
    if ($command.StartsWith("`"$exe`"", [StringComparison]::OrdinalIgnoreCase)) { Add-Key "Software\Classes\$scheme" }
  }
  if ($one.Name -eq 'Pier') {
    if ((Read-Key 'Software\Classes\PierVideo\shell\open\command' '').StartsWith("`"$exe", [StringComparison]::OrdinalIgnoreCase) -or
      (Read-Key 'Software\Classes\PierVideo\shell\open\command' '').StartsWith($exe, [StringComparison]::OrdinalIgnoreCase)) { Add-Key 'Software\Classes\PierVideo' }
    foreach ($ext in 'mkv', 'mp4', 'avi', 'mov', 'webm', 'm4v') {
      if ((Read-Key "Software\Classes\.$ext" '') -eq 'PierVideo') { Add-RegistryValue "Software\Classes\.$ext" '' }
      Add-RegistryValue "Software\Classes\.$ext" 'PierVideo_backup'
    }
  }
  foreach ($folder in @(Get-ChildItem -LiteralPath $temp -Directory -Filter "$($one.Name)-*-updater-*" -ErrorAction SilentlyContinue)) {
    Add-Folder $folder.FullName 'a downloaded update'
  }
}
# Windows shows notifications of a program run straight from the build folder through this one.
Add-Shortcut "$menu\Harbor Development\Harbor.lnk" @($work)

# ---- The build ----
if (Test-Path -LiteralPath $work) {
  $marked = $null
  if (Test-Path -LiteralPath $mark) { $marked = Get-Content -Raw -LiteralPath $mark | ConvertFrom-Json }
  if (-not $marked -or $marked.workRoot -ine $work) { throw "$work does not carry the mark windows-build.ps1 leaves, so it is not removed. Nothing was changed." }
  # The app's temporary files share their names with an official Harbor and other Harbor tools. Only
  # the ones that came after the first build are taken, and none at all when a Harbor is here.
  $scraps = @(Get-ChildItem -LiteralPath $temp -Filter 'harbor-*' -ErrorAction SilentlyContinue | Where-Object { $_.Name -notin @($marked.tempBefore) })
  $harbor = (Test-Path -LiteralPath "$roaming\app.harbor") -or (Test-Path -LiteralPath "$local\app.harbor") -or (Test-Path -LiteralPath "$local\Harbor")
  foreach ($scrap in $scraps) {
    if ($harbor) { Write-Host "Left alone, it may belong to the official Harbor on this PC: $($scrap.FullName)"; continue }
    if ($scrap.PSIsContainer) { Add-Folder $scrap.FullName 'a temporary folder of the app'; continue }
    $path = $scrap.FullName
    Add-Found "File  $path  (a temporary file of the app)" { Remove-Item -LiteralPath $path -Force -ErrorAction Stop }.GetNewClosure()
  }
  foreach ($path in @($marked.notThereBefore)) {
    if ($path -in $spills) { Add-Folder $path 'made by a build tool; it was not there before the first build' }
  }
  Add-Folder $work 'the build, its tools and its downloads'
}

if (-not $found.Count) { Write-Host 'Nothing of the build or the test install was found.'; return }
if (-not $Confirm) {
  Write-Host 'These would be removed:'
  foreach ($item in $found) { Write-Host "  $($item.What)" }
  Write-Host 'Nothing was changed. Run it again with -Confirm to remove them.'
  return
}
# This script may itself be in the work folder, and a folder that is in use cannot be removed.
Set-Location -LiteralPath "$env:SystemDrive\"
[Environment]::CurrentDirectory = "$env:SystemDrive\"
foreach ($item in $found) {
  try { & $item.Remove; Write-Host "Removed  $($item.What)" }
  catch [System.Management.Automation.ItemNotFoundException] { Write-Host "Gone     $($item.What)" }
  catch { [void]$left.Add($item.What); Write-Warning "Not removed: $($item.What): $($_.Exception.Message)" }
}
foreach ($key in 'Software\DYNNX') {
  $parent = Get-Item -LiteralPath "HKCU:\$key" -ErrorAction SilentlyContinue
  if ($parent -and $parent.SubKeyCount -eq 0 -and $parent.ValueCount -eq 0) { Remove-Item -LiteralPath "HKCU:\$key" -Force }
}
$group = "$menu\Harbor Development"
if ((Test-Path -LiteralPath $group) -and -not (Get-ChildItem -LiteralPath $group -Force)) { Remove-Item -LiteralPath $group -Force }
if ($left.Count) { Write-Host "$($left.Count) left. Close what uses them, or run this as an administrator, and try again."; exit 1 }
Write-Host 'Everything listed is gone. If Visual Studio Build Tools were installed only for this: winget uninstall --id Microsoft.VisualStudio.2022.BuildTools'
