package app.arkive.diary

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Color
import android.net.Uri
import android.widget.RemoteViews
import app.arkive.diary.data.model.MomentumResponse
import app.arkive.diary.data.model.Post
import app.arkive.diary.data.model.Profile
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.pow

object ArkiveWidgetHelper {

    const val PREFS_NAME = "arkive_widget_prefs"

    private val WIDGET_PROMPTS = listOf(
        "What felt heavier or lighter today?",
        "One small detail from today worth keeping.",
        "What is quietly taking up space in your head?",
        "One small moment worth remembering today.",
        "What would make tomorrow feel like a win?",
        "If nobody else read this, what would you say?",
    )

    private data class WidgetState(
        val signedIn: Boolean,
        val streak: Int,
        val monthCount: Int,
        val postedToday: Boolean,
        val reminderPhrase: String,
        val promptText: String,
        val latestTitle: String,
        val latestSpace: String,
        val privacyLocked: Boolean,
    )

    private data class WidgetTheme(
        val rootBgRes: Int,
        val chipBgRes: Int,
        val textPrimary: Int,
        val textSecondary: Int,
        val textMuted: Int,
        val accent: Int,
        val accentContrast: Int,
    )

    fun prefs(context: Context): SharedPreferences =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun syncFromState(
        context: Context,
        profile: Profile?,
        momentum: MomentumResponse?,
        latestPost: Post?,
        biometricEnabled: Boolean,
    ) {
        if (profile == null || profile.id.isBlank()) {
            clearWidgets(context)
            return
        }

        val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val sp = prefs(context)
        val privacyLocked = profile.hasAppPin || biometricEnabled

        val streak = momentum?.currentStreak ?: sp.getInt("streak", 0)
        val monthCount = momentum?.monthEntries ?: sp.getInt("monthCount", 0)
        var postedToday = momentum?.postedToday ?: sp.getBoolean("postedToday", false)
        var lastPostedDate = if (postedToday) todayStr else ""

        var latestTitle = ""
        var latestSpace = ""
        if (latestPost != null) {
            val postDay = (latestPost.dateTag?.takeIf { it.isNotBlank() } ?: latestPost.createdAt.take(10))
            val isProtected = !latestPost.passphraseHash.isNullOrBlank() || latestPost.isTimeLocked
            if (postDay == todayStr && !latestPost.isDraft && !latestPost.isScheduled && !isProtected) {
                postedToday = true
                lastPostedDate = todayStr
                latestTitle = latestPost.title.trim().take(120)
                latestSpace = latestPost.spaces?.name?.trim()?.take(48) ?: ""
            }
        }

        val reminderPhrase = if (profile.preferences.reminder.enabled) {
            profile.preferences.reminder.phrase.trim()
        } else {
            ""
        }
        val promptIndex = SimpleDateFormat("d", Locale.US).format(Date()).toIntOrNull() ?: 1
        val promptText = WIDGET_PROMPTS[promptIndex % WIDGET_PROMPTS.size]

        sp.edit()
            .putBoolean("signedIn", true)
            .putInt("streak", streak)
            .putInt("monthCount", monthCount)
            .putBoolean("postedToday", postedToday)
            .putString("lastPostedDate", lastPostedDate)
            .putString("reminderPhrase", reminderPhrase)
            .putString("promptText", promptText)
            .putString("latestTitle", if (privacyLocked) "" else latestTitle)
            .putString("latestSpace", if (privacyLocked) "" else latestSpace)
            .putBoolean("privacyLocked", privacyLocked)
            .putString("theme", profile.preferences.theme)
            .putString("accentColor", profile.preferences.accentColor)
            .apply()

        updateAllWidgets(context)
    }

    fun clearWidgets(context: Context) {
        prefs(context).edit()
            .putBoolean("signedIn", false)
            .putInt("streak", 0)
            .putInt("monthCount", 0)
            .putBoolean("postedToday", false)
            .putString("lastPostedDate", "")
            .putString("reminderPhrase", "")
            .putString("latestTitle", "")
            .putString("latestSpace", "")
            .putBoolean("privacyLocked", false)
            .apply()
        updateAllWidgets(context)
    }

    fun updateAllWidgets(context: Context) {
        val mgr = AppWidgetManager.getInstance(context)
        val quickIds = mgr.getAppWidgetIds(ComponentName(context, QuickCaptureWidgetProvider::class.java))
        for (appWidgetId in quickIds) {
            mgr.updateAppWidget(appWidgetId, buildQuickCaptureViews(context))
        }
        val journalIds = mgr.getAppWidgetIds(ComponentName(context, DailyJournalWidgetProvider::class.java))
        for (appWidgetId in journalIds) {
            mgr.updateAppWidget(appWidgetId, buildDailyJournalViews(context))
        }
    }

