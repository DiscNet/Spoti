#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
SDK="$ANDROID_HOME"
BT="$SDK/build-tools/35.0.0"
JAR="$SDK/platforms/android-35/android.jar"
rm -rf build
mkdir -p build/gen build/classes build/dex
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -o build/base.apk --manifest AndroidManifest.xml -I "$JAR" --java build/gen -R build/res.zip
find src build/gen -name '*.java' > build/sources.txt
javac --release 8 -encoding UTF-8 -classpath "$JAR" -d build/classes @build/sources.txt
find build/classes -name '*.class' -print0 | xargs -0 "$BT/d8" --min-api 26 --lib "$JAR" --output build/dex
cp build/base.apk build/unsigned.apk
(cd build/dex && zip -q -j ../unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk
keytool -genkeypair -keystore build/notifier-debug.jks -storepass android -keypass android -alias notifier -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=VimoBr Updates test" -noprompt
"$BT/apksigner" sign --ks build/notifier-debug.jks --ks-pass pass:android --key-pass pass:android --out build/VimoBr-Updates.apk build/aligned.apk
"$BT/apksigner" verify --verbose build/VimoBr-Updates.apk
"$BT/aapt2" dump badging build/VimoBr-Updates.apk > build/badging.txt
head -20 build/badging.txt
