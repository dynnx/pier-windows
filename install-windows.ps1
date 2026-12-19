# Puts Pier on this PC, or updates it. One line in PowerShell:
#   irm https://github.com/dynnx/pier-windows/releases/latest/download/install.ps1 | iex
#
# Nothing is built here and it needs no administrator. Your data in the app is left alone.
# Saved as a file it also takes:  -File FILE  to install that Pier-Setup.exe instead of the newest,
# and  -NoOpen  to not open Pier at the end.

function Install-Pier {
  param([string]$File = '', [switch]$NoOpen)
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  $url = 'https://github.com/dynnx/pier-windows/releases/latest/download/Pier-Setup.exe'

  if ($env:OS -ne 'Windows_NT') { throw 'This installs the Windows app, so run it on a Windows PC.' }
  if (-not [Environment]::Is64BitOperatingSystem) { throw 'Pier needs 64-bit Windows.' }
  if ([Environment]::OSVersion.Version.Major -lt 10) { throw 'Pier needs Windows 10 or 11.' }
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  $work = Join-Path ([IO.Path]::GetTempPath()) ('pier-install-' + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $work | Out-Null
  try {
    if (-not $File) {
      Write-Host '==> Downloading the newest Pier'
      $File = Join-Path $work 'Pier-Setup.exe'
      try { Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $File }
      catch { throw "The download did not work. Check your internet and try again. ($($_.Exception.Message))" }
    }
    $File = (Resolve-Path -LiteralPath $File).ProviderPath
    if ((Get-Item -LiteralPath $File).VersionInfo.ProductName -ne 'Pier') { throw 'That file is not the Pier setup.' }

    # /P shows only a progress bar, and closes Pier first when it is open.
    Write-Host '==> Installing'
    $setup = Start-Process -FilePath $File -ArgumentList '/P' -Wait -PassThru
    if ($setup.ExitCode -ne 0) { throw "The setup stopped before it was done ($($setup.ExitCode))." }

    $key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Pier'
    $installed = Get-ItemProperty -LiteralPath $key -ErrorAction SilentlyContinue
    if (-not $installed) { throw 'The setup ended, but Pier was not installed.' }
    $folder = $installed.InstallLocation.Trim('"')
    Write-Host "==> Pier $($installed.DisplayVersion) is in $folder"
    if (-not $NoOpen) { Start-Process -FilePath (Join-Path $folder 'Pier.exe') }
  } finally {
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
  }
}

# Everything is in a function, so a download cut off halfway runs nothing.
Install-Pier @args
