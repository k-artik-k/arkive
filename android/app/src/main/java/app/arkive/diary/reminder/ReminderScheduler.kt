package app.arkive.diary.reminder

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import app.arkive.diary.data.model.ReminderPref
import java.util.Calendar

object ReminderScheduler {

    private const val REQUEST_CODE = 4099
    private const val PREFS = "arkive_reminder_prefs"

    fun sync(context: Context, reminder: ReminderPref, postedToday: Boolean) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean("enabled", reminder.enabled)
            .putString("time", reminder.time)
            .putString("phrase", reminder.phrase)
            .putBoolean("skipIfPostedToday", reminder.skipIfPostedToday)
            .putBoolean("postedToday", postedToday)
            .apply()

        scheduleFromPrefs(context)
    }

    fun rescheduleFromPrefs(context: Context) {
        scheduleFromPrefs(context)
    }

    private fun scheduleFromPrefs(context: Context) {
        val sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val enabled = sp.getBoolean("enabled", false)
        val time = sp.getString("time", "22:00") ?: "22:00"

        val mgr = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, ReminderReceiver::class.java)
        val pi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        if (!enabled) {
            mgr.cancel(pi)
            return
        }

        val parts = time.split(":")
        val hour = parts.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: 22
        val minute = parts.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: 0

        val target = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= System.currentTimeMillis() + 5_000L) {
                add(Calendar.DAY_OF_YEAR, 1)
            }
        }

        val canExact = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            mgr.canScheduleExactAlarms()
        } else {
            true
        }

        if (canExact) {
            mgr.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, target.timeInMillis, pi)
        } else {
            mgr.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, target.timeInMillis, pi)
        }
    }
}
