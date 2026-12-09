package com.lastsignal.game;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * تغيير أيقونة التطبيق: كل أيقونة activity-alias، واحدة بس مفعّلة.
 * التبديل بيتحفظ كطلب معلّق وبيتنفذ لما اللاعب يطلع من اللعبة (onStop)،
 * لأن تبديل الـ alias وسط اللعب ممكن يقفل التطبيق في بعض اللانشرات.
 */
@CapacitorPlugin(name = "AppIcon")
public class AppIconPlugin extends Plugin {
    static final String[] NAMES = {"signal", "red", "gold", "sand", "neon", "ice", "flow", "zain"};
    static final String PKG = "com.lastsignal.game.Icon_";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("appicon", Context.MODE_PRIVATE); }

    static String current(Context c) {
        PackageManager pm = c.getPackageManager();
        for (String n : NAMES) {
            int s = pm.getComponentEnabledSetting(new ComponentName(c.getPackageName(), PKG + n));
            if (s == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) return n;
        }
        return "signal";   // الافتراضي مفعّل في المانيفست (DEFAULT)
    }

    /** يُستدعى من MainActivity.onStop: ينفّذ الطلب المعلّق */
    static void applyPending(Context c) {
        try {
            String want = prefs(c).getString("pending", null);
            if (want == null || want.equals(current(c))) return;
            boolean ok = false; for (String n : NAMES) if (n.equals(want)) ok = true;
            if (!ok) return;
            PackageManager pm = c.getPackageManager();
            pm.setComponentEnabledSetting(new ComponentName(c.getPackageName(), PKG + want),
                    PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
            for (String n : NAMES) if (!n.equals(want))
                pm.setComponentEnabledSetting(new ComponentName(c.getPackageName(), PKG + n),
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        } catch (Exception e) {}
    }

    @PluginMethod
    public void set(PluginCall call) {
        String n = call.getString("name");
        if (n == null) { call.reject("NO_NAME"); return; }
        prefs(getContext()).edit().putString("pending", n).apply();
        JSObject r = new JSObject(); r.put("current", current(getContext())); r.put("pending", n);
        call.resolve(r);
    }

    @PluginMethod
    public void get(PluginCall call) {
        JSObject r = new JSObject(); r.put("current", current(getContext()));
        r.put("pending", prefs(getContext()).getString("pending", ""));
        call.resolve(r);
    }
}