    fun buildQuickCaptureViews(context: Context): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_quick_capture)
        val palette = resolveTheme(context)
        val state = readState(context)

        views.setInt(R.id.quick_widget_root, "setBackgroundResource", palette.rootBgRes)
        views.setInt(R.id.quick_widget_logo, "setColorFilter", palette.textPrimary)
        views.setTextColor(R.id.quick_widget_brand, palette.textPrimary)
        views.setInt(R.id.quick_widget_streak, "setBackgroundResource", palette.chipBgRes)
        views.setTextColor(R.id.quick_widget_streak, palette.textSecondary)
        views.setTextColor(R.id.quick_widget_subtitle, palette.textMuted)
        views.setInt(R.id.quick_widget_write_bg, "setColorFilter", palette.accent)
        views.setTextColor(R.id.quick_widget_write_label, palette.accentContrast)

        if (!state.signedIn) {
            views.setTextViewText(R.id.quick_widget_streak, "Offline")
            views.setTextViewText(R.id.quick_widget_subtitle, "Sign in to sync entries")
        } else {
            views.setTextViewText(R.id.quick_widget_streak, "${state.streak}d streak")
            val sub = when {
                state.postedToday -> "Written today · Tap for another note"
                state.reminderPhrase.isNotEmpty() -> state.reminderPhrase
                else -> "Tap to capture a quick thought"
            }
            views.setTextViewText(R.id.quick_widget_subtitle, sub)
        }

        views.setOnClickPendingIntent(
            R.id.quick_widget_body,
            buildOpenIntent(context, if (state.signedIn) "/?quick=1" else "/login", 101)
        )
        views.setOnClickPendingIntent(
            R.id.quick_widget_write_btn,
            buildOpenIntent(context, if (state.signedIn) "/create" else "/login", 102)
        )
        return views
    }

    fun buildDailyJournalViews(context: Context): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_daily_journal)
        val palette = resolveTheme(context)
        val state = readState(context)

        views.setInt(R.id.journal_widget_root, "setBackgroundResource", palette.rootBgRes)
        views.setInt(R.id.journal_widget_logo, "setColorFilter", palette.textPrimary)
        views.setTextColor(R.id.journal_widget_brand, palette.textPrimary)
        views.setInt(R.id.journal_widget_stats, "setBackgroundResource", palette.chipBgRes)
        views.setTextColor(R.id.journal_widget_stats, palette.textSecondary)
        views.setTextColor(R.id.journal_widget_kicker, palette.textMuted)
        views.setTextColor(R.id.journal_widget_headline, palette.textPrimary)
        views.setInt(R.id.journal_widget_write_bg, "setColorFilter", palette.accent)
        views.setTextColor(R.id.journal_widget_write_label, palette.accentContrast)

        views.setInt(R.id.journal_widget_action_quick, "setBackgroundResource", palette.chipBgRes)
        views.setTextColor(R.id.journal_widget_action_quick, palette.textSecondary)
        views.setInt(R.id.journal_widget_action_calendar, "setBackgroundResource", palette.chipBgRes)
        views.setTextColor(R.id.journal_widget_action_calendar, palette.textSecondary)
        views.setInt(R.id.journal_widget_action_feed, "setBackgroundResource", palette.chipBgRes)
        views.setTextColor(R.id.journal_widget_action_feed, palette.textSecondary)

        if (!state.signedIn) {
            views.setTextViewText(R.id.journal_widget_stats, "Not signed in")
            views.setTextViewText(R.id.journal_widget_kicker, "arKive Private Journal")
            views.setTextViewText(R.id.journal_widget_headline, "Sign in to sync your diary, calendar, and streaks.")
        } else {
            views.setTextViewText(R.id.journal_widget_stats, "${state.streak}d streak · ${state.monthCount} this mo")
            when {
                state.privacyLocked -> {
                    views.setTextViewText(
                        R.id.journal_widget_kicker,
                        if (state.postedToday) "Written today · Vault lock active" else "Vault lock active"
                    )
                    views.setTextViewText(
                        R.id.journal_widget_headline,
                        when {
                            state.postedToday -> "Entry saved for today. Tap + New to capture another reflection."
                            state.reminderPhrase.isNotEmpty() -> state.reminderPhrase
                            else -> state.promptText
                        }
                    )
                }
                state.postedToday && state.latestTitle.isNotEmpty() -> {
                    val meta = if (state.latestSpace.isNotEmpty()) "Latest today · ${state.latestSpace}" else "Latest entry today"
                    views.setTextViewText(R.id.journal_widget_kicker, meta)
                    views.setTextViewText(R.id.journal_widget_headline, state.latestTitle)
                }
                else -> {
                    views.setTextViewText(
                        R.id.journal_widget_kicker,
                        state.reminderPhrase.ifEmpty { "Today's prompt" }
                    )
                    views.setTextViewText(R.id.journal_widget_headline, state.promptText)
                }
            }
        }

        views.setOnClickPendingIntent(R.id.journal_widget_write_btn, buildOpenIntent(context, if (state.signedIn) "/create" else "/login", 201))
        views.setOnClickPendingIntent(R.id.journal_widget_content_area, buildOpenIntent(context, if (state.signedIn) "/" else "/login", 202))
        views.setOnClickPendingIntent(R.id.journal_widget_action_quick, buildOpenIntent(context, if (state.signedIn) "/?quick=1" else "/login", 203))
        views.setOnClickPendingIntent(R.id.journal_widget_action_calendar, buildOpenIntent(context, if (state.signedIn) "/calendar" else "/login", 204))
        views.setOnClickPendingIntent(R.id.journal_widget_action_feed, buildOpenIntent(context, if (state.signedIn) "/" else "/login", 205))
        return views
    }

    private fun buildOpenIntent(context: Context, route: String, requestCode: Int): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            data = Uri.parse("arkive://open?to=${Uri.encode(route)}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun readState(context: Context): WidgetState {
        val sp = prefs(context)
        val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val lastDate = (sp.getString("lastPostedDate", "") ?: "").trim()
        val postedToday = if (lastDate.isNotEmpty()) lastDate == todayStr else sp.getBoolean("postedToday", false)

        return WidgetState(
            signedIn = sp.getBoolean("signedIn", false),
            streak = sp.getInt("streak", 0),
            monthCount = sp.getInt("monthCount", 0),
            postedToday = postedToday,
            reminderPhrase = (sp.getString("reminderPhrase", "") ?: "").trim(),
            promptText = (sp.getString("promptText", WIDGET_PROMPTS[0]) ?: WIDGET_PROMPTS[0]).trim(),
            latestTitle = (sp.getString("latestTitle", "") ?: "").trim(),
            latestSpace = (sp.getString("latestSpace", "") ?: "").trim(),
            privacyLocked = sp.getBoolean("privacyLocked", false),
        )
    }

    private fun resolveTheme(context: Context): WidgetTheme {
        val sp = prefs(context)
        val theme = (sp.getString("theme", "slate") ?: "slate").trim()
        val accentHex = (sp.getString("accentColor", "#b94d3f") ?: "#b94d3f").trim()

        val accentColor = try {
            Color.parseColor(accentHex.ifEmpty { "#b94d3f" })
        } catch (_: IllegalArgumentException) {
            0xFFB94D3F.toInt()
        }

        val lum = 0.2126 * srgbToLinear(Color.red(accentColor)) +
            0.7152 * srgbToLinear(Color.green(accentColor)) +
            0.0722 * srgbToLinear(Color.blue(accentColor))
        val accentContrast = if (lum > 0.38) 0xFF141414.toInt() else 0xFFFFFFFF.toInt()

        return when (theme) {
            "warm-paper" -> WidgetTheme(
                R.drawable.widget_bg_light,
                R.drawable.widget_chip_light,
                0xFF1C1917.toInt(),
                0xFF44403C.toInt(),
                0xFF6B655F.toInt(),
                accentColor,
                accentContrast,
            )
            "oled" -> WidgetTheme(
                R.drawable.widget_bg_oled,
                R.drawable.widget_chip_dark,
                0xFFF5F5F7.toInt(),
                0xFFC6C8CE.toInt(),
                0xFF8D9199.toInt(),
                accentColor,
                accentContrast,
            )
            "sepia" -> WidgetTheme(
                R.drawable.widget_bg_sepia,
                R.drawable.widget_chip_dark,
                0xFFF3ECE2.toInt(),
                0xFFD4C7B8.toInt(),
                0xFF9F9182.toInt(),
                accentColor,
                accentContrast,
            )
            else -> WidgetTheme(
                R.drawable.widget_bg_slate,
                R.drawable.widget_chip_dark,
                0xFFF3F5F7.toInt(),
                0xFFC2C9D2.toInt(),
                0xFF8B949E.toInt(),
                accentColor,
                accentContrast,
            )
        }
    }

    private fun srgbToLinear(c: Int): Double {
        val s = c / 255.0
        return if (s <= 0.03928) s / 12.92 else ((s + 0.055) / 1.055).pow(2.4)
    }
}
