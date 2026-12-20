package app.arkive.diary;

import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ArkiveWidgetBridge")
public class ArkiveWidgetBridgePlugin extends Plugin {

    @PluginMethod
    public void syncWidgetData(PluginCall call) {
        SharedPreferences.Editor editor = ArkiveWidgetHelper.prefs(getContext()).edit();
        editor.putBoolean("signedIn", Boolean.TRUE.equals(call.getBoolean("signedIn", false)));
        editor.putInt("streak", call.getInt("streak", 0));
        editor.putInt("monthCount", call.getInt("monthCount", 0));
        editor.putBoolean("postedToday", Boolean.TRUE.equals(call.getBoolean("postedToday", false)));
        editor.putString("lastPostedDate", nonNull(call.getString("lastPostedDate", "")));
        editor.putString("reminderPhrase", nonNull(call.getString("reminderPhrase", "")));
        editor.putString("promptText", nonNull(call.getString("promptText", "")));
        editor.putString("latestTitle", nonNull(call.getString("latestTitle", "")));
        editor.putString("latestSpace", nonNull(call.getString("latestSpace", "")));
        editor.putBoolean("privacyLocked", Boolean.TRUE.equals(call.getBoolean("privacyLocked", false)));
        editor.putString("theme", nonNull(call.getString("theme", "slate")));
        editor.putString("accentColor", nonNull(call.getString("accentColor", "#b94d3f")));
        editor.apply();

        ArkiveWidgetHelper.updateAllWidgets(getContext());
        call.resolve();
    }

    @PluginMethod
    public void clearWidgetData(PluginCall call) {
        ArkiveWidgetHelper.prefs(getContext()).edit().clear().apply();
        ArkiveWidgetHelper.updateAllWidgets(getContext());
        call.resolve();
    }

    private static String nonNull(String value) {
        return value == null ? "" : value;
    }
}
