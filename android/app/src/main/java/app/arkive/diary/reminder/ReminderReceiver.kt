package app.arkive.diary.reminder

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import app.arkive.diary.ArkiveWidgetHelper
import app.arkive.diary.MainActivity
import app.arkive.diary.R
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class ReminderReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val sp = context.getSharedPreferences("arkive_reminder_prefs", Context.MODE_PRIVATE)
        if (!sp.getBoolean("enabled", false)) return

        val skipIfPosted = sp.getBoolean("skipIfPostedToday", true)
        val widgetPrefs = ArkiveWidgetHelper.prefs(context)
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val postedToday = widgetPrefs.getString("lastPostedDate", "") == today
        if (skipIfPosted && postedToday) return

        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }

        val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Daily Writing Reminders",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Your custom daily arKive diary reminder"
            }
            mgr.createNotificationChannel(channel)
        }

        val phrase = sp.getString("phrase", "diary rayu bro")?.takeIf { it.isNotBlank() } ?: "diary rayu bro"
        val openIntent = Intent(context, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            data = Uri.parse("arkive://open?to=${Uri.encode("/create")}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }
        val pi = PendingIntent.getActivity(
            context,
            4100,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.widget_ic_book)
            .setContentTitle("arKive")
            .setContentText(phrase)
            .setContentIntent(pi)
            .setAutoCancel(true)
            .build()

        mgr.notify(4100, notification)
    }

    companion object {
        private const val CHANNEL_ID = "arkive_daily_reminder"
    }
}
