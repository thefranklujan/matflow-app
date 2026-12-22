#!/bin/bash
# Build an internal-only IPA locally. Upload and tester distribution are separate.
set -euo pipefail
cd "$(dirname "$0")/.."
export MATFLOW_IOS_TARGET=testflight COCOAPODS_DISABLE_STATS=1
node_modules/.bin/cap sync ios --deployment
config=ios/App/App/capacitor.config.json
origin=$(plutil -extract server.url raw "$config")
[[ "$origin" == 'https://matflow-app-git-codex-matflow-testflight-craftedkitchens.vercel.app' &&
   "$(plutil -extract server.cleartext raw "$config")" == false &&
   "$(plutil -extract ios.webContentsDebuggingEnabled raw "$config")" == false &&
   "$(plutil -extract ios.appendUserAgent raw "$config")" == MatFlowNative ]] ||
  { echo "Unexpected native configuration. Stopping before signing." >&2; exit 1; }

# No redirect following, SSO credentials, or protection tokens. Verify what
# a fresh install would actually reach, then check the student entry page.
for path in /api/auth/beta-ready /student/sign-up; do
  expected=200
  if [[ "$path" == /api/auth/beta-ready ]]; then expected=204; fi
  status=$(curl --silent --show-error --max-time 25 --output /dev/null --write-out '%{http_code}' \
    -A 'MatFlowNative' "$origin$path")
  if [[ "$status" != "$expected" ]]; then
    echo "Beta unavailable on a new phone ($path returned HTTP $status). Stopping before signing." >&2
    exit 1
  fi
done

mkdir -p ios/App/output
output=$(mktemp -d "$PWD/ios/App/output/testflight.XXXXXXXX")
echo "Building in $output"
xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$output/MatFlow.xcarchive" \
  -allowProvisioningUpdates archive
xcodebuild -exportArchive -archivePath "$output/MatFlow.xcarchive" \
  -exportOptionsPlist ios/App/TestFlightExportOptions.plist -exportPath "$output/export" \
  -allowProvisioningUpdates
