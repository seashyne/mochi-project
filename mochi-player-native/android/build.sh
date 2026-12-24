#!/usr/bin/env bash
set -euo pipefail

crate_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-"$HOME/Android/Sdk"}}
ndk=${ANDROID_NDK_HOME:-"$sdk/ndk/27.2.12479018"}
ndk_bin="$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin"
tools="$sdk/build-tools/36.0.0"
android_jar="$sdk/platforms/android-36/android.jar"
profile=release
cargo_args=(--release)
link_args=()
launch=false
apk=false
aab=false
output_path=
while (($#)); do
    case "$1" in
        --dev|--debug)
            if [[ "$1" == --dev ]]; then launch=true; fi
            profile=debug
            cargo_args=()
            link_args=(--debug-mode) ;;
        --apk) apk=true ;;
        --aab) aab=true ;;
        --skip-web) ;; # Compatibility with older wrappers.
        --output) output_path=${2:?Expected output path}; shift ;;
        *) echo "Unknown argument $1" >&2; exit 2 ;;
    esac
    shift
done
if ! $aab || $launch; then apk=true; fi
if $aab && [[ ! -f "${BUNDLETOOL_JAR:-}" ]]; then
    echo "Set BUNDLETOOL_JAR to bundletool-all.jar for --aab." >&2
    exit 2
fi
version=$(sed -n 's/^version = "\(.*\)"/\1/p' "$crate_dir/Cargo.toml")
grep -Fq "android:versionName=\"$version\"" "$crate_dir/android/AndroidManifest.xml"
export CARGO_TARGET_DIR=${CARGO_TARGET_DIR:-"$crate_dir/target"}
output_path=${output_path:-"$CARGO_TARGET_DIR/$profile/TONNAM-Player-$version.apk"}
mkdir -p -- "$(dirname -- "$output_path")"
output_path=$(realpath -- "$output_path")
staging=$(mktemp -d)
trap 'rm -r -- "$staging"' EXIT

mkdir -p "$CARGO_TARGET_DIR"
CARGO_TARGET_DIR=$(cd "$CARGO_TARGET_DIR" && pwd)
if [ -n "${JAVA_HOME:-}" ]; then export PATH="$JAVA_HOME/bin:$PATH"; fi
export PATH="$ndk_bin:$PATH"

# Upstream winit 0.30 ignores Destroy, leaving NativeActivity waiting forever.
# Scope the override to the Android build. The pinned lockfile stays untouched.
python3 "$crate_dir/android/winit.py" > "$staging/android.toml"

build_abi() {
    local target=$1 abi=$2
    local clang="$ndk_bin/${target}26-clang"
    local target_key=${target//-/_}
    local cargo_key=${target_key^^}
    env "CARGO_TARGET_${cargo_key}_LINKER=$clang" "CC_${target_key}=$clang" \
        "CXX_${target_key}=$ndk_bin/${target}26-clang++" \
        "AR_${target_key}=$ndk_bin/llvm-ar" \
        "CARGO_TARGET_${cargo_key}_RUSTFLAGS=-C link-arg=-Wl,-z,max-page-size=16384" \
        cargo --config "$staging/android.toml" build "${cargo_args[@]}" --locked --manifest-path "$crate_dir/Cargo.toml" --lib --target "$target"
    mkdir -p "$staging/lib/$abi"
    "$ndk_bin/llvm-strip" --strip-debug \
        "$CARGO_TARGET_DIR/$target/$profile/libmochi_player_native.so" \
        -o "$staging/lib/$abi/libmochi_player_native.so"
    cp "$ndk_bin/../sysroot/usr/lib/$target/libc++_shared.so" "$staging/lib/$abi/"
}

build_abi aarch64-linux-android arm64-v8a
build_abi x86_64-linux-android x86_64

if [[ -n "${ANDROID_KEYSTORE_PATH:-}" ]]; then
    store=$ANDROID_KEYSTORE_PATH
    alias_name=${ANDROID_KEY_ALIAS:?Set the signing key alias}
    export ANDROID_KEYSTORE_PASSWORD=${ANDROID_KEYSTORE_PASSWORD:?Set the keystore password}
    export ANDROID_KEY_PASSWORD=${ANDROID_KEY_PASSWORD:-"$ANDROID_KEYSTORE_PASSWORD"}
else
    echo "Signing this local preview with the Android development key." >&2
    store=${ANDROID_DEBUG_KEYSTORE:-"$HOME/.android/debug.keystore"}
    alias_name=androiddebugkey
    export ANDROID_KEYSTORE_PASSWORD=android ANDROID_KEY_PASSWORD=android
    if [[ ! -f "$store" ]]; then
        mkdir -p "$(dirname "$store")"
        keytool -genkeypair -keystore "$store" -alias "$alias_name" -keyalg RSA \
            -storepass android -keypass android -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
    fi
fi

mkdir -p "$staging/classes" "$staging/assets/licenses"
cp "$crate_dir"/assets/licenses/*.txt "$staging/assets/licenses/"
cp "$ndk/NOTICE.toolchain" "$staging/assets/licenses/ndk-toolchain.txt"
javac --release 11 -classpath "$android_jar" -d "$staging/classes" "$crate_dir/android/PlayerActivity.java"
"$tools/d8" --lib "$android_jar" --min-api 26 --output "$staging" \
    "$staging"/classes/com/mochi/player/preview/*.class
link_args+=(--manifest "$crate_dir/android/AndroidManifest.xml" -I "$android_jar")
base=${output_path%.apk}
base=${base%.aab}
if $apk; then
    "$tools/aapt2" link "${link_args[@]}" -o "$staging/unsigned.apk"
    (cd "$staging" && zip -q -0 -r unsigned.apk lib classes.dex assets)
    "$tools/zipalign" -f -P 16 4 "$staging/unsigned.apk" "$staging/aligned.apk"
    "$tools/apksigner" sign --ks "$store" --ks-key-alias "$alias_name" \
        --ks-pass env:ANDROID_KEYSTORE_PASSWORD --key-pass env:ANDROID_KEY_PASSWORD \
        --out "$staging/signed.apk" "$staging/aligned.apk"
    "$tools/apksigner" verify "$staging/signed.apk"
    "$tools/zipalign" -c -P 16 4 "$staging/signed.apk"
    cp "$staging/signed.apk" "$base.apk"
    echo "$base.apk"
fi
if $aab; then
    "$tools/aapt2" link "${link_args[@]}" --proto-format -o "$staging/proto.apk"
    (
        cd "$staging"
        mkdir manifest dex
        unzip -qo proto.apk
        mv AndroidManifest.xml manifest/
        mv classes.dex dex/
        zip -qr base.zip manifest dex lib resources.pb assets
    )
    java -jar "$BUNDLETOOL_JAR" build-bundle --modules="$staging/base.zip" --output="$staging/player.aab"
    jarsigner -keystore "$store" -storepass:env ANDROID_KEYSTORE_PASSWORD -keypass:env ANDROID_KEY_PASSWORD \
        "$staging/player.aab" "$alias_name"
    java -jar "$BUNDLETOOL_JAR" validate --bundle="$staging/player.aab"
    cp "$staging/player.aab" "$base.aab"
    echo "$base.aab"
fi
if $launch; then
    "$sdk/platform-tools/adb" install -r "$base.apk"
    "$sdk/platform-tools/adb" shell am start -W -n com.mochi.player.preview/.PlayerActivity
fi
