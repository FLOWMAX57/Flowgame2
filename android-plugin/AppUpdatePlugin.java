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
            File out = apkFile(), tmp = new File(out.getPath() + ".part");
            Exception last = null;
            try {
                // نعيد المحاولة وكل مرة نكمل من آخر نقطة وصلنا لها (الـ .part بيفضل في الكاش)
                for (int attempt = 0; attempt < 8; attempt++) {
                    try {
                        fetchInto(url, tmp);
                        if (out.exists()) out.delete();
                        if (!tmp.renameTo(out)) throw new Exception("RENAME_FAIL");
                        JSObject r = new JSObject(); r.put("bytes", out.length()); call.resolve(r);
                        return;
                    } catch (Exception e) {
                        last = e;
                        String m = e.getMessage() == null ? "" : e.getMessage();
                        if (m.startsWith("HTTP_4") || m.equals("RENAME_FAIL")) break;
                        try { Thread.sleep(2000L * (attempt + 1)); } catch (InterruptedException ie) { break; }
                    }
                }
                call.reject("DOWNLOAD_FAIL: " + (last == null ? "UNKNOWN" : last.getMessage()));
            } finally {
                busy = false;
            }
        }).start();
    }

    // ينزّل من آخر نقطة في الـ .part بـ Range. لو السيرفر ما دعم الاستئناف يبدأ من الصفر.
    private void fetchInto(String url, File tmp) throws Exception {
        long have = tmp.exists() ? tmp.length() : 0;
        HttpURLConnection con = null;
        try {
            String u = url;
            for (int hop = 0; hop < 6; hop++) {          // تتبع التحويلات يدوياً (GitHub بيحوّل لدومين تاني)
                con = (HttpURLConnection) new URL(u).openConnection();
                con.setInstanceFollowRedirects(false);
                con.setConnectTimeout(20000); con.setReadTimeout(30000);
                con.setRequestProperty("Accept", "application/octet-stream");
                if (have > 0) con.setRequestProperty("Range", "bytes=" + have + "-");
                int st = con.getResponseCode();
                if (st >= 300 && st < 400) { String loc = con.getHeaderField("Location"); con.disconnect(); con = null; if (loc == null) throw new Exception("NO_LOCATION"); u = new URL(new URL(u), loc).toString(); continue; }
                break;
            }
            if (con == null) throw new Exception("TOO_MANY_REDIRECTS");
            int st = con.getResponseCode();
            if (st == 416 && have > 0) { con.disconnect(); con = null; tmp.delete(); fetchInto(url, tmp); return; }   // الملف الجزئي خربان: نبدأ من جديد
            boolean partial = st == 206;
            if (st != 200 && !partial) throw new Exception("HTTP_" + st);
            if (!partial) have = 0;                          // السيرفر ما قبل الاستئناف
            long remaining = con.getContentLengthLong();
            long total = remaining > 0 ? remaining + have : -1, got = have, lastEmit = 0;
            try (InputStream in = con.getInputStream(); FileOutputStream fo = new FileOutputStream(tmp, partial)) {
                byte[] buf = new byte[64 * 1024]; int n;
                while ((n = in.read(buf)) > 0) {
                    fo.write(buf, 0, n); got += n;
                    long now = System.currentTimeMillis();
                    if (now - lastEmit > 250) { lastEmit = now; JSObject p = new JSObject(); p.put("p", total > 0 ? (double) got / total : -1); p.put("bytes", got); notifyListeners("progress", p); }
                }
            }
            if (total > 0 && got != total) throw new Exception("INCOMPLETE");
        } finally {
            if (con != null) con.disconnect();
        }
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
