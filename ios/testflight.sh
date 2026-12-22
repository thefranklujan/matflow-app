#!/bin/bash
# Build an internal-only IPA locally. Upload and tester distribution are separate.
set -euo pipefail
cd "$(dirname "$0")/.."
export MATFLOW_IOS_TARGET=testflight COCOAPODS_DISABLE_STATS=1
node_modules/.bin/cap sync ios --deployment
config=ios/App/App/capacitor.config.json
origin=$(plutil -extract server.url raw "$config")
[[ "$origin" == 'https://matflow-iphone-craftedkitchens.vercel.app' &&
   "$(plutil -extract server.cleartext raw "$config")" == false &&
   "$(plutil -extract ios.webContentsDebuggingEnabled raw "$config")" == false &&
   "$(plutil -extract ios.appendUserAgent raw "$config")" == MatFlowNative ]] ||
  { echo "Unexpected native configuration. Stopping before signing." >&2; exit 1; }

# No redirect following, SSO credentials, or protection tokens. Verify what
# a fresh install would actually reach, then check the student entry page.
for path in /api/auth/beta-ready /api/auth/testflight /student/sign-up /api/auth/session; do
  expected=200
  case "$path" in
    /api/auth/beta-ready) expected=204 ;;
    /student/sign-up) expected=307 ;;
    /api/auth/session) expected=401 ;;
  esac
  result=$(curl --silent --show-error --max-time 25 --output /dev/null --write-out '%{http_code} %{redirect_url}' \
    -A 'MatFlowNative' "$origin$path")
  status=${result%% *}
  if [[ "$status" != "$expected" || ( "$status" == 307 && "${result#* }" != "$origin/api/auth/testflight" ) ]]; then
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
