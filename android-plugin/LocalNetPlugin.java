package com.lastsignal.game;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.nearby.Nearby;
import com.google.android.gms.nearby.connection.AdvertisingOptions;
import com.google.android.gms.nearby.connection.ConnectionInfo;
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback;
import com.google.android.gms.nearby.connection.ConnectionResolution;
import com.google.android.gms.nearby.connection.ConnectionsClient;
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo;
import com.google.android.gms.nearby.connection.DiscoveryOptions;
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback;
import com.google.android.gms.nearby.connection.Payload;
import com.google.android.gms.nearby.connection.PayloadCallback;
import com.google.android.gms.nearby.connection.PayloadTransferUpdate;
import com.google.android.gms.nearby.connection.Strategy;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * LocalNet: اتصال محلي حقيقي بدون إنترنت بين الأجهزة القريبة.
 * يستخدم Google Nearby Connections (P2P_STAR): المضيف = Advertiser، واللاعبون = Discoverers.
 * النظام يختار تلقائياً الأنسب: Bluetooth / BLE / Wi-Fi Direct / Hotspot (لا يحتاج راوتر ولا شريحة).
 * يتطلب خدمات Google Play على الجهاز.
 */
@CapacitorPlugin(name = "LocalNet")
public class LocalNetPlugin extends Plugin {
    private static final String SERVICE_ID = "com.lastsignal.game";
    private static final Strategy STRATEGY = Strategy.P2P_STAR;
    private static final int REQ_PERMS = 7421;

    private static PluginCall pendingPerm;
    private ConnectionsClient client;
    private final Map<String, String> names = new HashMap<>();
    private final List<String> connected = new ArrayList<>();
    private String myName = "Player";

    @Override
    public void load() {
        client = Nearby.getConnectionsClient(getContext());
    }

