package app.arkive.diary.reminder

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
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

        val mgr = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, ReminderReceiver::class.java)
        val pi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        if (!reminder.enabled) {
            mgr.cancel(pi)
            return
        }

        val parts = reminder.time.split(":")
        val hour = parts.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: 22
        val minute = parts.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: 0

        val target = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= System.currentTimeMillis()) {
                add(Calendar.DAY_OF_YEAR, 1)
            }
        }

        mgr.setRepeating(
            AlarmManager.RTC_WAKEUP,
            target.timeInMillis,
            AlarmManager.INTERVAL_DAY,
            pi
        )
    }
}
