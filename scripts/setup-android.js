// يشغَّل بعد: npx cap add android
// ينسخ الإضافة، ويضيف الصلاحيات واعتماد Nearby، ويثبت الوضع الأفقي.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const app = path.join(root, 'android', 'app');
const javaDir = path.join(app, 'src', 'main', 'java', 'com', 'lastsignal', 'game');
fs.mkdirSync(javaDir, { recursive: true });
for (const f of ['LocalNetPlugin.java', 'GoogleAuthPlugin.java', 'AppIconPlugin.java', 'AppUpdatePlugin.java', 'MainActivity.java'])
  fs.copyFileSync(path.join(root, 'android-plugin', f), path.join(javaDir, f));

// AndroidManifest
const mp = path.join(app, 'src', 'main', 'AndroidManifest.xml');
let m = fs.readFileSync(mp, 'utf8');
if (!m.includes('BLUETOOTH_ADVERTISE')) {
  const perms = `
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />
    <uses-permission android:name="android.permission.CHANGE_WIFI_STATE" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" tools:targetApi="s" />
    <uses-permission android:name="android.permission.NEARBY_WIFI_DEVICES" android:usesPermissionFlags="neverForLocation" tools:targetApi="tiramisu" />
`;
  m = m.replace('<application', perms + '\n    <application');
  if (!m.includes('xmlns:tools')) m = m.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ');
}
if (!m.includes('screenOrientation')) m = m.replace('<activity', '<activity android:screenOrientation="sensorLandscape"');
if (!m.includes('usesCleartextTraffic')) m = m.replace('<application', '<application android:usesCleartextTraffic="true"');
// أيقونات التطبيق القابلة للتبديل: كل واحدة activity-alias (الافتراضية 'signal' مفعّلة)
const ICONS = ['signal', 'red', 'gold', 'sand', 'neon', 'ice', 'flow', 'zain'];
const resDir = path.join(app, 'src', 'main', 'res');
for (const d of ['mipmap-xxxhdpi', 'mipmap-xxhdpi', 'mipmap-xhdpi', 'mipmap-hdpi', 'mipmap-mdpi']) {
  fs.mkdirSync(path.join(resDir, d), { recursive: true });
  for (const n of ICONS) fs.copyFileSync(path.join(root, 'android-plugin', 'icons', 'ic_' + n + '.png'), path.join(resDir, d, 'ic_' + n + '.png'));
}
if (!m.includes('Icon_signal')) {
  // نشيل فلتر LAUNCHER من النشاط الرئيسي؛ الـ aliases هي اللي بتظهر في قائمة التطبيقات
  m = m.replace(/<intent-filter>\s*<action android:name="android.intent.action.MAIN"\s*\/>\s*<category android:name="android.intent.category.LAUNCHER"\s*\/>\s*<\/intent-filter>/, '');
  const aliases = ICONS.map(n => `
        <activity-alias android:name="com.lastsignal.game.Icon_${n}" android:targetActivity="com.lastsignal.game.MainActivity"
            android:enabled="${n === 'signal'}" android:exported="true" android:icon="@mipmap/ic_${n}" android:roundIcon="@mipmap/ic_${n}" android:label="@string/app_name">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>`).join('');
  m = m.replace('</application>', aliases + '\n    </application>');
  if (m.includes('android.intent.category.LAUNCHER') === false) throw new Error('manifest alias patch failed');
}
// تحديث التطبيق من داخل اللعبة: صلاحية التثبيت + FileProvider (Capacitor بيضيفه عادة، نتأكد بس)
if (!m.includes('REQUEST_INSTALL_PACKAGES'))
  m = m.replace('<application', '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <application');
if (!m.includes('androidx.core.content.FileProvider'))
  m = m.replace('</application>', `
        <provider android:name="androidx.core.content.FileProvider" android:authorities="\${applicationId}.fileprovider"
            android:exported="false" android:grantUriPermissions="true">
            <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/file_paths" />
        </provider>
    </application>`);
fs.writeFileSync(mp, m);
{
  const xd = path.join(app, 'src', 'main', 'res', 'xml'), xp = path.join(xd, 'file_paths.xml');
  fs.mkdirSync(xd, { recursive: true });
  let x = fs.existsSync(xp) ? fs.readFileSync(xp, 'utf8') : '<?xml version="1.0" encoding="utf-8"?>\n<paths xmlns:android="http://schemas.android.com/apk/res/android">\n</paths>\n';
  if (!x.includes('name="app_updates"')) x = x.replace('</paths>', '    <cache-path name="app_updates" path="updates/" />\n</paths>');
  fs.writeFileSync(xp, x);
}

// ملء الشاشة حتى خلف النوتش/الحواف (مع MainActivity.goFullscreen)
try {
  const sp = path.join(app, 'src', 'main', 'res', 'values', 'styles.xml');
  let s = fs.readFileSync(sp, 'utf8');
  if (!s.includes('windowLayoutInDisplayCutoutMode')) {
    s = s.replace(/<\/style>/, '<item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>\n    </style>');
    fs.writeFileSync(sp, s);
  }
} catch (e) { console.log('styles.xml patch skipped:', e.message); }
try {
  const lp = path.join(app, 'src', 'main', 'res', 'layout', 'activity_main.xml');
  let l = fs.readFileSync(lp, 'utf8');
  if (l.includes('fitsSystemWindows="true"')) { l = l.replace(/fitsSystemWindows="true"/g, 'fitsSystemWindows="false"'); fs.writeFileSync(lp, l); }
} catch (e) { console.log('activity_main.xml patch skipped:', e.message); }

// Gradle: اعتماد Nearby
const gp = path.join(app, 'build.gradle');
let g = fs.readFileSync(gp, 'utf8');
if (!g.includes('play-services-nearby'))
  g = g.replace(/dependencies\s*\{/, "dependencies {\n    implementation 'com.google.android.gms:play-services-nearby:19.1.0'");
if (!g.includes('play-services-auth'))
  g = g.replace(/dependencies\s*\{/, "dependencies {\n    implementation 'com.google.android.gms:play-services-auth:20.7.0'");
// توقيع بمفتاح ثابت: المسار صريح لأن مكان debug.keystore الافتراضي بيختلف حسب الجهاز
if (!g.includes('DEBUG_KEYSTORE_PATH'))
  g += "\nif (System.getenv('DEBUG_KEYSTORE_PATH')) {\n    android.signingConfigs.debug.storeFile = file(System.getenv('DEBUG_KEYSTORE_PATH'))\n}\n";
// رقم إصدار التطبيق = رقم البناء في GitHub Actions، عشان التحديث من داخل اللعبة يعرف مين أحدث
const VC = parseInt(process.env.APP_VERSION_CODE || '', 10);
if (VC > 0) {
  g = g.replace(/versionCode\s+\d+/, 'versionCode ' + VC).replace(/versionName\s+"[^"]*"/, 'versionName "1.' + VC + '"');
  console.log('versionCode =', VC);
}
fs.writeFileSync(gp, g);
console.log('android project patched');