    /* ---------- الصلاحيات ---------- */
    private List<String> needed() {
        List<String> l = new ArrayList<>();
        int sdk = Build.VERSION.SDK_INT;
        if (sdk >= 31) {
            l.add("android.permission.BLUETOOTH_ADVERTISE");
            l.add("android.permission.BLUETOOTH_CONNECT");
            l.add("android.permission.BLUETOOTH_SCAN");
        }
        if (sdk >= 33) l.add("android.permission.NEARBY_WIFI_DEVICES");
        if (sdk <= 32) {
            // أندرويد 12 بيتجاهل طلب الموقع الدقيق لو ما اتطلب معاه التقريبي
            l.add("android.permission.ACCESS_COARSE_LOCATION");
            l.add("android.permission.ACCESS_FINE_LOCATION");
        }
        return l;
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        List<String> missing = new ArrayList<>();
        for (String p : needed())
            if (ContextCompat.checkSelfPermission(getContext(), p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
        if (missing.isEmpty()) {
            JSObject o = new JSObject(); o.put("granted", true); call.resolve(o); return;
        }
        pendingPerm = call;
        getActivity().requestPermissions(missing.toArray(new String[0]), REQ_PERMS);
    }

    /** تُستدعى من MainActivity.onRequestPermissionsResult */
    public static void onPermResult(int req, String[] perms, int[] results) {
        if (req != REQ_PERMS || pendingPerm == null) return;
        boolean ok = results.length > 0;
        for (int r : results) if (r != PackageManager.PERMISSION_GRANTED) ok = false;
        JSObject o = new JSObject(); o.put("granted", ok);
        pendingPerm.resolve(o); pendingPerm = null;
    }

    /* ---------- الواي فاي ---------- */
    @PluginMethod
    public void wifiState(PluginCall call) {
        WifiManager w = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        JSObject o = new JSObject(); o.put("enabled", w == null || w.isWifiEnabled()); call.resolve(o);
    }

    @PluginMethod
    public void openWifi(PluginCall call) {
        String action = Build.VERSION.SDK_INT >= 29 ? Settings.Panel.ACTION_WIFI : Settings.ACTION_WIFI_SETTINGS;
        try { getActivity().startActivity(new Intent(action)); call.resolve(); }
        catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    /* ---------- المضيف ---------- */
    @PluginMethod
    public void startHost(final PluginCall call) {
        myName = call.getString("name", "Host");
        AdvertisingOptions opts = new AdvertisingOptions.Builder().setStrategy(STRATEGY).build();
        client.startAdvertising(myName, SERVICE_ID, lifecycle, opts)
            .addOnSuccessListener(v -> call.resolve())
            .addOnFailureListener(e -> call.reject(String.valueOf(e.getMessage())));
    }

    /* ---------- البحث عن الغرف ---------- */
    @PluginMethod
    public void startDiscovery(final PluginCall call) {
        DiscoveryOptions opts = new DiscoveryOptions.Builder().setStrategy(STRATEGY).build();
        client.startDiscovery(SERVICE_ID, discovery, opts)
            .addOnSuccessListener(v -> call.resolve())
            .addOnFailureListener(e -> call.reject(String.valueOf(e.getMessage())));
    }

    @PluginMethod
    public void stopDiscovery(PluginCall call) {
        client.stopDiscovery(); call.resolve();
    }

    /* ---------- الانضمام ---------- */
    @PluginMethod
    public void connect(final PluginCall call) {
        String id = call.getString("endpointId");
        myName = call.getString("name", "Player");
        if (id == null) { call.reject("endpointId مطلوب"); return; }
        client.requestConnection(myName, id, lifecycle)
            .addOnSuccessListener(v -> call.resolve())
            .addOnFailureListener(e -> call.reject(String.valueOf(e.getMessage())));
    }

    /* ---------- إرسال ---------- */
    @PluginMethod
    public void send(PluginCall call) {
        String data = call.getString("data", "");
        String id = call.getString("endpointId");
        Payload p = Payload.fromBytes(data.getBytes(StandardCharsets.UTF_8));
        if (id != null) {
            if (connected.contains(id)) client.sendPayload(id, p);
        } else if (!connected.isEmpty()) {
            client.sendPayload(new ArrayList<>(connected), p);
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        client.stopAdvertising(); client.stopDiscovery(); client.stopAllEndpoints();
        connected.clear(); names.clear(); call.resolve();
    }

    /* ---------- ردود النظام ---------- */
    private final ConnectionLifecycleCallback lifecycle = new ConnectionLifecycleCallback() {
        @Override public void onConnectionInitiated(String id, ConnectionInfo info) {
            names.put(id, info.getEndpointName());
            client.acceptConnection(id, payloads); // قبول تلقائي (لعبة محلية)
        }
        @Override public void onConnectionResult(String id, ConnectionResolution r) {
            JSObject o = new JSObject();
            o.put("endpointId", id); o.put("name", names.get(id));
            if (r.getStatus().isSuccess()) { if (!connected.contains(id)) connected.add(id); notifyListeners("peerConnected", o); }
            else notifyListeners("peerFailed", o);
        }
        @Override public void onDisconnected(String id) {
            connected.remove(id);
            JSObject o = new JSObject(); o.put("endpointId", id);
            notifyListeners("peerDisconnected", o);
        }
    };

    private final EndpointDiscoveryCallback discovery = new EndpointDiscoveryCallback() {
        @Override public void onEndpointFound(String id, DiscoveredEndpointInfo info) {
            JSObject o = new JSObject(); o.put("endpointId", id); o.put("name", info.getEndpointName());
            notifyListeners("endpointFound", o);
        }
        @Override public void onEndpointLost(String id) {
            JSObject o = new JSObject(); o.put("endpointId", id);
            notifyListeners("endpointLost", o);
        }
    };

    private final PayloadCallback payloads = new PayloadCallback() {
        @Override public void onPayloadReceived(String id, Payload payload) {
            if (payload.getType() != Payload.Type.BYTES || payload.asBytes() == null) return;
            JSObject o = new JSObject();
            o.put("endpointId", id); o.put("data", new String(payload.asBytes(), StandardCharsets.UTF_8));
            notifyListeners("message", o);
        }
        @Override public void onPayloadTransferUpdate(String id, PayloadTransferUpdate u) {}
    };
}
