package app.arkive.diary

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Color
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import androidx.core.text.HtmlCompat
import app.arkive.diary.data.model.MomentumResponse
import app.arkive.diary.data.model.Post
import app.arkive.diary.data.model.Profile
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.pow

object ArkiveWidgetHelper {
    private const val PREFS_NAME = "arkive_widget_prefs"
    const val ACTION_SHUFFLE_RANDOM = "app.arkive.diary.ACTION_SHUFFLE_RANDOM"

    fun prefs(context: Context): SharedPreferences =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private const val KEY_SIGNED_IN = "signed_in"
    private const val KEY_STREAK = "streak"
    private const val KEY_POSTED_TODAY = "posted_today"
    private const val KEY_WEEK_DOTS = "week_dots"
    private const val KEY_PHRASE = "phrase"
    private const val KEY_LATEST_TITLE = "latest_title"
    private const val KEY_LATEST_DATE = "latest_date"
    private const val KEY_THEME = "theme"
    private const val KEY_ACCENT = "accent"
    private const val KEY_PRIVACY_LOCKED = "privacy_locked"
    private const val KEY_RANDOM_ENTRIES = "random_entries_json"
    private const val KEY_RANDOM_INDEX = "random_index"
    private const val KEY_OTD_ID = "otd_id"
    private const val KEY_OTD_TITLE = "otd_title"
    private const val KEY_OTD_SNIPPET = "otd_snippet"
    private const val KEY_OTD_YEAR = "otd_year"

    private data class RandomEntryItem(
        val id: String,
        val title: String,
        val snippet: String,
        val date: String,
    )

    private data class WidgetState(
        val signedIn: Boolean,
        val streak: Int,
        val postedToday: Boolean,
        val weekDots: List<Boolean>,
        val phrase: String,
        val prompt: String,
        val latestTitle: String,
        val latestDate: String,
        val theme: String,
        val accent: String,
        val privacyLocked: Boolean,
        val randomEntries: List<RandomEntryItem>,
        val randomIndex: Int,
        val otdId: String,
        val otdTitle: String,
        val otdSnippet: String,
        val otdYear: String,
    )

    private data class ThemeColors(
        val bgDrawable: Int,
        val isLight: Boolean,
        val textPrimary: Int,
        val textSecondary: Int,
        val textMuted: Int,
        val dotEmpty: Int,
        val accent: Int,
        val accentContrast: Int,
    )

    private val PROMPTS = listOf(
        "What mattered most today?",
        "One small moment worth keeping.",
        "How did today actually feel?",
        "A quiet detail you want to remember.",
        "Something you noticed that others missed.",
        "What made today feel slower or lighter?",
        "A thought you do not want to lose.",
    )

    fun syncFromState(
        context: Context,
        profile: Profile?,
        momentum: MomentumResponse?,
        latestPost: Post?,
        biometricEnabled: Boolean,
        allPosts: List<Post> = emptyList(),
        onThisDay: List<Post> = emptyList(),
    ) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val privacyLocked = profile == null || profile.hasAppPin || biometricEnabled

        val today = LocalDate.now()
        val momentumMap = momentum?.last7?.associateBy { it.date }.orEmpty()
        val weekDotsCsv = (6 downTo 0).joinToString(",") { offset ->
            val iso = today.minusDays(offset.toLong()).format(DateTimeFormatter.ISO_LOCAL_DATE)
            val active = (momentumMap[iso]?.count ?: 0) > 0 || (offset == 0 && momentum?.postedToday == true)
            if (active) "1" else "0"
        }

        val editor = prefs.edit()
            .putBoolean(KEY_SIGNED_IN, profile != null)
            .putInt(KEY_STREAK, momentum?.currentStreak ?: 0)
            .putBoolean(KEY_POSTED_TODAY, momentum?.postedToday ?: false)
            .putString(
                "lastPostedDate",
                if (momentum?.postedToday == true) today.format(DateTimeFormatter.ISO_LOCAL_DATE) else "",
            )
            .putString(KEY_WEEK_DOTS, weekDotsCsv)
            .putString(
                KEY_PHRASE,
                profile?.preferences?.reminder?.phrase?.trim().orEmpty().ifBlank { "Daily reflection" },
            )
            .putString(KEY_THEME, profile?.preferences?.theme ?: "slate")
            .putString(KEY_ACCENT, profile?.preferences?.accentColor ?: "#b94d3f")
            .putBoolean(KEY_PRIVACY_LOCKED, privacyLocked)

