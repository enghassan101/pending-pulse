package io.spendingpulse;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsetsController;
import android.net.Uri;
import android.webkit.*;
import android.view.WindowInsets;
import android.widget.Toast;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    static { System.loadLibrary("pulse"); }
    private static native double updateRate(double previous, double observed);
    private static final String HOST = "appassets.androidplatform.net";
    private WebView ui;
    private SQLiteDatabase db;
    private String exportText;
    private int safeTop = 24, safeBottom = 0, keyboard = 0;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        db = openOrCreateDatabase("spending.db", MODE_PRIVATE, null);
        db.execSQL("CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY, body TEXT NOT NULL)");
        ui = new WebView(this);
        ui.setBackgroundColor(0xff101011);
        getWindow().getDecorView().setBackgroundColor(0xff0f0f10);
        // Draw edge to edge on every Android version. A WebView ignores its own padding, so the
        // page receives the status and navigation bar sizes as CSS variables and pads itself.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) c.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        ui.setOnApplyWindowInsetsListener((view, insets) -> {
            float d = getResources().getDisplayMetrics().density;
            int top, bottom;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                top = bars.top; bottom = bars.bottom;
                keyboard = Math.round(Math.max(0, insets.getInsets(WindowInsets.Type.ime()).bottom - bottom) / d);
            } else {
                top = insets.getSystemWindowInsetTop(); bottom = insets.getSystemWindowInsetBottom();
            }
            safeTop = Math.round(top / d);
            safeBottom = Math.round(bottom / d);
            pushInsets();
            return insets;
        });
        ui.getSettings().setJavaScriptEnabled(true);
        ui.getSettings().setAllowFileAccess(false);
        ui.getSettings().setAllowContentAccess(false);
        ui.setWebChromeClient(new WebChromeClient());
        ui.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest r) { return true; }
            @Override public void onPageFinished(WebView view, String url) { pushInsets(); }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest r) {
                Uri url = r.getUrl();
                String path = url.getPath();
                if (HOST.equals(url.getHost()) && "https".equals(url.getScheme()) && path != null &&
                    path.matches("/(index.html|style.css|app.js|ledger.js|icons.js|fonts/[a-z0-9-]+\\.woff2)")) {
                    String mime = path.endsWith(".js") ? "application/javascript" : path.endsWith(".css") ? "text/css"
                        : path.endsWith(".woff2") ? "font/woff2" : "text/html";
                    try { return new WebResourceResponse(mime, "UTF-8", getAssets().open(path.substring(1))); }
                    catch (IOException ignored) { }
                }
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
        });
        ui.addJavascriptInterface(new Bridge(), "Device");
        setContentView(ui);
        ui.loadUrl("https://" + HOST + "/index.html");
    }
    private void pushInsets() {
        if (ui == null) return;
        ui.evaluateJavascript("document.documentElement.style.setProperty('--safe-t','" + safeTop + "px');"
            + "document.documentElement.style.setProperty('--safe-b','" + safeBottom + "px');"
            + "document.documentElement.style.setProperty('--kb','" + keyboard + "px');", null);
    }
    public final class Bridge {
        @JavascriptInterface public void explain(String summary) {
            runOnUiThread(() -> Insights.confirm(MainActivity.this, summary));
        }
        @JavascriptInterface public String load() {
            try (Cursor cursor = db.rawQuery("SELECT body FROM ledger WHERE id=1",null)) {
                return cursor.moveToFirst() ? cursor.getString(0) : "";
            }
        }
        @JavascriptInterface public boolean save(String body) {
            ContentValues row = new ContentValues();
            row.put("id",1); row.put("body",body);
            return db.replace("ledger",null,row) != -1;
        }
        @JavascriptInterface public void reminders(boolean enabled, String time) {
            Reminders.schedule(MainActivity.this, enabled, time);
            if (enabled && Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 12));
        }
        @JavascriptInterface public double rate(double oldRate,double observed) { return updateRate(oldRate,observed); }
        @JavascriptInterface public void share(String text) {
            runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                .setType("text/plain").putExtra(Intent.EXTRA_TEXT,text),"Share weekly summary")));
        }
        @JavascriptInterface public void exportFile(String body,boolean csv) {
            runOnUiThread(() -> {
                exportText = body;
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(csv?"text/csv":"application/json").putExtra(Intent.EXTRA_TITLE,
                    csv?"spending-pulse.csv":"spending-pulse-backup.json"),10);
            });
        }
        @JavascriptInterface public void restoreFile() {
            runOnUiThread(() -> startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),11));
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        try {
            if (request == 10 && exportText != null) {
                try (OutputStream os = getContentResolver().openOutputStream(data.getData(),"wt")) {
                    os.write(exportText.getBytes(StandardCharsets.UTF_8));
                }
                exportText = null;
            } else if (request == 11) {
                try (InputStream in = getContentResolver().openInputStream(data.getData());
                     ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                    byte[] block = new byte[8192]; int n;
                    while ((n=in.read(block))!=-1) {
                        if(bytes.size()+n>16*1024*1024) throw new IOException("Backup exceeds 16 MB");
                        bytes.write(block,0,n);
                    }
                    ui.evaluateJavascript("restoreBackup("+JSONObject.quote(bytes.toString("UTF-8"))+")",null);
                }
            }
        } catch (Exception e) { Toast.makeText(this,"File operation failed",Toast.LENGTH_LONG).show(); }
    }
    @Override public void onBackPressed() {
        ui.evaluateJavascript("appBack()", value -> { if (!"true".equals(value)) finish(); });
    }
}
