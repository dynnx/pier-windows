# Pier for Windows

Movies, shows, live TV, sports, manga and books in one app. You bring your own add-ons and accounts, and Pier puts them in one place.

![Movies in Pier for Windows](docs/windows/movies.jpg)

This is the Windows version. There is also one for the [Mac](https://github.com/dynnx/pier-mac). See every version at [dynnx.github.io/pier](https://dynnx.github.io/pier).

## What's in it

![Manga in Pier for Windows](docs/windows/manga.jpg)

- **Movies, shows and anime** from the Stremio add-ons you choose, with Real-Debrid, AllDebrid, Premiumize, Debrid-Link and TorBox.
- **A player for nearly every format**, with subtitles, speed, skip intro, picture in picture and casting.
- **Learn a language while you watch:** look up words in the subtitles, save them and review them later.
- **Live TV and sports**, with a guide, scores and several channels at once.
- **Manga, comics and books**, with a free book library.
- **Gestures** on touch screens and trackpads: skip, volume, turn pages, zoom and go back.
- **Profiles**, with a "Who's watching?" screen and a PIN if you want one.
- **The same on every device:** sign in with GitHub, and your profiles and settings follow you.

It has what the Mac version has, except Apple Music and AirPlay. This is the first version for Windows, so some things may not work right yet. If you find one, [tell me here](https://github.com/dynnx/pier-windows/issues).

## Install

You need 64-bit Windows 10 or 11.

1. Download [Pier-Setup.exe](https://github.com/dynnx/pier-windows/releases/latest/download/Pier-Setup.exe) and open it.
2. Windows will probably say **"Windows protected your PC"** and call the publisher unknown. Click **More info**, then **Run anyway**.
3. Follow the steps. It installs only for you and does not ask for an administrator.

Or paste this in PowerShell:

```powershell
irm https://github.com/dynnx/pier-windows/releases/latest/download/install.ps1 | iex
```

### Why the warning?

Pier has no paid code signing certificate, so Windows cannot tell who made it and warns about it. The warning can come back with a new version. Your browser may also ask whether to keep the file.

If Smart App Control is on in Windows 11, Windows can block Pier completely, with no "Run anyway".

Only download Pier from this page. If you would rather not run it, the code is here to read and build.

## Updates

Pier looks for new versions and installs them when you say so. In Settings, under Updates, pick **Public** for finished versions or **Beta** to get new things early. Every update is checked against Pier's own key before it is installed.

## Casting and phones do not find this PC

Windows asks once whether Pier may use your network. If you closed that question or said no:

1. Search for **Allow an app through Windows Firewall** in the Start menu and open it.
2. Click **Change settings**. Windows asks for an administrator here.
3. Find **Pier** and tick it and **Private**. If it is not in the list, click **Allow another app**, then **Browse**, and choose `%LOCALAPPDATA%\Pier\Pier.exe`.
4. Open Pier again. Your Wi-Fi must be set to **Private network** in Windows Settings.

Pier never changes the firewall itself.

## Remove it

Open Windows Settings, then Apps, find Pier and choose **Uninstall**. Tick **Delete the application data** if you also want your settings, sign-ins and downloads in Pier's own folder gone. Leave it empty to keep them for next time. If you allowed Pier in the Windows firewall, that entry stays in its list until you remove it there.

## Next to other apps

Pier keeps its own data, so it can sit beside Harbor or Stremio. If another app already opens `harbor://` links, they stay with that app.

## Build it yourself

You need Visual Studio 2022 Build Tools with C++. The script gets everything else and keeps it in one folder.

```powershell
git clone https://github.com/dynnx/pier-windows C:\pb\src
cd C:\pb\src
powershell -ExecutionPolicy Bypass -File scripts\windows-build.ps1 -WorkRoot C:\pb -Jobs 2
```

The installer ends up in `C:\pb\out`. `scripts\windows-clean.ps1 -WorkRoot C:\pb` lists everything the build left, and removes it when you add `-Confirm`.

## Help

Ask in the [PIER Community on Discord](https://discord.gg/XyCFpTjRcE).

## Credits

Pier is based on [Harbor](https://github.com/HarborCommunity/Harbor) by HarborCommunity. It is not the official Harbor. The license is in [LICENSE](LICENSE).
