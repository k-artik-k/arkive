package app.arkive.diary

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent

class RandomEntryWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (appWidgetId in appWidgetIds) {
            appWidgetManager.updateAppWidget(appWidgetId, ArkiveWidgetHelper.buildRandomEntryViews(context))
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ArkiveWidgetHelper.ACTION_SHUFFLE_RANDOM) {
            ArkiveWidgetHelper.cycleRandomEntry(context)
        }
    }
}
