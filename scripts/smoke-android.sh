#!/usr/bin/env bash
set -euo pipefail
apk="${1:-dist/spending-pulse-universal.apk}"
adb install -r "$apk"
adb shell am start -W -n io.spendingpulse/.MainActivity
for i in {1..20}; do
  if adb shell uiautomator dump /sdcard/pulse.xml >/dev/null && adb shell cat /sdcard/pulse.xml | grep -iq 'Log expense'; then
    exit 0
  fi
  sleep 2
done
adb logcat -d -s AndroidRuntime:E
echo "Home screen did not expose Log expense" >&2
exit 1
