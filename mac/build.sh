#!/bin/bash
# Codex Prism R10 · Modified 2026-12-31 · GPL-3.0-only · See NOTICE
# Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE
# Codex Prism R8 · Modified 2026-12-28 · GPL-3.0-only · See NOTICE
# Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE
# Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE
# Codex Prism macOS · GPL-3.0-only
set -euo pipefail
export COPYFILE_DISABLE=1
umask 022
cd "$(dirname "$0")/.."
mkdir -p work outputs
build=$(mktemp -d "$PWD/work/build-XXXXXX")
app="$build/Codex Prism.app"
resources="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$resources" "$build/Prism.iconset"
node mac/stage.mjs "$resources/Prism"
cp "$resources/Prism/mac/Info.plist" "$app/Contents/"
export SWIFT_MODULE_CACHE_PATH="$PWD/work/swift-cache"
swiftc -module-cache-path "$SWIFT_MODULE_CACHE_PATH" -O -file-prefix-map "$resources/Prism=." -target arm64-apple-macos13.0 "$resources/Prism/mac/Launcher.swift" -o "$app/Contents/MacOS/PrismLauncher"
(cd "$build" && swift -module-cache-path "$SWIFT_MODULE_CACHE_PATH" "$resources/Prism/mac/Icon.swift" && iconutil -c icns Prism.iconset -o "$resources/Prism.icns")
# macOS may attribute the launched client's privacy requests to Prism.
plist="$app/Contents/Info.plist"
plutil -lint "$plist"
for service in Microphone Camera AudioCapture AppleEvents DesktopFolder Location \
    Calendars CalendarsFullAccess Reminders RemindersFullAccess LocalNetwork; do
  key="NS${service}UsageDescription"
  usage=$(plutil -extract "$key" raw -expect string -o - "$plist")
  [[ "$usage" =~ [^[:space:]] ]] || { echo "Empty $key" >&2; exit 1; }
done
plutil -extract NSBonjourServices xml1 -expect array -o /dev/null "$plist"
[[ $(plutil -extract NSBonjourServices.0 raw -expect string -o - "$plist") == _googlecast._tcp ]] || {
  echo "Invalid NSBonjourServices" >&2; exit 1;
}
codesign --force --sign - "$app"
codesign --verify --strict "$app"
ditto -c -k --norsrc --noextattr --noacl --keepParent "$app" "$build/Codex-Prism-R10-macOS-arm64.zip"
mv "$build/Codex-Prism-R10-macOS-arm64.zip" outputs/
echo "$app"
