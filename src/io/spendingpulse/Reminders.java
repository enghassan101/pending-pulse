package io.spendingpulse;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Daily local reminders for unpaid bills and for days with nothing logged. Nothing leaves the phone. */
public final class Reminders extends BroadcastReceiver {
    private static final String CHANNEL = "reminders";

    static void schedule(Context context, boolean enabled, String time) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pending = PendingIntent.getBroadcast(context, 1,
            new Intent(context, Reminders.class).setAction("io.spendingpulse.REMIND"),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        alarms.cancel(pending);
        if (!enabled) return;
        int hour = 20, minute = 0;
        try {
            hour = Integer.parseInt(time.substring(0, 2));
            minute = Integer.parseInt(time.substring(3, 5));
        } catch (RuntimeException ignored) { }
        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, hour);
        next.set(Calendar.MINUTE, minute);
        next.set(Calendar.SECOND, 0);
        if (next.getTimeInMillis() <= System.currentTimeMillis()) next.add(Calendar.DAY_OF_MONTH, 1);
        alarms.setInexactRepeating(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), AlarmManager.INTERVAL_DAY, pending);
    }

    static JSONObject ledger(Context context) {
        SQLiteDatabase db = context.openOrCreateDatabase("spending.db", Context.MODE_PRIVATE, null);
        try {
            db.execSQL("CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY, body TEXT NOT NULL)");
            try (Cursor cursor = db.rawQuery("SELECT body FROM ledger WHERE id=1", null)) {
                return cursor.moveToFirst() ? new JSONObject(cursor.getString(0)) : null;
            }
        } catch (Exception e) {
            return null;
        } finally { db.close(); }
    }

    @Override public void onReceive(Context context, Intent intent) {
        JSONObject state = ledger(context);
        JSONObject prefs = state == null ? null : state.optJSONObject("reminders");
        if (prefs == null) return;
        boolean bills = prefs.optBoolean("bills"), daily = prefs.optBoolean("daily");
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())
            || "android.intent.action.MY_PACKAGE_REPLACED".equals(intent.getAction())) {
            schedule(context, bills || daily, prefs.optString("time", "20:00"));
            return;
        }
        try {
            List<String> lines = new ArrayList<>();
            SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            Calendar now = Calendar.getInstance();
            String today = iso.format(now.getTime());
            Calendar t = (Calendar) now.clone();
            t.add(Calendar.DAY_OF_MONTH, 1);
            String tomorrow = iso.format(t.getTime());
            JSONArray entries = state.getJSONArray("entries");
            if (bills) {
                JSONArray list = state.getJSONArray("bills");
                for (int i = 0; i < list.length(); i++) {
                    JSONObject bill = list.getJSONObject(i);
                    for (String day : new String[]{today, tomorrow}) {
                        String due = dueDate(bill.getInt("due"), day);
                        String month = day.substring(0, 7);
                        if (!due.equals(day) || due.compareTo(bill.getString("start")) < 0
                            || contains(bill.getJSONArray("skipped"), month) || paid(entries, bill.getString("id"), month)) continue;
                        lines.add(bill.getString("name") + " " + money(state, bill.getLong("amount"))
                            + (day.equals(today) ? " is due today" : " is due tomorrow"));
                    }
                }
            }
            if (daily) {
                boolean logged = false;
                for (int i = 0; i < entries.length() && !logged; i++)
                    logged = today.equals(entries.getJSONObject(i).getString("date"));
                if (!logged) lines.add("Nothing logged today. Add today's spending to keep your forecast accurate.");
            }
            if (!lines.isEmpty()) notify(context, lines);
        } catch (Exception ignored) { }
    }

    private static String dueDate(int due, String day) {
        Calendar c = Calendar.getInstance();
        c.set(Integer.parseInt(day.substring(0, 4)), Integer.parseInt(day.substring(5, 7)) - 1, 1);
        int length = c.getActualMaximum(Calendar.DAY_OF_MONTH);
        return day.substring(0, 8) + String.format(Locale.US, "%02d", Math.min(due, length));
    }

    private static boolean contains(JSONArray values, String value) throws Exception {
        for (int i = 0; i < values.length(); i++) if (value.equals(values.getString(i))) return true;
        return false;
    }

    private static boolean paid(JSONArray entries, String bill, String month) throws Exception {
        for (int i = 0; i < entries.length(); i++) {
            JSONObject e = entries.getJSONObject(i);
            if (bill.equals(e.optString("bill")) && month.equals(e.optString("period"))) return true;
        }
        return false;
    }

    private static String money(JSONObject state, long minor) {
        String currency = state.optString("currency", "PKR");
        String symbol = "USD".equals(currency) ? "$" : "EUR".equals(currency) ? "€" : "GBP".equals(currency) ? "£" : "Rs ";
        return symbol + String.format(Locale.US, "%,.2f", minor / 100.0);
    }

    private static void notify(Context context, List<String> lines) {
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(context, 0,
            new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_IMMUTABLE);
        int icon = context.getResources().getIdentifier("notify", "drawable", context.getPackageName());
        Notification.InboxStyle style = new Notification.InboxStyle();
        for (String line : lines) style.addLine(line);
        String title = lines.size() == 1 ? "Spending Pulse" : "Spending Pulse · " + lines.size() + " reminders";
        manager.notify(1, new Notification.Builder(context, CHANNEL)
            .setSmallIcon(icon).setColor(0xffff5438).setContentTitle(title).setContentText(lines.get(0))
            .setStyle(style).setContentIntent(open).setAutoCancel(true).build());
    }
}
