#!/usr/bin/env node
import { existsSync, mkdirSync, copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

const rootDir = resolve(process.cwd());
const androidMainDir = resolve(rootDir, 'android/app/src/main');
const manifestPath = join(androidMainDir, 'AndroidManifest.xml');
const buildGradlePath = resolve(rootDir, 'android/app/build.gradle');
const nativeJavaSrc = resolve(rootDir, 'android-native-src/java/com/alshams/craft');
const nativeJavaDest = join(androidMainDir, 'java/com/alshams/craft');
const nativeDrawableSrc = resolve(rootDir, 'android-native-src/res/drawable');
const nativeDrawableDest = join(androidMainDir, 'res/drawable');

if (!existsSync(manifestPath)) {
  console.error('[prepare-android-apk] ❌ لم يتم العثور على android/app/src/main/AndroidManifest.xml — شغّل npx cap add android أولاً.');
  process.exit(1);
}

// 1. Copy native Java classes (MainActivity, ShamsForegroundService, ShamsBootReceiver, ShamsWatchdogJobService, ShamsNativePlugin)
mkdirSync(nativeJavaDest, { recursive: true });
for (const file of readdirSync(nativeJavaSrc)) {
  if (file.endsWith('.java')) {
    copyFileSync(join(nativeJavaSrc, file), join(nativeJavaDest, file));
  }
}

// 2. Copy native XML drawables + Falcon mascot, emblem & launcher mipmaps
mkdirSync(nativeDrawableDest, { recursive: true });
if (existsSync(nativeDrawableSrc)) {
  for (const file of readdirSync(nativeDrawableSrc)) {
    copyFileSync(join(nativeDrawableSrc, file), join(nativeDrawableDest, file));
  }
}
for (const imgName of [
  'jewel_falcon_icon.png',
  'jewel_falcon_search_icon.png',
  'jewel_shamosa_search_icon.png',
  'falcon_mascot_transparent.png',
  'alshams_falcon_emblem.png',
  'shamousa_mascot_transparent.png',
]) {
  const srcImg = resolve(rootDir, 'public', imgName);
  if (existsSync(srcImg)) {
    copyFileSync(srcImg, join(nativeDrawableDest, imgName));
  }
}
for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
  const mipmapSrc = resolve(rootDir, `android-native-src/res/mipmap-${density}`);
  const mipmapDest = join(androidMainDir, `res/mipmap-${density}`);
  if (existsSync(mipmapSrc)) {
    mkdirSync(mipmapDest, { recursive: true });
    for (const file of readdirSync(mipmapSrc)) {
      copyFileSync(join(mipmapSrc, file), join(mipmapDest, file));
    }
  }
}
const launcherBgSrc = resolve(rootDir, 'android-native-src/res/values/ic_launcher_background.xml');
if (existsSync(launcherBgSrc)) {
  const valuesDest = join(androidMainDir, 'res/values');
  mkdirSync(valuesDest, { recursive: true });
  copyFileSync(launcherBgSrc, join(valuesDest, 'ic_launcher_background.xml'));
}

// 3. Ensure ALL 20 required permissions + single unified Foreground Service + BootReceiver + Watchdog JobService in AndroidManifest.xml
const REQUIRED_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.USE_EXACT_ALARM',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.WAKE_LOCK',
  'android.permission.VIBRATE',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.RECORD_AUDIO',
  'android.permission.CAMERA',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.USE_BIOMETRIC',
  'android.permission.USE_FINGERPRINT',
  'android.permission.REQUEST_INSTALL_PACKAGES',
];

let manifest = readFileSync(manifestPath, 'utf8');

for (const perm of REQUIRED_PERMISSIONS) {
  const permRegex = new RegExp(`android:name=["']${perm.replace(/\./g, '\\.')}["']`);
  if (!permRegex.test(manifest)) {
    manifest = manifest.replace(
      /<application\b/,
      `    <uses-permission android:name="${perm}" />\n    <application`
    );
  }
}

// Ensure MainActivity uses singleTop so tapping overlay Jewel or OAuth deep link never duplicates task stack
manifest = manifest.replace(
  /android:launchMode="singleTask"/g,
  'android:launchMode="singleTop"'
);

// Ensure MainActivity has custom-scheme deep link intent-filter for instant OAuth return-to-app
const OAUTH_DEEPLINK_START = '<!-- ALSHAMS_OAUTH_DEEPLINK_START -->';
const OAUTH_DEEPLINK_END = '<!-- ALSHAMS_OAUTH_DEEPLINK_END -->';
const oauthDeeplinkBlock = `${OAUTH_DEEPLINK_START}
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="com.alshams.craft" android:host="auth-callback" />
                <data android:scheme="com.alshams.craft" android:host="open" />
            </intent-filter>
            ${OAUTH_DEEPLINK_END}`;

