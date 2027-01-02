#!/usr/bin/env bash
# Runs the iOS tests on a simulator: scripts/test-ios.sh [xcodebuild arguments].
# GLINT_IOS_DEVICE picks another simulator by name.
set -euo pipefail

cd "$(dirname "$0")/../ios"
rm -rf build/Test.xcresult
exec xcodebuild test -project Glint.xcodeproj -scheme Glint \
  -destination "platform=iOS Simulator,name=${GLINT_IOS_DEVICE:-iPhone Duo}" \
  -derivedDataPath build -resultBundlePath build/Test.xcresult "$@"
