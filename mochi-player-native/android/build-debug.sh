#!/usr/bin/env bash
set -euo pipefail

crate_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-"$HOME/Android/Sdk"}}
ndk=${ANDROID_NDK_HOME:-"$sdk/ndk/27.2.12479018"}
ndk_bin="$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin"
tools="$sdk/build-tools/36.0.0"
android_jar="$sdk/platforms/android-36/android.jar"
debug_keystore=${ANDROID_DEBUG_KEYSTORE:-"$HOME/.android/debug.keystore"}
output_path=${1:-"$crate_dir/target/TONNAM-Native-Preview-0.3.3.apk"}
mkdir -p -- "$(dirname -- "$output_path")"
output_path=$(realpath -- "$output_path")
staging=$(mktemp -d)
trap 'rm -r -- "$staging"' EXIT

export CARGO_TARGET_DIR=${CARGO_TARGET_DIR:-"$crate_dir/target"}
mkdir -p "$CARGO_TARGET_DIR"
CARGO_TARGET_DIR=$(cd "$CARGO_TARGET_DIR" && pwd)
if [ -n "${JAVA_HOME:-}" ]; then export PATH="$JAVA_HOME/bin:$PATH"; fi
export PATH="$ndk_bin:$PATH"

build_abi() {
    local target=$1 abi=$2
    local clang="$ndk_bin/${target}26-clang"
    local target_key=${target//-/_}
    local cargo_key=${target_key^^}
    env "CARGO_TARGET_${cargo_key}_LINKER=$clang" "CC_${target_key}=$clang" \
        "AR_${target_key}=$ndk_bin/llvm-ar" \
        "CARGO_TARGET_${cargo_key}_RUSTFLAGS=-C link-arg=-Wl,-z,max-page-size=16384" \
        cargo build --locked --manifest-path "$crate_dir/Cargo.toml" --lib --target "$target"
    mkdir -p "$staging/lib/$abi"
    "$ndk_bin/llvm-strip" --strip-debug \
        "$CARGO_TARGET_DIR/$target/debug/libmochi_player_native.so" \
        -o "$staging/lib/$abi/libmochi_player_native.so"
}

build_abi aarch64-linux-android arm64-v8a
build_abi x86_64-linux-android x86_64

"$tools/aapt2" link --manifest "$crate_dir/android/AndroidManifest.xml" \
    -I "$android_jar" --debug-mode -o "$staging/unsigned.apk"
mkdir -p "$staging/classes"
javac --release 11 -classpath "$android_jar" -d "$staging/classes" "$crate_dir/android/PlayerActivity.java"
"$tools/d8" --lib "$android_jar" --min-api 26 --output "$staging" \
    "$staging"/classes/com/mochi/player/preview/*.class
(cd "$staging" && zip -q -0 -r unsigned.apk lib classes.dex)
"$tools/zipalign" -f -P 16 4 "$staging/unsigned.apk" "$staging/aligned.apk"
"$tools/apksigner" sign --ks "$debug_keystore" --ks-pass pass:android \
    --key-pass pass:android --out "$output_path" "$staging/aligned.apk"
"$tools/apksigner" verify "$output_path"
"$tools/zipalign" -c -P 16 4 "$output_path"
printf '%s\n' "$output_path"
