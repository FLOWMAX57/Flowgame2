package com.lastsignal.game;

import android.content.Intent;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;

/** يفتح نافذة اختيار حساب قوقل ويرجّع idToken، وتسليمه لـ Firebase يتم من cloud.js */
@CapacitorPlugin(name = "GoogleAuth")
public class GoogleAuthPlugin extends Plugin {

    @PluginMethod
    public void signIn(PluginCall call) {
        String clientId = call.getString("clientId");
        if (clientId == null) { call.reject("NO_CLIENT_ID"); return; }
        GoogleSignInOptions opts = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(clientId)
                .requestEmail()
                .build();
        GoogleSignInClient client = GoogleSignIn.getClient(getActivity(), opts);
        // نمسح الاختيار السابق عشان اللاعب يقدر يغيّر الحساب
        client.signOut().addOnCompleteListener(t -> startActivityForResult(call, client.getSignInIntent(), "onSignIn"));
    }

    @ActivityCallback
    private void onSignIn(PluginCall call, ActivityResult result) {
        if (call == null) return;
        try {
            Intent data = result.getData();
            GoogleSignInAccount account = GoogleSignIn.getSignedInAccountFromIntent(data).getResult(ApiException.class);
            JSObject out = new JSObject();
            out.put("idToken", account.getIdToken());
            call.resolve(out);
        } catch (ApiException e) {
            call.reject("GOOGLE_" + e.getStatusCode());
        }
    }
}
