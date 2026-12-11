#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK}"
bt="$sdk/build-tools/35.0.0"
platform="$sdk/platforms/android-35/android.jar"
out=build/packaging
mkdir -p "$out/classes" "$out/dex" dist
"$bt/aapt2" compile --dir res -o "$out/resources.zip"
"$bt/aapt2" link -o "$out/base.apk" -I "$platform" --manifest AndroidManifest.xml -A web "$out/resources.zip"
java -m jdk.compiler/com.sun.tools.javac.Main -source 8 -target 8 -Xlint:-options -bootclasspath "$platform:$bt/core-lambda-stubs.jar" -d "$out/classes" src/io/spendingpulse/*.java
(cd "$out/classes" && zip -q -r -FS ../classes.zip .)
"$bt/d8" --lib "$platform" --min-api 26 --output "$out/dex" "$out/classes.zip"
zig="${ZIG:-zig}"
abis=(arm64-v8a armeabi-v7a x86 x86_64)
targets=(aarch64-linux-android arm-linux-android x86-linux-android x86_64-linux-android)
for i in "${!abis[@]}"; do
  lib="$out/lib/${abis[$i]}"
  mkdir -p "$lib"
  "$zig" cc -target "${targets[$i]}" -nostdlib -fPIC -shared -Oz -Wl,-z,max-page-size=16384 -Wl,-soname,libpulse.so native/rate.c -o "$lib/libpulse.so"
done
cp "$out/dex/classes.dex" "$out/classes.dex"
if [[ -z "${SIGNING_STORE:-}" ]]; then
  SIGNING_STORE="$HOME/.android/spending-pulse-preview.jks"
  mkdir -p "$(dirname "$SIGNING_STORE")"
  export STORE_PASS=android KEY_ALIAS=preview
  if [[ ! -f "$SIGNING_STORE" ]]; then
    keytool -genkeypair -keystore "$SIGNING_STORE" -storepass:env STORE_PASS -keypass:env STORE_PASS -alias "$KEY_ALIAS" -dname "CN=Spending Pulse Preview" -keyalg RSA -keysize 2048 -validity 10000 >/dev/null
  fi
fi
for edition in arm64-v8a universal; do
  cp "$out/base.apk" "$out/package.apk"
  if [[ "$edition" == universal ]]; then libs=(lib); else libs=("lib/$edition"); fi
  (cd "$out" && zip -0 -q -r package.apk classes.dex "${libs[@]}")
  "$bt/zipalign" -P 16 -f 4 "$out/package.apk" "$out/aligned.apk"
  apk="dist/spending-pulse-$edition.apk"
  "$bt/apksigner" sign --ks "$SIGNING_STORE" --ks-key-alias "$KEY_ALIAS" --ks-pass env:STORE_PASS --out "$apk" "$out/aligned.apk"
  "$bt/apksigner" verify --verbose "$apk"
done
(cd dist && sha256sum *.apk > SHA256SUMS)