        if (privacyLocked) {
            // Never cache readable private entries in launcher preferences when vault lock is active.
            editor
                .remove(KEY_LATEST_TITLE)
                .remove(KEY_LATEST_DATE)
                .remove(KEY_RANDOM_ENTRIES)
                .remove(KEY_RANDOM_INDEX)
                .remove(KEY_OTD_ID)
                .remove(KEY_OTD_TITLE)
                .remove(KEY_OTD_SNIPPET)
                .remove(KEY_OTD_YEAR)
        } else {
            val safePool = (listOfNotNull(latestPost) + allPosts)
                .distinctBy { it.id }
                .filter(::isSafeWidgetEntry)
                .take(25)

            val newest = safePool.firstOrNull()
            editor.putString(KEY_LATEST_TITLE, newest?.title?.trim().orEmpty())
            editor.putString(
                KEY_LATEST_DATE,
                newest?.let { formatShortDate(it.dateTag ?: it.createdAt) }.orEmpty(),
            )

            val jsonArr = JSONArray()
            for (post in safePool) {
                val obj = JSONObject()
                    .put("id", post.id)
                    .put("title", post.title.trim().ifBlank { "Untitled" })
                    .put("snippet", stripHtmlSafe(post.body, 150))
                    .put("date", formatShortDate(post.dateTag ?: post.createdAt))
                jsonArr.put(obj)
            }
            editor.putString(KEY_RANDOM_ENTRIES, jsonArr.toString())
            val prevIdx = prefs.getInt(KEY_RANDOM_INDEX, 0)
            if (safePool.isEmpty() || prevIdx >= safePool.size) {
                editor.putInt(KEY_RANDOM_INDEX, 0)
            }

            val otd = onThisDay.firstOrNull(::isSafeWidgetEntry)
            if (otd != null) {
                editor
                    .putString(KEY_OTD_ID, otd.id)
                    .putString(KEY_OTD_TITLE, otd.title.trim().ifBlank { "Untitled" })
                    .putString(KEY_OTD_SNIPPET, stripHtmlSafe(otd.body, 150))
                    .putString(KEY_OTD_YEAR, (otd.dateTag ?: otd.createdAt).take(4))
            } else {
                editor
                    .remove(KEY_OTD_ID)
                    .remove(KEY_OTD_TITLE)
                    .remove(KEY_OTD_SNIPPET)
                    .remove(KEY_OTD_YEAR)
            }
        }

