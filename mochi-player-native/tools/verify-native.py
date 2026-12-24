"""Audit resolved runtime dependencies and the packaged native Player."""
import argparse
import subprocess
import zipfile
from pathlib import Path

CRATE = Path(__file__).resolve().parents[1]
ABIS = {"arm64-v8a": ("aarch64-linux-android", 183), "x86_64": ("x86_64-linux-android", 62)}
BROWSER_CRATES = ("tauri", "wry", "webkit", "javascriptcore", "webview", "cef",
                  "chromium", "wasm-bindgen", "web-sys", "js-sys", "deno_core")
BROWSER_LIBS = (b"libwebkit", b"webview2loader.dll", b"libcef.", b"libjavascriptcore",
                b"createcorewebview2environment", b"libxul.", b"libmonochrome.so")


def require(condition, message):
    if not condition:
        raise SystemExit(f"Native Player check failed: {message}")


def verify_tree(target):
    output = subprocess.check_output(
        ["cargo", "tree", "--locked", "--target", target, "--edges", "normal",
         "--prefix", "none", "--format", "{p}"], cwd=CRATE, text=True)
    names = {line.split()[0] for line in output.splitlines() if line.strip()}
    forbidden = sorted(n for n in names if n.startswith(BROWSER_CRATES))
    require(not forbidden, f"{target} contains {forbidden}")
    require({"wgpu", "egui", "mochi-kernel", "mlua"} <= names, f"{target} missing Player dependencies")
    print(f"{target}: {len(names)} runtime crates, egui + wgpu + mochi-kernel + Luau, no browser crates")


def verify_binary(data, label):
    lower = data.lower()
    for lib in BROWSER_LIBS:
        require(lib not in lower and lib.decode().encode("utf-16le") not in lower,
                f"{label} references {lib.decode()}")


def verify_android(path):
    with zipfile.ZipFile(path) as archive:
        prefix = "base/" if path.suffix == ".aab" else ""
        dex_path = "base/dex/classes.dex" if prefix else "classes.dex"
        native = {f"{prefix}lib/{abi}/libmochi_player_native.so" for abi in ABIS}
        native |= {f"{prefix}lib/{abi}/libc++_shared.so" for abi in ABIS}
        files = [n for n in archive.namelist() if not n.endswith("/")]
        require(len(files) == len(set(files)), "duplicate archive entries")
        require({n for n in files if n.endswith(".so")} == native, "unexpected JNI libraries")
        require([n for n in files if n.endswith(".dex")] == [dex_path], "unexpected DEX files")
        for name in files:
            require(not name.lower().endswith((".html", ".htm", ".js", ".mjs", ".wasm", ".css")),
                    f"packaged web content {name}")
        dex = archive.read(dex_path)
        require(b"Landroid/app/NativeActivity;" in dex, "missing NativeActivity")
        for marker in (b"Landroid/webkit/", b"Lapp/tauri/", b"Lcom/getcapacitor/"):
            require(marker not in dex, f"DEX references {marker.decode()}")
        for abi, (target, machine) in ABIS.items():
            verify_tree(target)
            data = archive.read(f"{prefix}lib/{abi}/libmochi_player_native.so")
            require(data.startswith(b"\x7fELF\x02\x01") and int.from_bytes(data[18:20], "little") == machine,
                    f"invalid {abi} library")
            require(b"ANativeActivity_onCreate\0" in data, f"missing {abi} native entry")
            verify_binary(data, abi)
            cpp = archive.read(f"{prefix}lib/{abi}/libc++_shared.so")
            require(cpp.startswith(b"\x7fELF\x02\x01") and int.from_bytes(cpp[18:20], "little") == machine,
                    f"invalid {abi} C++ library")
            verify_binary(cpp, abi)
        print(f"{path.name}: NativeActivity, arm64-v8a + x86_64, no web payload or WebView references")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path)
    parser.add_argument("--target", help="Desktop Rust target triple (defaults to host)")
    args = parser.parse_args()
    if args.artifact.suffix in {".apk", ".aab"}:
        verify_android(args.artifact)
        return
    target = args.target or next(line.split()[1] for line in
                                 subprocess.check_output(["rustc", "-vV"], text=True).splitlines()
                                 if line.startswith("host:"))
    verify_tree(target)
    data = args.artifact.read_bytes()
    require(data.startswith(b"MZ" if "windows" in target else b"\x7fELF"), "invalid desktop binary")
    verify_binary(data, args.artifact.name)
    print(f"{args.artifact.name}: no known browser runtime library markers")


if __name__ == "__main__":
    main()
