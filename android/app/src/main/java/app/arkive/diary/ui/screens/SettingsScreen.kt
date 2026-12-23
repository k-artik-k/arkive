package app.arkive.diary.ui.screens

import android.Manifest
import android.appwidget.AppWidgetManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.fragment.app.FragmentActivity
import app.arkive.diary.DailyJournalWidgetProvider
import app.arkive.diary.OnThisDayWidgetProvider
import app.arkive.diary.QuickCaptureWidgetProvider
import app.arkive.diary.RandomEntryWidgetProvider
import app.arkive.diary.StreakWidgetProvider
import app.arkive.diary.reminder.ReminderReceiver
import app.arkive.diary.ui.ArkiveViewModel
import app.arkive.diary.ui.MainUiState
import app.arkive.diary.ui.components.AvatarPreviewDialog
import app.arkive.diary.ui.components.ExportFormatter
import app.arkive.diary.ui.components.IdenticonAvatar
import app.arkive.diary.ui.components.TagPillView
import app.arkive.diary.ui.components.formatDateTimeLocalFriendly
import app.arkive.diary.ui.components.formatDisplayDate
import app.arkive.diary.ui.theme.ARKIVE_ACCENTS
import app.arkive.diary.ui.theme.ARKIVE_THEMES
import app.arkive.diary.ui.theme.LocalArkiveColors
import app.arkive.diary.ui.theme.parseHexColorOrDefault
import kotlinx.coroutines.launch
import java.io.File
import java.time.LocalDate
import java.time.format.DateTimeFormatter

