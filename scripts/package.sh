#!/bin/bash
# Builds the Release app and wraps it in dist/WallpapersForMac.dmg.
#
# With no settings it signs "ad hoc": the app runs, but on other Macs the first
# launch needs System Settings → Privacy & Security → Open Anyway.
# For a warning-free download set:
#   SIGN_IDENTITY   "Developer ID Application: Your Name (TEAMID)"
#   NOTARY_APPLE_ID, NOTARY_TEAM_ID, NOTARY_PASSWORD (an app-specific password)
set -euo pipefail
cd "$(dirname "$0")/.."
IDENTITY="${SIGN_IDENTITY:--}"
rm -rf dist build-release && mkdir -p dist/dmg

xcodebuild -project RedditWallpaper.xcodeproj -scheme RedditWallpaper -configuration Release \
  -destination 'generic/platform=macOS' -derivedDataPath build-release \
  ONLY_ACTIVE_ARCH=NO CODE_SIGNING_ALLOWED=NO ${APP_VERSION:+MARKETING_VERSION="$APP_VERSION"} build \
  > dist/build.log 2>&1 || { grep -E "error:" dist/build.log | sort -u; exit 1; }

APP="dist/dmg/Wallpapers for Mac.app"
cp -R "build-release/Build/Products/Release/Wallpapers for Mac.app" "$APP"
if [ "$IDENTITY" = "-" ]; then
  codesign --force --deep --sign - "$APP"
else
  codesign --force --deep --options runtime --timestamp --sign "$IDENTITY" "$APP"
fi
codesign --verify --deep --strict "$APP"
lipo -archs "$APP/Contents/MacOS/WallpapersForMac"

ln -s /Applications dist/dmg/Applications
for attempt in 1 2 3; do # hdiutil is sometimes "busy" on CI machines
  hdiutil create -volname "Wallpapers for Mac" -srcfolder dist/dmg -ov -format UDZO dist/WallpapersForMac.dmg && break || sleep 5
done
if [ "$IDENTITY" != "-" ]; then
  codesign --timestamp --sign "$IDENTITY" dist/WallpapersForMac.dmg
fi
if [ -n "${NOTARY_APPLE_ID:-}" ]; then
  xcrun notarytool submit dist/WallpapersForMac.dmg --wait \
    --apple-id "$NOTARY_APPLE_ID" --team-id "$NOTARY_TEAM_ID" --password "$NOTARY_PASSWORD"
  xcrun stapler staple dist/WallpapersForMac.dmg
fi
ls -lh dist/WallpapersForMac.dmg