        editor.apply()
        updateAllWidgets(context)
    }

    fun clearWidgets(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().clear().apply()
        updateAllWidgets(context)
    }

    fun cycleRandomEntry(context: Context) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_RANDOM_ENTRIES, "").orEmpty()
        val entries = parseRandomEntries(raw)
        if (entries.size > 1) {
            val current = prefs.getInt(KEY_RANDOM_INDEX, 0)
            val next = (current + 1) % entries.size
            prefs.edit().putInt(KEY_RANDOM_INDEX, next).apply()
        }
        val mgr = AppWidgetManager.getInstance(context)
        val ids = mgr.getAppWidgetIds(ComponentName(context, RandomEntryWidgetProvider::class.java))
        for (id in ids) {
            mgr.updateAppWidget(id, buildRandomEntryViews(context))
        }
    }

    fun updateAllWidgets(context: Context) {
        val mgr = AppWidgetManager.getInstance(context)

        val quickIds = mgr.getAppWidgetIds(ComponentName(context, QuickCaptureWidgetProvider::class.java))
        for (id in quickIds) mgr.updateAppWidget(id, buildQuickCaptureViews(context))

        val randomIds = mgr.getAppWidgetIds(ComponentName(context, RandomEntryWidgetProvider::class.java))
        for (id in randomIds) mgr.updateAppWidget(id, buildRandomEntryViews(context))

        val streakIds = mgr.getAppWidgetIds(ComponentName(context, StreakWidgetProvider::class.java))
        for (id in streakIds) mgr.updateAppWidget(id, buildStreakViews(context))

        val otdIds = mgr.getAppWidgetIds(ComponentName(context, OnThisDayWidgetProvider::class.java))
        for (id in otdIds) mgr.updateAppWidget(id, buildOnThisDayViews(context))

        val journalIds = mgr.getAppWidgetIds(ComponentName(context, DailyJournalWidgetProvider::class.java))
        for (id in journalIds) mgr.updateAppWidget(id, buildDailyJournalViews(context))
    }

    fun buildQuickCaptureViews(context: Context): RemoteViews {
        val st = readState(context)
        val t = resolveTheme(st.theme, st.accent)
        val rv = RemoteViews(context.packageName, R.layout.widget_quick_capture)

        rv.setInt(R.id.widget_quick_root, "setBackgroundResource", t.bgDrawable)
        rv.setInt(R.id.widget_quick_icon, "setColorFilter", t.accent)
        rv.setTextViewText(
            R.id.widget_quick_placeholder,
            when {
                !st.signedIn -> "Open arKive to start writing..."
                st.privacyLocked -> "Quick note (vault locked)"
                else -> "Quick note..."
            },
        )
        rv.setTextColor(R.id.widget_quick_placeholder, t.textSecondary)
        rv.setInt(R.id.widget_quick_plus_bg, "setColorFilter", t.accent)
        rv.setInt(R.id.widget_quick_plus_fg, "setColorFilter", t.accentContrast)

        val target = if (st.signedIn) "/?quick=1" else "/"
        rv.setOnClickPendingIntent(R.id.widget_quick_root, buildOpenIntent(context, target, 2001))
        return rv
    }

    fun buildRandomEntryViews(context: Context): RemoteViews {
        val st = readState(context)
        val t = resolveTheme(st.theme, st.accent)
        val rv = RemoteViews(context.packageName, R.layout.widget_random_entry)

        rv.setInt(R.id.widget_random_root, "setBackgroundResource", t.bgDrawable)
        rv.setInt(R.id.widget_random_dot, "setColorFilter", t.accent)
        rv.setTextColor(R.id.widget_random_date, t.textMuted)
        rv.setTextColor(R.id.widget_random_title, t.textPrimary)
        rv.setTextColor(R.id.widget_random_snippet, t.textSecondary)
        rv.setInt(R.id.widget_random_refresh, "setColorFilter", t.textMuted)

        val canCycle = st.signedIn && !st.privacyLocked && st.randomEntries.size > 1
        rv.setViewVisibility(R.id.widget_random_refresh, if (canCycle) View.VISIBLE else View.GONE)
        if (canCycle) {
            val shuffleIntent = Intent(context, RandomEntryWidgetProvider::class.java).apply {
                action = ACTION_SHUFFLE_RANDOM
            }
            val pi = PendingIntent.getBroadcast(
                context,
                2101,
                shuffleIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            rv.setOnClickPendingIntent(R.id.widget_random_refresh, pi)
        }

        val entry = if (!st.privacyLocked && st.randomEntries.isNotEmpty()) {
            st.randomEntries[st.randomIndex.coerceIn(0, st.randomEntries.lastIndex)]
        } else {
            null
        }

        when {
            !st.signedIn -> {
                rv.setTextViewText(R.id.widget_random_date, "arKive")
                rv.setTextViewText(R.id.widget_random_title, "Your archive awaits")
                rv.setTextViewText(R.id.widget_random_snippet, "Sign in to surface a quiet memory on your home screen.")
                rv.setOnClickPendingIntent(R.id.widget_random_root, buildOpenIntent(context, "/", 2102))
            }
            st.privacyLocked -> {
                rv.setTextViewText(R.id.widget_random_date, "Protected")
                rv.setTextViewText(R.id.widget_random_title, "Vault locked")
                rv.setTextViewText(R.id.widget_random_snippet, "Tap to unlock your diary and revisit past entries.")
                rv.setOnClickPendingIntent(R.id.widget_random_root, buildOpenIntent(context, "/", 2102))
            }
            entry != null -> {
                rv.setTextViewText(R.id.widget_random_date, entry.date.ifBlank { "Memory" })
                rv.setTextViewText(R.id.widget_random_title, entry.title)
                rv.setTextViewText(
                    R.id.widget_random_snippet,
                    entry.snippet.ifBlank { "Tap to open this entry." },
                )
                rv.setOnClickPendingIntent(
                    R.id.widget_random_root,
                    buildOpenIntent(context, "/post/${entry.id}", 2103),
                )
            }
            else -> {
                rv.setTextViewText(R.id.widget_random_date, "Random memory")
                rv.setTextViewText(R.id.widget_random_title, "No entries yet")
                rv.setTextViewText(R.id.widget_random_snippet, "Tap to write your first memory.")
                rv.setOnClickPendingIntent(R.id.widget_random_root, buildOpenIntent(context, "/create", 2104))
            }
        }
        return rv
    }

    fun buildStreakViews(context: Context): RemoteViews {
        val st = readState(context)
        val t = resolveTheme(st.theme, st.accent)
        val rv = RemoteViews(context.packageName, R.layout.widget_streak)

        rv.setInt(R.id.widget_streak_root, "setBackgroundResource", t.bgDrawable)
        rv.setTextColor(R.id.widget_streak_label, t.textMuted)
        rv.setInt(R.id.widget_streak_icon, "setColorFilter", t.accent)

        rv.setTextViewText(R.id.widget_streak_count, if (st.signedIn) st.streak.toString() else "0")
        rv.setTextColor(R.id.widget_streak_count, t.textPrimary)
        rv.setTextViewText(R.id.widget_streak_unit, if (st.streak == 1) "day" else "days")
        rv.setTextColor(R.id.widget_streak_unit, t.textMuted)

        rv.setTextViewText(
            R.id.widget_streak_status,
            when {
                !st.signedIn -> "Open arKive"
                st.postedToday -> "Written today"
                else -> "Ready to write"
            },
        )
        rv.setTextColor(
            R.id.widget_streak_status,
            if (st.signedIn && st.postedToday) t.accent else t.textSecondary,
        )

        val dotIds = intArrayOf(
            R.id.widget_dot_0,
            R.id.widget_dot_1,
            R.id.widget_dot_2,
            R.id.widget_dot_3,
            R.id.widget_dot_4,
            R.id.widget_dot_5,
            R.id.widget_dot_6,
        )
        for (i in dotIds.indices) {
            val active = st.signedIn && st.weekDots.getOrElse(i) { false }
            rv.setInt(dotIds[i], "setColorFilter", if (active) t.accent else t.dotEmpty)
        }

        val target = if (st.signedIn) "/calendar" else "/"
        rv.setOnClickPendingIntent(R.id.widget_streak_root, buildOpenIntent(context, target, 2201))
        return rv
    }

    fun buildOnThisDayViews(context: Context): RemoteViews {
        val st = readState(context)
        val t = resolveTheme(st.theme, st.accent)
        val rv = RemoteViews(context.packageName, R.layout.widget_on_this_day)

        rv.setInt(R.id.widget_otd_root, "setBackgroundResource", t.bgDrawable)
        rv.setInt(R.id.widget_otd_dot, "setColorFilter", t.accent)
        rv.setTextColor(R.id.widget_otd_kicker, t.textSecondary)
        rv.setTextColor(R.id.widget_otd_year, t.textMuted)
        rv.setTextColor(R.id.widget_otd_title, t.textPrimary)
        rv.setTextColor(R.id.widget_otd_snippet, t.textSecondary)

        val todayLabel = LocalDate.now().format(DateTimeFormatter.ofPattern("MMM d", Locale.getDefault()))
        rv.setTextViewText(R.id.widget_otd_kicker, "On this day · $todayLabel")

        when {
            !st.signedIn -> {
                rv.setTextViewText(R.id.widget_otd_year, "arKive")
                rv.setTextViewText(R.id.widget_otd_title, "Look back on today")
                rv.setTextViewText(R.id.widget_otd_snippet, "Sign in to see what you wrote on this date in past years.")
                rv.setOnClickPendingIntent(R.id.widget_otd_root, buildOpenIntent(context, "/", 2301))
            }
            st.privacyLocked -> {
                rv.setTextViewText(R.id.widget_otd_year, "Protected")
                rv.setTextViewText(R.id.widget_otd_title, "Vault locked")
                rv.setTextViewText(R.id.widget_otd_snippet, "Tap to unlock and read entries from this date.")
                rv.setOnClickPendingIntent(R.id.widget_otd_root, buildOpenIntent(context, "/", 2301))
            }
            st.otdId.isNotBlank() -> {
                rv.setTextViewText(R.id.widget_otd_year, st.otdYear.ifBlank { "Past" })
                rv.setTextViewText(R.id.widget_otd_title, st.otdTitle.ifBlank { "Untitled" })
                rv.setTextViewText(
                    R.id.widget_otd_snippet,
                    st.otdSnippet.ifBlank { "Tap to read this memory." },
                )
                rv.setOnClickPendingIntent(
                    R.id.widget_otd_root,
                    buildOpenIntent(context, "/post/${st.otdId}", 2302),
                )
            }
            else -> {
                rv.setTextViewText(R.id.widget_otd_year, "Today")
                rv.setTextViewText(R.id.widget_otd_title, "No past entry for today")
                rv.setTextViewText(R.id.widget_otd_snippet, "Tap to leave a moment for your future self.")
                rv.setOnClickPendingIntent(R.id.widget_otd_root, buildOpenIntent(context, "/create", 2303))
            }
        }
        return rv
    }

    fun buildDailyJournalViews(context: Context): RemoteViews {
        val st = readState(context)
        val t = resolveTheme(st.theme, st.accent)
        val rv = RemoteViews(context.packageName, R.layout.widget_daily_journal)

        rv.setInt(R.id.widget_root, "setBackgroundResource", t.bgDrawable)
        rv.setInt(R.id.widget_icon_book, "setColorFilter", t.accent)
        rv.setTextViewText(R.id.widget_kicker, st.phrase)
        rv.setTextColor(R.id.widget_kicker, t.textMuted)

        rv.setTextViewText(
            R.id.widget_streak_badge,
            if (st.signedIn && st.streak > 0) "${st.streak}d" else "today",
        )
        rv.setTextColor(R.id.widget_streak_badge, t.accent)

        rv.setTextViewText(
            R.id.widget_headline,
            when {
                !st.signedIn -> "Your life, in your own words."
                st.postedToday -> "Today's entry is saved."
                else -> st.prompt
            },
        )
        rv.setTextColor(R.id.widget_headline, t.textPrimary)

        rv.setTextViewText(
            R.id.widget_subtitle,
            when {
                !st.signedIn -> "Open arKive to unlock your personal diary."
                st.privacyLocked -> "Vault lock active."
                st.latestDate.isNotBlank() -> "Last written ${st.latestDate}"
                else -> "Take two quiet minutes to write."
            },
        )
        rv.setTextColor(R.id.widget_subtitle, t.textSecondary)

        rv.setInt(R.id.widget_btn_write_bg, "setColorFilter", t.accent)
        rv.setTextColor(R.id.widget_btn_write_label, t.accentContrast)
        rv.setTextColor(R.id.widget_btn_calendar, t.textSecondary)

        rv.setOnClickPendingIntent(
            R.id.widget_root,
            buildOpenIntent(context, if (st.signedIn) "/create" else "/", 2401),
        )
        rv.setOnClickPendingIntent(
            R.id.widget_btn_write,
            buildOpenIntent(context, if (st.signedIn) "/create" else "/", 2402),
        )
        rv.setOnClickPendingIntent(
            R.id.widget_btn_calendar,
            buildOpenIntent(context, if (st.signedIn) "/calendar" else "/", 2403),
        )
        return rv
    }

    internal fun isSafeWidgetEntry(post: Post): Boolean =
        post.passphraseHash.isNullOrBlank() &&
            !post.isTimeLocked &&
            !post.isDraft &&
            !post.isScheduled &&
            post.deletedAt.isNullOrBlank() &&
            post.encryptedBody.isNullOrBlank()

    private fun stripHtmlSafe(html: String, maxChars: Int): String {
        if (html.isBlank()) return ""
        val spaced = html
            .replace(Regex("(?i)<br\\s*/?>"), " ")
            .replace(Regex("(?i)</(p|div|li|h[1-6]|blockquote)>"), " ")
        val decoded = HtmlCompat.fromHtml(spaced, HtmlCompat.FROM_HTML_MODE_LEGACY).toString()
        val collapsed = decoded.replace(Regex("\\s+"), " ").trim()
        if (collapsed.length <= maxChars) return collapsed
        return collapsed.take(maxChars - 1).trimEnd() + "…"
    }

    internal fun formatShortDate(raw: String): String {
        val datePart = raw.take(10)
        return runCatching {
            val d = LocalDate.parse(datePart)
            d.format(DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.getDefault()))
        }.getOrElse { datePart }
    }

    private fun parseRandomEntries(raw: String): List<RandomEntryItem> {
        if (raw.isBlank()) return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            buildList(arr.length()) {
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val id = o.optString("id").trim()
                    if (id.isNotEmpty()) {
                        add(
                            RandomEntryItem(
                                id = id,
                                title = o.optString("title").ifBlank { "Untitled" },
                                snippet = o.optString("snippet"),
                                date = o.optString("date"),
                            ),
                        )
                    }
                }
            }
        }.getOrDefault(emptyList())
    }

    private fun buildOpenIntent(context: Context, path: String, requestCode: Int): PendingIntent {
        val encoded = Uri.encode(path)
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("arkive://open?to=$encoded")).apply {
            setClass(context, MainActivity::class.java)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    private fun readState(context: Context): WidgetState {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val dotsRaw = prefs.getString(KEY_WEEK_DOTS, "").orEmpty()
        val weekDots = if (dotsRaw.isBlank()) {
            List(7) { false }
        } else {
            dotsRaw.split(",").map { it == "1" }.let { list ->
                if (list.size == 7) list else List(7) { i -> list.getOrElse(i) { false } }
            }
        }
        val dayIndex = (LocalDate.now().dayOfYear - 1).coerceAtLeast(0) % PROMPTS.size
        return WidgetState(
            signedIn = prefs.getBoolean(KEY_SIGNED_IN, false),
            streak = prefs.getInt(KEY_STREAK, 0),
            postedToday = prefs.getBoolean(KEY_POSTED_TODAY, false),
            weekDots = weekDots,
            phrase = prefs.getString(KEY_PHRASE, "Daily reflection").orEmpty().ifBlank { "Daily reflection" },
            prompt = PROMPTS[dayIndex],
            latestTitle = prefs.getString(KEY_LATEST_TITLE, "").orEmpty(),
            latestDate = prefs.getString(KEY_LATEST_DATE, "").orEmpty(),
            theme = prefs.getString(KEY_THEME, "slate").orEmpty().ifBlank { "slate" },
            accent = prefs.getString(KEY_ACCENT, "#b94d3f").orEmpty().ifBlank { "#b94d3f" },
            privacyLocked = prefs.getBoolean(KEY_PRIVACY_LOCKED, true),
            randomEntries = parseRandomEntries(prefs.getString(KEY_RANDOM_ENTRIES, "").orEmpty()),
            randomIndex = prefs.getInt(KEY_RANDOM_INDEX, 0),
            otdId = prefs.getString(KEY_OTD_ID, "").orEmpty(),
            otdTitle = prefs.getString(KEY_OTD_TITLE, "").orEmpty(),
            otdSnippet = prefs.getString(KEY_OTD_SNIPPET, "").orEmpty(),
            otdYear = prefs.getString(KEY_OTD_YEAR, "").orEmpty(),
        )
    }

    private fun resolveTheme(themeId: String, accentHex: String): ThemeColors {
        val accentColor = runCatching { Color.parseColor(accentHex) }.getOrElse { Color.parseColor("#B94D3F") }
        val r = srgbToLinear(Color.red(accentColor) / 255.0)
        val g = srgbToLinear(Color.green(accentColor) / 255.0)
        val b = srgbToLinear(Color.blue(accentColor) / 255.0)
        val lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
        val contrast = if (lum > 0.36) Color.parseColor("#111111") else Color.parseColor("#FFFFFF")

        return when (themeId) {
            "light", "warm-paper" -> ThemeColors(
                bgDrawable = R.drawable.widget_bg_light,
                isLight = true,
                textPrimary = Color.parseColor("#1A1916"),
                textSecondary = Color.parseColor("#635F58"),
                textMuted = Color.parseColor("#8F897E"),
                dotEmpty = Color.parseColor("#D6CFC2"),
                accent = accentColor,
                accentContrast = contrast,
            )
            "oled" -> ThemeColors(
                bgDrawable = R.drawable.widget_bg_oled,
                isLight = false,
                textPrimary = Color.parseColor("#FAFAFA"),
                textSecondary = Color.parseColor("#A1A1AA"),
                textMuted = Color.parseColor("#686872"),
                dotEmpty = Color.parseColor("#2A2B33"),
                accent = accentColor,
                accentContrast = contrast,
            )
            "sepia" -> ThemeColors(
                bgDrawable = R.drawable.widget_bg_sepia,
                isLight = false,
                textPrimary = Color.parseColor("#EFE5D8"),
                textSecondary = Color.parseColor("#B3A494"),
                textMuted = Color.parseColor("#867768"),
                dotEmpty = Color.parseColor("#3E332B"),
                accent = accentColor,
                accentContrast = contrast,
            )
            else -> ThemeColors(
                bgDrawable = R.drawable.widget_bg_slate,
                isLight = false,
                textPrimary = Color.parseColor("#F1F3F5"),
                textSecondary = Color.parseColor("#A1A7B3"),
                textMuted = Color.parseColor("#6E7682"),
                dotEmpty = Color.parseColor("#2E353E"),
                accent = accentColor,
                accentContrast = contrast,
            )
        }
    }

    private fun srgbToLinear(c: Double): Double =
        if (c <= 0.04045) c / 12.92 else ((c + 0.055) / 1.055).pow(2.4)
}