private val TAG_PALETTES = listOf(
    "#2a2024" to "#e8c4ca",
    "#3d2b1f" to "#e8cdb8", // Proper brown!
    "#1c2e24" to "#9dd9b5",
    "#1c2638" to "#a4c4f4",
    "#332615" to "#ebd09c",
    "#2b1e36" to "#d5b6f2",
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(
    state: MainUiState,
    vm: ArkiveViewModel,
) {
    val c = LocalArkiveColors.current
    val scope = rememberCoroutineScope()
    val tabs = listOf("Profile", "Security", "Workspace & Data")
    val pagerState = rememberPagerState(pageCount = { tabs.size })

    LaunchedEffect(Unit) {
        vm.loadTrash()
        vm.loadPeopleAndActivity()
    }

    Column(modifier = Modifier.fillMaxSize().background(c.bg)) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
        ) {
            tabs.forEachIndexed { idx, label ->
                val active = pagerState.currentPage == idx
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = if (active) c.accent else c.bgSurface,
                    border = BorderStroke(1.dp, if (active) c.accent else c.border),
                    modifier = Modifier.clickable { scope.launch { pagerState.animateScrollToPage(idx) } },
                ) {
                    Text(
                        label,
                        color = if (active) c.accentContrast else c.textSecondary,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier.padding(horizontal = 13.dp, vertical = 6.dp),
                    )
                }
            }
        }

        HorizontalPager(state = pagerState, modifier = Modifier.fillMaxSize()) { idx ->
            when (idx) {
                0 -> ProfileAndAppearanceTab(state, vm)
                1 -> SecurityTab(state, vm)
                else -> WorkspaceAndDataTab(state, vm)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ProfileAndAppearanceTab(state: MainUiState, vm: ArkiveViewModel) {
    val c = LocalArkiveColors.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val profile = state.profile ?: return
    val prefs = profile.preferences

    var showAvatarModal by remember { mutableStateOf(false) }
    var usernameInput by remember(profile.username) { mutableStateOf(profile.username) }
    var reminderEnabled by remember(prefs.reminder.enabled) { mutableStateOf(prefs.reminder.enabled) }
    var reminderTime by remember(prefs.reminder.time) { mutableStateOf(prefs.reminder.time) }
    var reminderPhrase by remember(prefs.reminder.phrase) { mutableStateOf(prefs.reminder.phrase) }
    var skipPostedToday by remember(prefs.reminder.skipIfPostedToday) { mutableStateOf(prefs.reminder.skipIfPostedToday) }

    val avatarPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri != null) vm.uploadAvatarFromUri(ctx, uri)
    }

    val notifPermLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}

    Column(
        verticalArrangement = Arrangement.spacedBy(16.dp),
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
    ) {
        // Profile Photo + Preview
        SectionCard(title = "Identity & Avatar") {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                IdenticonAvatar(
                    avatarUrl = profile.avatarUrl,
                    identiconSeed = profile.id,
                    apiClient = vm.api,
                    size = 64.dp,
                    onClick = { showAvatarModal = true },
                )
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("@${profile.username}", color = c.text, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                    Text(profile.email, color = c.textMuted, fontSize = 12.5.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { showAvatarModal = true },
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                        ) { Text("View photo", color = c.text, fontSize = 12.sp) }
                        OutlinedButton(
                            onClick = { avatarPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                        ) { Text("Change photo", color = c.accent, fontSize = 12.sp) }
                    }
                    if (!profile.avatarUrl.isNullOrBlank()) {
                        TextButton(onClick = { vm.removeAvatar() }) {
                            Text("Reset to identicon", color = c.textMuted, fontSize = 12.sp)
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = usernameInput,
                    onValueChange = { usernameInput = it },
                    label = { Text("Username") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                )
                Button(
                    onClick = {
                        scope.launch {
                            runCatching {
                                vm.api.updateProfile(username = usernameInput.trim(), displayName = usernameInput.trim())
                            }.onSuccess {
                                vm.loadSession()
                                vm.showToast("Username updated.")
                            }.onFailure { vm.showToast(it.message ?: "Update failed.", true) }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                ) { Text("Save") }
            }
        }

        // Theme & Accent Customization
        SectionCard(title = "Theme & Accent Color") {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                ARKIVE_THEMES.forEach { preset ->
                    val active = prefs.theme == preset.id
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = if (active) c.accentDim else c.bgElevated,
                        border = BorderStroke(1.5.dp, if (active) c.accent else c.border),
                        modifier = Modifier.clickable {
                            vm.updatePreferences(prefs.copy(theme = preset.id))
                        },
                    ) {
                        Text(
                            preset.label,
                            color = if (active) c.accent else c.text,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        )
                    }
                }
            }
            Spacer(modifier = Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                ARKIVE_ACCENTS.forEach { sw ->
                    val color = parseHexColorOrDefault(sw.hex, c.accent)
                    val active = prefs.accentColor.equals(sw.hex, ignoreCase = true)
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .clip(CircleShape)
                            .background(color)
                            .border(if (active) 2.5.dp else 1.dp, if (active) c.text else c.border, CircleShape)
                            .clickable { vm.updatePreferences(prefs.copy(accentColor = sw.hex)) },
                    )
                }
            }
            Spacer(modifier = Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("sans" to "Sans", "serif" to "Serif", "mono" to "Mono").forEach { (id, label) ->
                    val active = prefs.readingFont == id
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = if (active) c.accentDim else c.bgElevated,
                        border = BorderStroke(1.dp, if (active) c.accent else c.border),
                        modifier = Modifier.clickable { vm.updatePreferences(prefs.copy(readingFont = id)) },
                    ) {
                        Text(label, color = if (active) c.accent else c.textSecondary, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp))
                    }
                }
            }
        }

        // Daily Reminder (e.g. "diary rayu bro")
        SectionCard(title = "Daily Writing Reminder") {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text("Daily notification reminder", color = c.text)
                Switch(
                    checked = reminderEnabled,
                    onCheckedChange = { enabled ->
                        reminderEnabled = enabled
                        if (enabled && Build.VERSION.SDK_INT >= 33) {
                            notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                        }
                    },
                )
            }
            OutlinedTextField(
                value = reminderPhrase,
                onValueChange = { reminderPhrase = it },
                label = { Text("Custom reminder message") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(modifier = Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = reminderTime,
                    onValueChange = { reminderTime = it },
                    label = { Text("Time (HH:mm)") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                )
                Button(
                    onClick = {
                        vm.updatePreferences(
                            prefs.copy(
                                reminder = prefs.reminder.copy(
                                    enabled = reminderEnabled,
                                    time = reminderTime.trim().ifBlank { "22:00" },
                                    phrase = reminderPhrase.trim().ifBlank { "diary rayu bro" },
                                    skipIfPostedToday = skipPostedToday,
                                )
                            )
                        )
                        vm.showToast("Reminder settings saved.")
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                ) { Text("Save") }
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text("Skip if already posted today", color = c.textSecondary, fontSize = 13.sp)
                Switch(checked = skipPostedToday, onCheckedChange = { skipPostedToday = it })
            }
            TextButton(
                onClick = {
                    val sent = ReminderReceiver.showNotification(ctx, reminderPhrase)
                    if (sent) {
                        vm.showToast("Test reminder sent.")
                    } else if (Build.VERSION.SDK_INT >= 33) {
                        notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                        vm.showToast("Enable notification permission, then tap Test again.")
                    }
                },
                contentPadding = PaddingValues(horizontal = 0.dp, vertical = 4.dp),
            ) {
                Text("Send test notification", color = c.accent, fontSize = 12.5.sp, fontWeight = FontWeight.Medium)
            }
        }
        Spacer(modifier = Modifier.height(48.dp))
    }

    if (showAvatarModal) {
        AvatarPreviewDialog(
            username = profile.username,
            avatarUrl = profile.avatarUrl,
            identiconSeed = profile.id,
            apiClient = vm.api,
            onDismiss = { showAvatarModal = false },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SecurityTab(state: MainUiState, vm: ArkiveViewModel) {
    val c = LocalArkiveColors.current
    val ctx = LocalContext.current
    val activity = ctx as? FragmentActivity
    val scope = rememberCoroutineScope()
    val profile = state.profile ?: return

    var curPass by remember { mutableStateOf("") }
    var newPass by remember { mutableStateOf("") }
    var pinInput by remember { mutableStateOf("") }
    var curPinInput by remember { mutableStateOf("") }
    var revealedRecovery by remember { mutableStateOf("") }
    var deleteConfirm by remember { mutableStateOf("") }

    fun toggleBiometricsWithPrompt(target: Boolean) {
        if (!target) {
            vm.setBiometricEnabled(false)
            return
        }
        val act = activity ?: return
        val canAuth = BiometricManager.from(act).canAuthenticate(
            BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.BIOMETRIC_WEAK
        )
        if (canAuth != BiometricManager.BIOMETRIC_SUCCESS) {
            vm.showToast("No fingerprint/biometric enrolled on this device.", true)
            return
        }
        val prompt = BiometricPrompt(
            act,
            ContextCompat.getMainExecutor(act),
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    vm.setBiometricEnabled(true)
                    vm.showToast("Fingerprint unlock enabled.")
                }
            }
        )
        prompt.authenticate(
            BiometricPrompt.PromptInfo.Builder()
                .setTitle("Enable Biometric Lock")
                .setSubtitle("Verify fingerprint to protect arKive")
                .setNegativeButtonText("Cancel")
                .build()
        )
    }

    Column(
        verticalArrangement = Arrangement.spacedBy(16.dp),
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
    ) {
        SectionCard(title = "Biometrics & App PIN") {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text("Unlock with Fingerprint", color = c.text)
                Switch(checked = state.biometricEnabled, onCheckedChange = { toggleBiometricsWithPrompt(it) })
            }
            if (profile.hasAppPin) {
                OutlinedTextField(
                    value = curPinInput,
                    onValueChange = { curPinInput = it },
                    label = { Text("Current PIN (to change/remove)") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            OutlinedTextField(
                value = pinInput,
                onValueChange = { pinInput = it },
                label = { Text("New App PIN (4-12 chars, blank to remove)") },
                visualTransformation = PasswordVisualTransformation(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Button(
                onClick = {
                    scope.launch {
                        runCatching { vm.api.setAppPin(pinInput.trim(), curPinInput.trim()) }.onSuccess {
                            pinInput = ""
                            curPinInput = ""
                            vm.loadSession()
                            vm.showToast("App PIN updated.")
                        }.onFailure { vm.showToast(it.message ?: "PIN update failed.", true) }
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
            ) { Text(if (profile.hasAppPin && pinInput.isBlank()) "Remove App PIN" else "Save App PIN") }

            Spacer(modifier = Modifier.height(6.dp))
            Text("Auto-lock after inactivity", color = c.textMuted, fontSize = 12.sp)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf(0 to "Off", 1 to "1m", 5 to "5m", 15 to "15m", 30 to "30m").forEach { (mins, label) ->
                    val active = profile.preferences.autoLockMinutes == mins
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = if (active) c.accentDim else c.bgElevated,
                        border = BorderStroke(1.dp, if (active) c.accent else c.border),
                        modifier = Modifier.clickable { vm.updatePreferences(profile.preferences.copy(autoLockMinutes = mins)) },
                    ) { Text(label, color = if (active) c.accent else c.textSecondary, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)) }
                }
            }
        }

        SectionCard(title = "Account Recovery Code") {
            Text(
                "Used for both forgotten entry passphrases and password resets.",
                color = c.textMuted,
                fontSize = 12.5.sp,
            )
            if (revealedRecovery.isNotBlank()) {
                Surface(shape = RoundedCornerShape(10.dp), color = c.bgElevated, border = BorderStroke(1.dp, c.accent)) {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                        Text(revealedRecovery, color = c.text, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                        TextButton(onClick = {
                            val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                            cm.setPrimaryClip(ClipData.newPlainText("Recovery Code", revealedRecovery))
                            vm.showToast("Recovery code copied.")
                        }) { Text("Copy", color = c.accent) }
                    }
                }
            }
            OutlinedButton(onClick = {
                scope.launch {
                    runCatching { vm.api.generateRecoveryCode() }.onSuccess { res ->
                        revealedRecovery = res.recoveryCode.orEmpty()
                        vm.loadSession()
                    }.onFailure { vm.showToast(it.message ?: "Failed.", true) }
                }
            }) {
                Text(
                    if (profile.hasRecoveryCode) "Regenerate Recovery Code" else "Generate Recovery Code",
                    color = c.text,
                )
            }
        }

        SectionCard(title = "Password & Sessions") {
            if (profile.hasPassword) {
                OutlinedTextField(
                    value = curPass,
                    onValueChange = { curPass = it },
                    label = { Text("Current password") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            OutlinedTextField(
                value = newPass,
                onValueChange = { newPass = it },
                label = { Text("New password (min 6 chars)") },
                visualTransformation = PasswordVisualTransformation(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    enabled = newPass.length >= 6,
                    onClick = {
                        scope.launch {
                            runCatching { vm.api.updatePassword(newPass, curPass) }.onSuccess {
                                curPass = ""
                                newPass = ""
                                vm.showToast("Password updated.")
                            }.onFailure { vm.showToast(it.message ?: "Failed.", true) }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                ) { Text("Update Password") }
                OutlinedButton(onClick = {
                    scope.launch {
                        runCatching { vm.api.logoutAll(false) }.onSuccess { vm.showToast("Other sessions revoked.") }
                    }
                }) { Text("Sign out others", color = c.text) }
            }
        }

        SectionCard(title = "Recent Activity") {
            if (state.activityLogs.isEmpty()) {
                Text("No activity logged.", color = c.textMuted, fontSize = 12.5.sp)
            } else {
                state.activityLogs.take(8).forEach { log ->
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                        Text(log.detail.ifBlank { log.action }, color = c.textSecondary, fontSize = 12.sp, modifier = Modifier.weight(1f))
                        Text(formatDisplayDate(log.createdAt), color = c.textMuted, fontSize = 11.5.sp)
                    }
                }
            }
        }

        SectionCard(title = "Account") {
            OutlinedButton(onClick = { vm.signOut() }, modifier = Modifier.fillMaxWidth()) {
                Text("Sign out", color = c.danger)
            }
            Spacer(modifier = Modifier.height(8.dp))
            OutlinedTextField(
                value = deleteConfirm,
                onValueChange = { deleteConfirm = it },
                label = { Text("Type '${profile.username}' to delete account") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Button(
                enabled = deleteConfirm == profile.username,
                onClick = {
                    scope.launch { runCatching { vm.api.deleteAccount() }.onSuccess { vm.signOut() } }
                },
                colors = ButtonDefaults.buttonColors(containerColor = c.danger, contentColor = Color.White),
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Delete Account Permanently") }
        }
        Spacer(modifier = Modifier.height(48.dp))
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WorkspaceAndDataTab(state: MainUiState, vm: ArkiveViewModel) {
    val c = LocalArkiveColors.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()

    var newTagName by remember { mutableStateOf("") }
    var selectedPalette by remember { mutableStateOf(TAG_PALETTES[1]) } // Defaults cleanly to warm brown / any chosen
    var blockUsernameInput by remember { mutableStateOf("") }
    var exportFormat by remember { mutableStateOf("json") } // "json" | "md" | "html"

    val importPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            runCatching {
                val txt = ctx.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
                    ?: error("Unable to read file")
                vm.api.importDataJson(txt)
            }.onSuccess { res ->
                vm.showToast("Imported ${res.imported.posts} posts, ${res.imported.spaces} spaces.")
                vm.refreshHomeAll()
                vm.refreshMeta()
            }.onFailure { vm.showToast(it.message ?: "Import failed.", true) }
        }
    }

    fun shareExport(mode: String) {
        scope.launch {
            try {
                val today = LocalDate.now()
                val from = when (mode) {
                    "week" -> today.minusDays(6).format(DateTimeFormatter.ISO_LOCAL_DATE)
                    "month" -> today.minusDays(29).format(DateTimeFormatter.ISO_LOCAL_DATE)
                    "year" -> "${today.year}-01-01"
                    else -> ""
                }
                val to = if (from.isNotBlank()) today.format(DateTimeFormatter.ISO_LOCAL_DATE) else ""
                val (ext, mime, content) = when (exportFormat) {
                    "md" -> {
                        val payload = vm.api.exportData(from, to)
                        Triple("md", "text/markdown", ExportFormatter.toMarkdown(payload))
                    }
                    "html" -> {
                        val payload = vm.api.exportData(from, to)
                        Triple("html", "text/html", ExportFormatter.toPrintableHtml(payload))
                    }
                    else -> Triple("json", "application/json", vm.api.exportRawJson(from, to))
                }
                val label = when (mode) {
                    "week" -> "week-$today"
                    "month" -> "30days-$today"
                    "year" -> "${today.year}"
                    else -> "all-$today"
                }
                val outFile = File(ctx.cacheDir, "arkive-export-$label.$ext")
                outFile.writeText(content)
                val uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.fileprovider", outFile)
                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                    type = mime
                    putExtra(Intent.EXTRA_STREAM, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                ctx.startActivity(Intent.createChooser(shareIntent, "Export arKive Backup ($ext)"))
            } catch (e: Exception) {
                vm.showToast(e.message ?: "Export failed.", true)
            }
        }
    }

    fun pinWidget(providerClass: Class<*>, label: String) {
        val mgr = AppWidgetManager.getInstance(ctx)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && mgr.isRequestPinAppWidgetSupported) {
            val accepted = mgr.requestPinAppWidget(ComponentName(ctx, providerClass), null, null)
            if (!accepted) {
                vm.showToast("Long-press home screen -> Widgets -> arKive to add $label.")
            }
        } else {
            vm.showToast("Long-press home screen -> Widgets -> arKive to add $label.")
        }
    }

    Column(
        verticalArrangement = Arrangement.spacedBy(16.dp),
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
    ) {
        // Home Screen Widgets
        SectionCard(title = "Home Screen Widgets") {
            Text(
                "Add minimal arKive widgets directly to your launcher.",
                color = c.textMuted,
                fontSize = 12.sp,
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                val widgets = listOf(
                    QuickCaptureWidgetProvider::class.java to "Quick Note",
                    RandomEntryWidgetProvider::class.java to "Random Memory",
                    StreakWidgetProvider::class.java to "Streak",
                    OnThisDayWidgetProvider::class.java to "On This Day",
                    DailyJournalWidgetProvider::class.java to "Daily Prompt",
                )
                widgets.forEach { (cls, label) ->
                    OutlinedButton(
                        onClick = { pinWidget(cls, label) },
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                    ) { Text("+ $label", color = c.text, fontSize = 12.sp) }
                }
            }
        }

        // Export & Import
        SectionCard(title = "Backups & Portability") {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("json" to "JSON", "md" to "Markdown", "html" to "Printable HTML").forEach { (id, label) ->
                    val active = exportFormat == id
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = if (active) c.accentDim else c.bgElevated,
                        border = BorderStroke(1.dp, if (active) c.accent else c.border),
                        modifier = Modifier.clickable { exportFormat = id },
                    ) {
                        Text(
                            label,
                            color = if (active) c.accent else c.textSecondary,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.padding(horizontal = 11.dp, vertical = 5.dp),
                        )
                    }
                }
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { shareExport("all") }) { Text("All Entries", color = c.text, fontSize = 12.sp) }
                OutlinedButton(onClick = { shareExport("week") }) { Text("7 Days", color = c.text, fontSize = 12.sp) }
                OutlinedButton(onClick = { shareExport("month") }) { Text("30 Days", color = c.text, fontSize = 12.sp) }
                OutlinedButton(onClick = { shareExport("year") }) { Text("This Year", color = c.text, fontSize = 12.sp) }
                Button(
                    onClick = { importPicker.launch(arrayOf("application/json", "*/*")) },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                ) { Text("Import JSON", fontSize = 12.sp) }
            }
        }

        // Tags Manager (with proper brown swatch!)
        SectionCard(title = "Tags (${state.tags.size})") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = newTagName,
                    onValueChange = { newTagName = it },
                    label = { Text("New tag name") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                )
                Button(
                    enabled = newTagName.isNotBlank(),
                    onClick = {
                        scope.launch {
                            runCatching {
                                vm.api.createTag(newTagName, selectedPalette.first, selectedPalette.second)
                            }.onSuccess {
                                newTagName = ""
                                vm.refreshMeta()
                            }.onFailure { vm.showToast(it.message ?: "Failed.", true) }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                ) { Text("Add") }
            }
            Spacer(modifier = Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TAG_PALETTES.forEach { pal ->
                    val col = parseHexColorOrDefault(pal.first, c.bgElevated)
                    Box(
                        modifier = Modifier
                            .size(26.dp)
                            .clip(CircleShape)
                            .background(col)
                            .border(if (selectedPalette == pal) 2.dp else 1.dp, if (selectedPalette == pal) c.accent else c.border, CircleShape)
                            .clickable { selectedPalette = pal },
                    )
                }
            }
            Spacer(modifier = Modifier.height(8.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                state.tags.forEach { tag ->
                    TagPillView(tag = tag, onRemove = {
                        scope.launch { runCatching { vm.api.deleteTag(tag.id) }.onSuccess { vm.refreshMeta() } }
                    })
                }
            }
        }

        // People
        SectionCard(title = "Shared People (${state.people.size})") {
            if (state.people.isEmpty()) {
                Text("No collaborators added to your spaces yet.", color = c.textMuted, fontSize = 12.5.sp)
            } else {
                state.people.forEach { person ->
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                        Text("@${person.username}", color = c.text, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                        Text("${person.spaceCount} space(s)", color = c.textMuted, fontSize = 12.sp)
                        TextButton(onClick = { vm.blockUser(person.username) }) {
                            Text("Block", color = c.danger, fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        // Blocked Users
        SectionCard(title = "Blocked Users (${state.blockedUsers.size})") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = blockUsernameInput,
                    onValueChange = { blockUsernameInput = it },
                    label = { Text("Exact @username") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                )
                Button(
                    enabled = blockUsernameInput.isNotBlank(),
                    onClick = {
                        vm.blockUser(blockUsernameInput)
                        blockUsernameInput = ""
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.danger, contentColor = Color.White),
                ) { Text("Block") }
            }
            if (state.blockedUsers.isEmpty()) {
                Text("No blocked users.", color = c.textMuted, fontSize = 12.5.sp)
            } else {
                state.blockedUsers.forEach { bu ->
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                        Text("@${bu.username}", color = c.text, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                        TextButton(onClick = { vm.unblockUser(bu.username) }) {
                            Text("Unblock", color = c.accent, fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        // Trash
        SectionCard(title = "Personal Trash (${state.trashPosts.size})") {
            if (state.trashPosts.isEmpty()) {
                Text("Trash is empty.", color = c.textMuted, fontSize = 12.5.sp)
            } else {
                OutlinedButton(onClick = { vm.emptyTrash() }) { Text("Empty Trash", color = c.danger, fontSize = 12.sp) }
                Spacer(modifier = Modifier.height(6.dp))
                state.trashPosts.forEach { tp ->
                    Surface(shape = RoundedCornerShape(10.dp), color = c.bgElevated, border = BorderStroke(1.dp, c.border), modifier = Modifier.fillMaxWidth()) {
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(10.dp)) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(tp.title.ifBlank { "Untitled" }, color = c.text, fontSize = 13.5.sp, fontWeight = FontWeight.Medium)
                                Text(formatDateTimeLocalFriendly(tp.deletedAt), color = c.textMuted, fontSize = 11.5.sp)
                            }
                            TextButton(onClick = { vm.restoreFromTrash(tp.id) }) { Text("Restore", color = c.accent, fontSize = 12.sp) }
                            TextButton(onClick = { vm.permanentlyDelete(tp.id) }) { Text("Delete", color = c.danger, fontSize = 12.sp) }
                        }
                    }
                }
            }
        }
        Spacer(modifier = Modifier.height(48.dp))
    }
}

@Composable
private fun SectionCard(title: String, content: @Composable () -> Unit) {
    val c = LocalArkiveColors.current
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = c.bgSurface,
        border = BorderStroke(1.dp, c.border),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(16.dp)) {
            Text(title, color = c.text, fontSize = 15.5.sp, fontWeight = FontWeight.SemiBold)
            content()
        }
    }
}
