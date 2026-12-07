// يشغَّل بعد: npx cap add android
// ينسخ الإضافة، ويضيف الصلاحيات واعتماد Nearby، ويثبت الوضع الأفقي.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const app = path.join(root, 'android', 'app');
const javaDir = path.join(app, 'src', 'main', 'java', 'com', 'lastsignal', 'game');
fs.mkdirSync(javaDir, { recursive: true });
for (const f of ['LocalNetPlugin.java', 'GoogleAuthPlugin.java', 'MainActivity.java'])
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
fs.writeFileSync(mp, m);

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
fs.writeFileSync(gp, g);
console.log('android project patched');
