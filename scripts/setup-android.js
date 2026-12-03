// يشغَّل بعد: npx cap add android
// ينسخ الإضافة، ويضيف الصلاحيات واعتماد Nearby، ويثبت الوضع الأفقي.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const app = path.join(root, 'android', 'app');
const javaDir = path.join(app, 'src', 'main', 'java', 'com', 'lastsignal', 'game');
fs.mkdirSync(javaDir, { recursive: true });
for (const f of ['LocalNetPlugin.java', 'MainActivity.java'])
  fs.copyFileSync(path.join(root, 'android-plugin', f), path.join(javaDir, f));

// AndroidManifest
const mp = path.join(app, 'src', 'main', 'AndroidManifest.xml');
let m = fs.readFileSync(mp, 'utf8');
if (!m.includes('BLUETOOTH_ADVERTISE')) {
  const perms = `
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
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

// Gradle: اعتماد Nearby
const gp = path.join(app, 'build.gradle');
let g = fs.readFileSync(gp, 'utf8');
if (!g.includes('play-services-nearby'))
  g = g.replace(/dependencies\s*\{/, "dependencies {\n    implementation 'com.google.android.gms:play-services-nearby:19.1.0'");
fs.writeFileSync(gp, g);
console.log('android project patched');
