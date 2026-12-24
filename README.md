<p align="center"><img src="site/media/icon.png" width="128" alt=""></p>

# Wallpapers for Mac

A free Mac menu bar app that finds photo and live (moving) wallpapers for the things you love: football, cars, surfing, bikes, superheroes, One Piece, or anything you type.

![A car drives across the desktop, behind the Dock](docs/images/desktop.jpg)

![The Library window](docs/images/library.png)

*Real pictures of the app, taken by its own [tour](docs/images/tour) on macOS 26.*

## Get it

**Download:** every build makes a disk image. Open the newest green run on the [Actions page](https://github.com/ayushman0406/RedditWallpaper/actions/workflows/ci.yml), and download **WallpapersForMac-dmg** at the bottom. Once a version is released it's also on the [Releases page](https://github.com/ayushman0406/RedditWallpaper/releases).

Drag the app to Applications and open it. The app isn't signed with a paid Apple certificate yet, so the first time macOS says it can't check it: go to **System Settings → Privacy & Security** and click **Open Anyway**.

**Or build it:** open `RedditWallpaper.xcodeproj` in Xcode 26 and press ⌘R.

Needs macOS 26 (Tahoe) or later.

## What it does

- **Live wallpapers with no setup.** Ten original 4K loops come with the app (a car at night, a surfer, a stadium, a ship and more), and Apple's own aerials are one click away. They play behind your icons on every display, crossfade when you change them, and pause when the screen sleeps or locks. They can also pause on battery, in Low Power Mode, and when windows cover the desktop.
- **Your interests.** Pick from 14, or type your own like "Porsche 911". Change them anytime.
- **Menu bar.** Click for a fresh mix. Right-click for Next Photo, Next Live Wallpaper, Pause and Favorite.
- **Library.** Everything sorted by interest and source, with search, sorting, favorites, history and big previews. Rest the pointer on a live wallpaper to see it move.
- **Auto-change** from every 15 minutes to every day, from your interests or your favorites.
- **Your own videos.** Import .mp4 or .mov files.
- **Shortcuts.** "Next Wallpaper" and "Pause or Play Live Wallpaper" work in Shortcuts and Spotlight.

⌘Q closes the windows and leaves the app in the menu bar, so your wallpaper keeps running. ⌥⌘Q quits.

## Where wallpapers come from

| Source | Photos | Live | Setup |
|---|---|---|---|
| Originals, drawn for this app | ✓ | ✓ | None, works offline |
| Apple's aerials (landscapes, cities, sea, Earth) | | ✓ | None |
| [Wallhaven](https://wallhaven.cc), safe-for-work only | ✓ | | None |
| Reddit, through [meme-api.com](https://meme-api.com) | ✓ | | None |
| [Bing](https://www.bing.com) photo of the day | ✓ | | None |
| [Pexels](https://www.pexels.com) | ✓ | ✓ | [Free API key](https://www.pexels.com/api/), kept in your keychain |

Apart from the originals, wallpapers belong to the people who made them. The app links each one to its source; treat them as personal wallpaper.

## Lock screen

| You want | What happens |
|---|---|
| A photo on the lock screen | Set any photo. macOS shows your desktop picture on the lock screen too. |
| A live wallpaper on the lock screen | **Experimental.** Turn on **Settings → Lock Screen → Play live wallpapers on the lock screen and screen saver**, or use **Use on Lock Screen** in a video's preview. |
| A custom startup screen | Not possible. The screen right after power-on (FileVault unlock) loads before your account. |

How the experimental mode works: macOS has no official API for this. The app converts the video to HEVC, adds it to Apple's own aerial wallpaper list in `~/Library/Application Support/com.apple.wallpaper/`, makes it the screen saver, and restarts `WallpaperAgent`. The video shows over the lock screen once the screen saver starts. For that, set **Require password after screen saver begins** to **Immediately** in System Settings → Lock Screen; a hot corner set to **Start Screen Saver** makes it a single move.

- Your current screen saver is backed up first, and **Restore Previous Screen Saver** puts it back. If the app never changed it, Restore leaves it alone.
- macOS sometimes resets the choice; the app re-applies it while it runs. To use a different screen saver, turn the setting off first.
- A macOS update can break it. macOS 27 already changed this area once.
- Quit System Settings while turning it on, because System Settings rewrites these files.

The technique comes from [Mural](https://github.com/da-the-dev/mural) (MIT). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## For developers

```
Packages/WallpaperCore/   Logic with unit tests: sources, interests, feeds,
                          settings, playback rules, lock-screen file edits
RedditWallpaper/          The app (named after its first version): AppKit menu bar item and windows, SwiftUI
                          views, AVFoundation video engine
RedditWallpaper/Media/    The original wallpapers
Art/                      The code that draws them, and the icon
site/                     The website
scripts/package.sh        Builds dist/WallpapersForMac.dmg
```

```bash
swift test --package-path Packages/WallpaperCore
```

Check that every online source still answers:

```bash
swift run --package-path Packages/WallpaperCore source-check
```

On each pull request, GitHub Actions runs the tests, then launches the real app and walks through it: every screen is photographed (the **tour** download) and real wallpapers are set and checked. You can run the same walk on your Mac with a Debug build and `-tour <folder>`; it uses its own settings, but it does change your wallpaper.

The App Sandbox is off because the lock-screen feature edits Apple's wallpaper settings, so the app can't go on the Mac App Store. When you build in Xcode, macOS may ask after each build to let the app read your Pexels key; click **Always Allow**.

## Share it

**Release a version:** push a tag, and the Release workflow builds the disk image and publishes it.

```bash
git tag v2.0 && git push origin v2.0
```

**Put the website online:** in the repository's Settings → Pages, choose **GitHub Actions** as the source, then run the **Website** workflow from the Actions tab. Its Download button points at the latest release, so release a version first.

**Remove the "can't check it" warning:** join the Apple Developer Program, create a Developer ID Application certificate, and add these repository secrets. The Release workflow then signs and notarizes by itself.

| Secret | What it is |
|---|---|
| `DEVELOPER_ID_CERTIFICATE_P12_BASE64` | The certificate exported as .p12, then base64-encoded |
| `DEVELOPER_ID_CERTIFICATE_PASSWORD` | The .p12 password |
| `NOTARY_APPLE_ID`, `NOTARY_TEAM_ID`, `NOTARY_PASSWORD` | Your Apple ID, team ID and an app-specific password |
