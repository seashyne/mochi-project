#!/usr/bin/env bash
# Run on a test emulator with the preview installed. No account is needed.
set -euo pipefail
case "${ANDROID_SERIAL:-}" in
    emulator-*) ;;
    *) echo 'Set ANDROID_SERIAL to the test emulator, e.g. emulator-5554.' >&2; exit 2 ;;
esac
pkg=com.mochi.player.preview
component="$pkg/.PlayerActivity"
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-"$HOME/Android/Sdk"}}
adb="$sdk/platform-tools/adb"
active() {
    "$adb" shell dumpsys activity activities | grep -E '(topResumedActivity|mResumedActivity)' | grep -F "$component"
}
process_id() {
    "$adb" shell pidof "$pkg" | tr -d '\r'
}
"$adb" shell am start -W -n "$component"
sleep 3
active
pid=$(process_id)
for round in 1 2 3; do
    # Android may start a replacement before the old activity gets Destroy.
    active
    "$adb" shell am start -W -R 2 -n "$component"
    sleep 3
    active
    [[ "$(process_id)" == "$pid" ]]
    echo "Relaunch $round passed in process $pid"
done
