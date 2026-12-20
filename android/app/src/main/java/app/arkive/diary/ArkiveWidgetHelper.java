package app.arkive.diary;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public final class ArkiveWidgetHelper {

    public static final String PREFS_NAME = "arkive_widget_prefs";

    private ArkiveWidgetHelper() {}

    public static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);

        int[] quickIds = mgr.getAppWidgetIds(new ComponentName(context, QuickCaptureWidgetProvider.class));
        for (int appWidgetId : quickIds) {
            mgr.updateAppWidget(appWidgetId, buildQuickCaptureViews(context));
        }

        int[] journalIds = mgr.getAppWidgetIds(new ComponentName(context, DailyJournalWidgetProvider.class));
        for (int appWidgetId : journalIds) {
            mgr.updateAppWidget(appWidgetId, buildDailyJournalViews(context));
        }
    }

    public static RemoteViews buildQuickCaptureViews(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_quick_capture);
        WidgetTheme palette = resolveTheme(context);
        WidgetState state = readState(context);

        views.setInt(R.id.quick_widget_root, "setBackgroundResource", palette.rootBgRes);
        views.setInt(R.id.quick_widget_logo, "setColorFilter", palette.textPrimary);
        views.setTextColor(R.id.quick_widget_brand, palette.textPrimary);
        views.setInt(R.id.quick_widget_streak, "setBackgroundResource", palette.chipBgRes);
        views.setTextColor(R.id.quick_widget_streak, palette.textSecondary);
        views.setTextColor(R.id.quick_widget_subtitle, palette.textMuted);

        views.setInt(R.id.quick_widget_write_bg, "setColorFilter", palette.accent);
        views.setTextColor(R.id.quick_widget_write_label, palette.accentContrast);

        if (!state.signedIn) {
            views.setTextViewText(R.id.quick_widget_streak, "Offline");
            views.setTextViewText(R.id.quick_widget_subtitle, "Sign in to sync entries");
        } else {
            views.setTextViewText(R.id.quick_widget_streak, state.streak + "d streak");
            if (state.postedToday) {
                views.setTextViewText(R.id.quick_widget_subtitle, "Written today · Tap for another note");
            } else if (!state.reminderPhrase.isEmpty()) {
                views.setTextViewText(R.id.quick_widget_subtitle, state.reminderPhrase);
            } else {
                views.setTextViewText(R.id.quick_widget_subtitle, "Tap to capture a quick thought");
            }
        }

        views.setOnClickPendingIntent(
            R.id.quick_widget_body,
            buildOpenIntent(context, state.signedIn ? "/?quick=1" : "/login", 101)
        );
        views.setOnClickPendingIntent(
            R.id.quick_widget_write_btn,
            buildOpenIntent(context, state.signedIn ? "/create" : "/login", 102)
        );
        return views;
    }

    public static RemoteViews buildDailyJournalViews(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_daily_journal);
        WidgetTheme palette = resolveTheme(context);
        WidgetState state = readState(context);

        views.setInt(R.id.journal_widget_root, "setBackgroundResource", palette.rootBgRes);
        views.setInt(R.id.journal_widget_logo, "setColorFilter", palette.textPrimary);
        views.setTextColor(R.id.journal_widget_brand, palette.textPrimary);
        views.setInt(R.id.journal_widget_stats, "setBackgroundResource", palette.chipBgRes);
        views.setTextColor(R.id.journal_widget_stats, palette.textSecondary);
        views.setTextColor(R.id.journal_widget_kicker, palette.textMuted);
        views.setTextColor(R.id.journal_widget_headline, palette.textPrimary);

        views.setInt(R.id.journal_widget_write_bg, "setColorFilter", palette.accent);
        views.setTextColor(R.id.journal_widget_write_label, palette.accentContrast);

        views.setInt(R.id.journal_widget_action_quick, "setBackgroundResource", palette.chipBgRes);
        views.setTextColor(R.id.journal_widget_action_quick, palette.textSecondary);
        views.setInt(R.id.journal_widget_action_calendar, "setBackgroundResource", palette.chipBgRes);
        views.setTextColor(R.id.journal_widget_action_calendar, palette.textSecondary);
        views.setInt(R.id.journal_widget_action_feed, "setBackgroundResource", palette.chipBgRes);
        views.setTextColor(R.id.journal_widget_action_feed, palette.textSecondary);

        if (!state.signedIn) {
            views.setTextViewText(R.id.journal_widget_stats, "Not signed in");
            views.setTextViewText(R.id.journal_widget_kicker, "arKive Private Journal");
            views.setTextViewText(R.id.journal_widget_headline, "Sign in to sync your diary, calendar, and streaks.");
        } else {
            String statsText = state.streak + "d streak · " + state.monthCount + " this mo";
            views.setTextViewText(R.id.journal_widget_stats, statsText);

            if (state.privacyLocked) {
                views.setTextViewText(
                    R.id.journal_widget_kicker,
                    state.postedToday ? "Written today · Vault lock active" : "Vault lock active"
                );
                views.setTextViewText(
                    R.id.journal_widget_headline,
                    state.postedToday
                        ? "Entry saved for today. Tap + New to capture another reflection."
                        : (!state.reminderPhrase.isEmpty() ? state.reminderPhrase : state.promptText)
                );
            } else if (state.postedToday && !state.latestTitle.isEmpty()) {
                String meta = !state.latestSpace.isEmpty()
                    ? "Latest today · " + state.latestSpace
                    : "Latest entry today";
                views.setTextViewText(R.id.journal_widget_kicker, meta);
                views.setTextViewText(R.id.journal_widget_headline, state.latestTitle);
            } else {
                views.setTextViewText(
                    R.id.journal_widget_kicker,
                    !state.reminderPhrase.isEmpty() ? state.reminderPhrase : "Today's prompt"
                );
                views.setTextViewText(R.id.journal_widget_headline, state.promptText);
            }
        }

        views.setOnClickPendingIntent(
            R.id.journal_widget_write_btn,
            buildOpenIntent(context, state.signedIn ? "/create" : "/login", 201)
        );
        views.setOnClickPendingIntent(
            R.id.journal_widget_content_area,
            buildOpenIntent(context, state.signedIn ? "/" : "/login", 202)
        );
        views.setOnClickPendingIntent(
            R.id.journal_widget_action_quick,
            buildOpenIntent(context, state.signedIn ? "/?quick=1" : "/login", 203)
        );
        views.setOnClickPendingIntent(
            R.id.journal_widget_action_calendar,
            buildOpenIntent(context, state.signedIn ? "/calendar" : "/login", 204)
        );
        views.setOnClickPendingIntent(
            R.id.journal_widget_action_feed,
            buildOpenIntent(context, state.signedIn ? "/" : "/login", 205)
        );
        return views;
    }

    private static PendingIntent buildOpenIntent(Context context, String route, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse("arkive://open?to=" + Uri.encode(route)));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static WidgetState readState(Context context) {
        SharedPreferences sp = prefs(context);
        WidgetState st = new WidgetState();
        st.signedIn = sp.getBoolean("signedIn", false);
        st.streak = sp.getInt("streak", 0);
        st.monthCount = sp.getInt("monthCount", 0);
        st.reminderPhrase = safeStr(sp.getString("reminderPhrase", ""));
        st.promptText = safeStr(sp.getString("promptText", "One small moment worth keeping from today."));
        st.latestTitle = safeStr(sp.getString("latestTitle", ""));
        st.latestSpace = safeStr(sp.getString("latestSpace", ""));
        st.privacyLocked = sp.getBoolean("privacyLocked", false);

        String lastDate = safeStr(sp.getString("lastPostedDate", ""));
        String todayStr = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        if (!lastDate.isEmpty()) {
            st.postedToday = lastDate.equals(todayStr);
        } else {
            st.postedToday = sp.getBoolean("postedToday", false);
        }
        return st;
    }

    private static WidgetTheme resolveTheme(Context context) {
        SharedPreferences sp = prefs(context);
        String theme = safeStr(sp.getString("theme", "slate"));
        String accentHex = safeStr(sp.getString("accentColor", "#b94d3f"));

        int accentColor = 0xFFB94D3F;
        if (!accentHex.isEmpty()) {
            try {
                accentColor = Color.parseColor(accentHex);
            } catch (IllegalArgumentException ignored) {
                accentColor = 0xFFB94D3F;
            }
        }

        double rLin = srgbToLinear(Color.red(accentColor));
        double gLin = srgbToLinear(Color.green(accentColor));
        double bLin = srgbToLinear(Color.blue(accentColor));
        double lum = 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
        int accentContrast = lum > 0.38 ? 0xFF141414 : 0xFFFFFFFF;

        WidgetTheme palette = new WidgetTheme();
        palette.accent = accentColor;
        palette.accentContrast = accentContrast;

        if ("warm-paper".equals(theme)) {
            palette.rootBgRes = R.drawable.widget_bg_light;
            palette.chipBgRes = R.drawable.widget_chip_light;
            palette.textPrimary = 0xFF1C1917;
            palette.textSecondary = 0xFF44403C;
            palette.textMuted = 0xFF6B655F;
        } else if ("oled".equals(theme)) {
            palette.rootBgRes = R.drawable.widget_bg_oled;
            palette.chipBgRes = R.drawable.widget_chip_dark;
            palette.textPrimary = 0xFFF5F5F7;
            palette.textSecondary = 0xFFC6C8CE;
            palette.textMuted = 0xFF8D9199;
        } else if ("sepia".equals(theme)) {
            palette.rootBgRes = R.drawable.widget_bg_sepia;
            palette.chipBgRes = R.drawable.widget_chip_dark;
            palette.textPrimary = 0xFFF3ECE2;
            palette.textSecondary = 0xFFD4C7B8;
            palette.textMuted = 0xFF9F9182;
        } else {
            palette.rootBgRes = R.drawable.widget_bg_slate;
            palette.chipBgRes = R.drawable.widget_chip_dark;
            palette.textPrimary = 0xFFF3F5F7;
            palette.textSecondary = 0xFFC2C9D2;
            palette.textMuted = 0xFF8B949E;
        }

        return palette;
    }

    private static double srgbToLinear(int c) {
        double s = c / 255.0;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    }

    private static String safeStr(String s) {
        return s == null ? "" : s.trim();
    }

    private static final class WidgetState {
        boolean signedIn;
        int streak;
        int monthCount;
        boolean postedToday;
        String reminderPhrase;
        String promptText;
        String latestTitle;
        String latestSpace;
        boolean privacyLocked;
    }

    private static final class WidgetTheme {
        int rootBgRes;
        int chipBgRes;
        int textPrimary;
        int textSecondary;
        int textMuted;
        int accent;
        int accentContrast;
    }
}
