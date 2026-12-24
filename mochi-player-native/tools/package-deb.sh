#!/usr/bin/env bash
# Package an existing release binary. No browser runtime or previous .deb is needed.
set -euo pipefail
crate=$(cd "$(dirname "$0")/.." && pwd)
target_dir=${CARGO_TARGET_DIR:-"$crate/target"}
triple=${1:-$(rustc -vV | sed -n 's/^host: //p')}
case "$triple" in
    x86_64-unknown-linux-gnu) arch=amd64 ;;
    aarch64-unknown-linux-gnu) arch=arm64 ;;
    *) echo "Unsupported Debian target $triple" >&2; exit 2 ;;
esac
release="$target_dir/${1:+$1/}release"
version=$(sed -n 's/^version = "\(.*\)"/\1/p' "$crate/Cargo.toml")
staging=$(mktemp -d)
trap 'rm -r -- "$staging"' EXIT
package=tonnam-native-preview
chmod 755 "$staging"
mkdir -p "$staging/DEBIAN" "$staging/usr/share/applications" "$staging/usr/share/doc/$package"
install -D -m755 "$release/mochi-player-native" "$staging/usr/bin/$package"
install -m644 "$crate/assets/THREE-LICENSE.txt" "$crate/../mochi/public/fonts/OFL-IBM-Plex-Sans-Thai.txt" "$staging/usr/share/doc/$package/"
install -m644 "$crate"/assets/licenses/*.txt "$staging/usr/share/doc/$package/"
cat >"$staging/DEBIAN/control" <<CONTROL
Package: $package
Version: $version
Architecture: $arch
Maintainer: TONNAM
Section: games
Priority: optional
Depends: libc6, libgcc-s1, libstdc++6, libasound2t64 | libasound2, libxkbcommon0, libwayland-client0 | libx11-6, libvulkan1 | libegl1
Description: TONNAM standalone native player for published Studio scenes
CONTROL
cat >"$staging/usr/share/applications/$package.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=TONNAM Native Player Preview
Exec=$package
Terminal=false
Categories=Game;
DESKTOP
dpkg-deb -Zxz -z4 --build --root-owner-group "$staging" "$release/tonnam-player_${version}_${arch}.deb"
