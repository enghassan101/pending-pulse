package io.spendingpulse;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.os.Bundle;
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

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        db = openOrCreateDatabase("spending.db", MODE_PRIVATE, null);
        db.execSQL("CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY, body TEXT NOT NULL)");
        ui = new WebView(this);
        ui.setBackgroundColor(0xff101011);
        ui.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        ui.getSettings().setJavaScriptEnabled(true);
        ui.getSettings().setAllowFileAccess(false);
        ui.getSettings().setAllowContentAccess(false);
        ui.setWebChromeClient(new WebChromeClient());
        ui.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest r) {
                Uri url = r.getUrl();
                String path = url.getPath();
                if (HOST.equals(url.getHost()) && "https".equals(url.getScheme()) && path != null &&
                    path.matches("/(index.html|style.css|app.js|ledger.js|icons.js)")) {
                    String mime = path.endsWith(".js") ? "application/javascript" : path.endsWith(".css") ? "text/css" : "text/html";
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
