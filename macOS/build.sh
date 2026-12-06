#!/bin/zsh
set -eu

desktop_source=${0:A:h}
web_source=${desktop_source:h}/dist
destination=${1:-${desktop_source:h}/build}
mkdir -p "$destination"
destination=${destination:A}
app="$destination/🔥A股复盘.app"
resources="$app/Contents/Resources"
mkdir -p "$resources/web" "$app/Contents/MacOS"
cp "$desktop_source/Info.plist" "$app/Contents/Info.plist"
cp "$desktop_source"/{DesktopBridge.js,AppIcon.icns} "$resources/"
cp "${desktop_source:h}/shared/BrokerColumns.json" "$resources/"
cp "$web_source"/{app.js,data.js,quotes.js,news.js,review-stats.js,index.html,style.css,layout.css} "$resources/web/"
swiftc -O -parse-as-library -module-cache-path "$destination/.module-cache" -target "$(uname -m)-apple-macos13.0" \
  "$desktop_source"/{ReviewDesk.swift,BrokerTable.swift,GenericBroker.swift,ModernBroker.swift,VoiceInput.swift} -o "$app/Contents/MacOS/ReviewDesk"
codesign --force --sign - "$app"
