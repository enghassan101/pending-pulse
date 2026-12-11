package io.spendingpulse;

import android.app.Activity;
import android.app.AlertDialog;
import android.text.InputType;
import android.view.View;
import android.widget.EditText;
import android.widget.Toast;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

final class Insights {
    static void confirm(Activity activity, String summary) {
        EditText key = new EditText(activity);
        key.setHint("OpenAI API key");
        key.setSingleLine(true);
        key.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        key.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        new AlertDialog.Builder(activity).setTitle("Explain this week")
            .setMessage("Send the week dates, category totals, budget and forecast to OpenAI for this explanation. API usage is billed to your own account. The key is used for this request only.")
            .setView(key).setNegativeButton("Cancel", null)
            .setPositiveButton("Send totals", (dialog, which) -> {
                String token = key.getText().toString().trim();
                key.setText("");
                if (token.isEmpty()) {
                    Toast.makeText(activity, "Enter an API key to request an explanation.", Toast.LENGTH_SHORT).show();
                    return;
                }
                Toast.makeText(activity, "Requesting explanation…", Toast.LENGTH_SHORT).show();
                new Thread(() -> {
                    String answer;
                    try { answer = request(summary, token); }
                    catch (Exception ex) { answer = "Could not retrieve an explanation. Check your connection and API access."; }
                    final String message = answer;
                    activity.runOnUiThread(() -> {
                        if (!activity.isFinishing() && !activity.isDestroyed())
                            new AlertDialog.Builder(activity).setTitle("Weekly explanation")
                                .setMessage(message).setPositiveButton("Done", null).show();
                    });
                }, "weekly-explanation").start();
            }).show();
    }

    private static String request(String summary, String token) throws Exception {
        HttpsURLConnection connection = (HttpsURLConnection)new URL("https://api.openai.com/v1/chat/completions").openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(45000);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setDoOutput(true);
            JSONArray messages = new JSONArray()
                .put(new JSONObject().put("role","developer").put("content","Explain these personal spending figures in three concise sentences. Use only the supplied data. Identify a partial projection when hasDailyEstimate is false. Zero budget means unset."))
                .put(new JSONObject().put("role","user").put("content",summary));
            JSONObject payload = new JSONObject().put("model","gpt-5-mini").put("messages",messages)
                .put("store",false).put("reasoning_effort","minimal").put("max_completion_tokens",600);
            try (OutputStream out = connection.getOutputStream()) {
                out.write(payload.toString().getBytes(StandardCharsets.UTF_8));
            }
            int code = connection.getResponseCode();
            if (code == 401 || code == 403) return "API authorization failed. Check your key and model access.";
            if (code == 429) return "The API reported a usage or rate limit.";
            if (code != 200) return "OpenAI returned HTTP " + code + ". Try again later.";
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(connection.getInputStream(), StandardCharsets.UTF_8))) {
                StringBuilder result = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) result.append(line);
                String answer = new JSONObject(result.toString()).getJSONArray("choices").getJSONObject(0)
                    .getJSONObject("message").optString("content").trim();
                return answer.isEmpty() ? "The model returned no explanation." : answer;
            }
        } finally { connection.disconnect(); }
    }
}