if (manifest.includes(OAUTH_DEEPLINK_START) && manifest.includes(OAUTH_DEEPLINK_END)) {
  manifest = manifest.replace(
    new RegExp(`${OAUTH_DEEPLINK_START}[\\s\\S]*?${OAUTH_DEEPLINK_END}`),
    oauthDeeplinkBlock
  );
} else if (!manifest.includes('android:scheme="com.alshams.craft"')) {
  manifest = manifest.replace(
    /<\/activity>/,
    `\n            ${oauthDeeplinkBlock}\n        </activity>`
  );
}

const NATIVE_COMPONENTS_START = '<!-- ALSHAMS_NATIVE_COMPONENTS_START -->';
const NATIVE_COMPONENTS_END = '<!-- ALSHAMS_NATIVE_COMPONENTS_END -->';
const nativeComponentsBlock = `${NATIVE_COMPONENTS_START}
        <!-- Single Unified Foreground Service (Floating Jewel + Live Notifications & Background Sync) -->
        <service
            android:name=".ShamsForegroundService"
            android:enabled="true"
            android:exported="false"
            android:stopWithTask="false"
            android:foregroundServiceType="mediaPlayback|specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="Floating Al-Shamsawya quick-access jewel overlay, live notifications, and background sync" />
        </service>

        <!-- Lightweight Watchdog JobService to revive ShamsForegroundService if killed by OS -->
        <service
            android:name=".ShamsWatchdogJobService"
            android:permission="android.permission.BIND_JOB_SERVICE"
            android:exported="false" />

        <!-- Boot & App Update Receiver to auto-start unified service and arm keep-alive alarms -->
        <receiver
            android:name=".ShamsBootReceiver"
            android:enabled="true"
            android:exported="true"
            android:directBootAware="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.LOCKED_BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.QUICKBOOT_POWERON" />
            </intent-filter>
        </receiver>

        <!-- AlarmManager Exact Wake-up Receiver (every 15m + immediate re-arm on kill) -->
        <receiver
            android:name=".ShamsKeepAliveReceiver"
            android:enabled="true"
            android:exported="false" />
        ${NATIVE_COMPONENTS_END}`;

if (manifest.includes(NATIVE_COMPONENTS_START) && manifest.includes(NATIVE_COMPONENTS_END)) {
  const blockRegex = new RegExp(
    `${NATIVE_COMPONENTS_START}[\\s\\S]*?${NATIVE_COMPONENTS_END}`
  );
  manifest = manifest.replace(blockRegex, nativeComponentsBlock);
} else {
  manifest = manifest.replace(
    /<\/application>/,
    `        ${nativeComponentsBlock}\n    </application>`
  );
}

writeFileSync(manifestPath, manifest, 'utf8');

// 4. Patch android/app/build.gradle for release signing & dynamic OTA versionCode/versionName
if (existsSync(buildGradlePath)) {
  let gradle = readFileSync(buildGradlePath, 'utf8');

  // Read fallback version from public/android-ota.json
  let otaVersionCode = 1;
  let otaVersionName = '1.0.0';
  const otaPath = resolve(rootDir, 'public/android-ota.json');
  if (existsSync(otaPath)) {
    try {
      const ota = JSON.parse(readFileSync(otaPath, 'utf8'));
      if (Number(ota.versionCode) > 0) otaVersionCode = Number(ota.versionCode);
      if (typeof ota.versionName === 'string' && ota.versionName.trim()) {
        otaVersionName = ota.versionName.trim();
      }
    } catch {}
  }

  gradle = gradle.replace(
    /versionCode\s*=?[^\n]*/,
    `versionCode = ((System.getenv("ALSHAMS_VERSION_CODE") ?: "${otaVersionCode}") as String).toInteger()`
  );
  gradle = gradle.replace(
    /versionName\s*=?[^\n]*/,
    `versionName = ((System.getenv("ALSHAMS_VERSION_NAME") ?: "${otaVersionName}") as String)`
  );

  const SIGNING_MARKER = '// ALSHAMS_RELEASE_SIGNING_CONFIG';
  if (!gradle.includes(SIGNING_MARKER)) {
    const signingBlock = `${SIGNING_MARKER}
    signingConfigs {
        release {
            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (ksPath != null && !ksPath.isEmpty()) {
                storeFile file(ksPath)
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                signingConfig signingConfigs.release
            }`;
    gradle = gradle.replace(/buildTypes\s*\{\s*release\s*\{/, signingBlock);
  }

  writeFileSync(buildGradlePath, gradle, 'utf8');
}

console.log('[prepare-android-apk] ✅ تم حقن الـ 20 إذناً، والخدمة الأمامية الموحدة، وBootReceiver، وWatchdog JobService، وجوهرة الشمساوية، وإعدادات التوقيع بنجاح.');
