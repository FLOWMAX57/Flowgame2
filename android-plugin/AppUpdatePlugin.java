package com.lastsignal.game;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * تحديث التطبيق الكامل من داخل اللعبة:
 *  info()            → رقم إصدار التطبيق المثبّت (versionCode) + اسمه
 *  download({url})   → ينزّل الـ APK في كاش التطبيق، ويبعت حدث "progress" {p: 0..1}
 *  install()         → يفتح شاشة تثبيت أندرويد. لو صلاحية "التثبيت من مصادر غير معروفة" مقفولة،
 *                      يفتح إعدادها ويرجّع {needPerm:true} (اللعبة تعيد المحاولة لما اللاعب يرجع)
 */
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {
    private volatile boolean busy = false;

    private File apkFile() {
        File dir = new File(getContext().getCacheDir(), "updates");
        dir.mkdirs();
        return new File(dir, "update.apk");
    }

    @PluginMethod
    public void info(PluginCall call) {
        try {
            Context c = getContext();
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
            JSObject r = new JSObject();
            r.put("versionCode", code);
            r.put("versionName", pi.versionName);
            r.put("canInstall", canInstall());
            call.resolve(r);
        } catch (Exception e) { call.reject("INFO_FAIL: " + e.getMessage()); }
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls();
    }

    @PluginMethod
    public void download(PluginCall call) {
        final String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) { call.reject("BAD_URL"); return; }
        if (busy) { call.reject("BUSY"); return; }
        busy = true;
        new Thread(() -> {
            HttpURLConnection con = null;
            File out = apkFile(), tmp = new File(out.getPath() + ".part");
            try {
                String u = url;
                for (int hop = 0; hop < 6; hop++) {          // تتبع التحويلات يدوياً (GitHub بيحوّل لدومين تاني)
                    con = (HttpURLConnection) new URL(u).openConnection();
                    con.setInstanceFollowRedirects(false);
                    con.setConnectTimeout(20000); con.setReadTimeout(30000);
                    con.setRequestProperty("Accept", "application/octet-stream");
                    int st = con.getResponseCode();
                    if (st >= 300 && st < 400) { String loc = con.getHeaderField("Location"); con.disconnect(); con = null; if (loc == null) throw new Exception("NO_LOCATION"); u = new URL(new URL(u), loc).toString(); continue; }
                    if (st != 200) throw new Exception("HTTP_" + st);
                    break;
                }
                if (con == null) throw new Exception("TOO_MANY_REDIRECTS");
                long total = con.getContentLengthLong(), got = 0; long lastEmit = 0;
                try (InputStream in = con.getInputStream(); FileOutputStream fo = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[64 * 1024]; int n;
                    while ((n = in.read(buf)) > 0) {
                        fo.write(buf, 0, n); got += n;
                        long now = System.currentTimeMillis();
                        if (now - lastEmit > 250) { lastEmit = now; JSObject p = new JSObject(); p.put("p", total > 0 ? (double) got / total : -1); p.put("bytes", got); notifyListeners("progress", p); }
                    }
                }
                if (total > 0 && got != total) throw new Exception("INCOMPLETE");
                if (out.exists()) out.delete();
                if (!tmp.renameTo(out)) throw new Exception("RENAME_FAIL");
                JSObject r = new JSObject(); r.put("bytes", got); call.resolve(r);
            } catch (Exception e) {
                tmp.delete();
                call.reject("DOWNLOAD_FAIL: " + e.getMessage());
            } finally {
                if (con != null) con.disconnect();
                busy = false;
            }
        }).start();
    }

    @PluginMethod
    public void install(PluginCall call) {
        try {
            File f = apkFile();
            if (!f.exists()) { call.reject("NO_FILE"); return; }
            if (!canInstall()) {
                Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(s);
                JSObject r = new JSObject(); r.put("needPerm", true); call.resolve(r); return;
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            JSObject r = new JSObject(); r.put("started", true); call.resolve(r);
        } catch (Exception e) { call.reject("INSTALL_FAIL: " + e.getMessage()); }
    }
}
