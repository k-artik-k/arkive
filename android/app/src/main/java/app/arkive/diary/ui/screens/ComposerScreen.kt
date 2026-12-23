package app.arkive.diary.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import app.arkive.diary.data.model.LinkCandidate
import app.arkive.diary.data.model.Tag
import app.arkive.diary.security.PostCrypto
import app.arkive.diary.ui.ArkiveViewModel
import app.arkive.diary.ui.MainUiState
import app.arkive.diary.ui.components.ArkiveIcon
import app.arkive.diary.ui.components.ArkiveIconKind
import app.arkive.diary.ui.components.ComposerMarkdown
import app.arkive.diary.ui.components.TagPillView
import app.arkive.diary.ui.components.ThemedDatePickerDialog
import app.arkive.diary.ui.components.formatDateTimeLocalFriendly
import app.arkive.diary.ui.components.formatDisplayDate
import app.arkive.diary.ui.components.stripHtmlPlain
import app.arkive.diary.ui.theme.LocalArkiveColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.io.File
import java.util.UUID
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ComposerScreen(
    state: MainUiState,
    vm: ArkiveViewModel,
    editingPostId: String?,
    initialSpaceId: String?,
    initialDateTag: String?,
    unlockedExistingBody: String?,
    unlockedExistingPassphrase: String?,
    initialSharedTitle: String? = null,
    initialSharedBody: String? = null,
    sharedImageUris: List<String> = emptyList(),
    onBack: () -> Unit,
    onSaved: (spaceId: String?) -> Unit,
) {
    val c = LocalArkiveColors.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()

    var title by remember { mutableStateOf(if (editingPostId == null) initialSharedTitle.orEmpty() else "") }
    var subtitle by remember { mutableStateOf("") }
    var bodyText by remember { mutableStateOf(if (editingPostId == null) initialSharedBody.orEmpty() else "") }
    var rawUploadedMediaTags by remember { mutableStateOf(listOf<String>()) }
    var sharedImagesProcessed by remember { mutableStateOf(false) }
    var selectedSpaceId by remember { mutableStateOf(initialSpaceId ?: "") }
    var selectedTags by remember { mutableStateOf(listOf<Tag>()) }
    var dateTag by remember { mutableStateOf(initialDateTag ?: "") }
    var scheduledAtIso by remember { mutableStateOf("") }
    var unlockAtIso by remember { mutableStateOf("") }
    var vanishAtIso by remember { mutableStateOf("") }
    var passphrase by remember { mutableStateOf<String?>(unlockedExistingPassphrase) }
    var loadedAuthorId by remember { mutableStateOf<String?>(null) }
    var initialWasPublishedSchedule by remember { mutableStateOf(false) }
    var loadedExisting by remember { mutableStateOf(editingPostId == null) }

    var showOptions by remember { mutableStateOf(false) }
    var showSpaceMenu by remember { mutableStateOf(false) }
    var showTagDialog by remember { mutableStateOf(false) }
    var showDatePicker by remember { mutableStateOf(false) }
    var showSchedulePicker by remember { mutableStateOf(false) }
    var showUnlockPicker by remember { mutableStateOf(false) }
    var showVanishCustomPicker by remember { mutableStateOf(false) }
    var showLockDialog by remember { mutableStateOf(false) }
    var showTemplateMenu by remember { mutableStateOf(false) }
    var showLinkDialog by remember { mutableStateOf(false) }
    var linkLabelInput by remember { mutableStateOf("") }
    var linkUrlInput by remember { mutableStateOf("") }
    var showWikilinkDialog by remember { mutableStateOf(false) }
    var wikiQuery by remember { mutableStateOf("") }
    var wikiResults by remember { mutableStateOf(listOf<LinkCandidate>()) }
    var recordingAudio by remember { mutableStateOf(false) }
    var recordSeconds by remember { mutableIntStateOf(0) }
    var activeRecorder by remember { mutableStateOf<MediaRecorder?>(null) }
    var activeAudioFile by remember { mutableStateOf<File?>(null) }
    var pendingCameraUri by remember { mutableStateOf<Uri?>(null) }
    var lockInput by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf("") }
    var saving by remember { mutableStateOf(false) }
    var uploadingMedia by remember { mutableStateOf(false) }

    LaunchedEffect(editingPostId) {
        if (editingPostId != null) {
            runCatching { vm.api.getPost(editingPostId).post }.onSuccess { p ->
                if (p != null) {
                    title = p.title
                    subtitle = p.subtitle
                    val rawHtml = unlockedExistingBody ?: p.body
                    rawUploadedMediaTags = ComposerMarkdown.extractEmbeddedMediaTags(rawHtml)
                    bodyText = ComposerMarkdown.htmlToEditableMarkdown(rawHtml)
                    selectedSpaceId = p.spaceId ?: ""
                    selectedTags = p.postTags.mapNotNull { it.tags }
                    dateTag = p.dateTag ?: ""
                    loadedAuthorId = p.userId
                    val isLiveScheduled = !p.isDraft && !p.scheduledAt.isNullOrBlank() &&
                        runCatching { !Instant.parse(p.scheduledAt).isAfter(Instant.now()) }.getOrDefault(false)
                    initialWasPublishedSchedule = isLiveScheduled
                    scheduledAtIso = if (p.isScheduled) p.scheduledAt ?: "" else ""
                    unlockAtIso = p.unlockAt ?: ""
                    vanishAtIso = p.vanishAt ?: ""
                }
                loadedExisting = true
            }
        }
    }

    LaunchedEffect(sharedImageUris) {
        if (!sharedImagesProcessed && sharedImageUris.isNotEmpty() && editingPostId == null) {
            sharedImagesProcessed = true
            uploadingMedia = true
            for (uriStr in sharedImageUris) {
                runCatching {
                    val uploadedUrl = vm.uploadImageUriForEditor(ctx, Uri.parse(uriStr))
                    rawUploadedMediaTags = rawUploadedMediaTags + """<p><img src="$uploadedUrl" alt="Shared photo" /></p>"""
                }
            }
            uploadingMedia = false
            vm.showToast("Attached ${rawUploadedMediaTags.size} shared image(s).")
        }
    }

    LaunchedEffect(recordingAudio) {
        if (recordingAudio) {
            recordSeconds = 0
            while (recordingAudio) {
                delay(1000)
                recordSeconds++
            }
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            runCatching {
                activeRecorder?.apply {
                    stop()
                    release()
                }
            }
            activeRecorder = null
            activeAudioFile?.delete()
        }
    }

    fun startVoiceRecording() {
        val outFile = File(ctx.cacheDir, "voice-memo-${UUID.randomUUID()}.m4a")
        try {
            @Suppress("DEPRECATION")
            val rec = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(ctx)
            } else {
                MediaRecorder()
            }
            rec.apply {
                setAudioSource(MediaRecorder.AudioSource.MIC)
                setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                setAudioSamplingRate(22050)
                setAudioEncodingBitRate(64000)
                setOutputFile(outFile.absolutePath)
                prepare()
                start()
            }
            activeRecorder = rec
            activeAudioFile = outFile
            recordingAudio = true
        } catch (e: Exception) {
            outFile.delete()
            vm.showToast(e.message ?: "Unable to start recording.", true)
        }
    }

    fun stopAndUploadVoiceMemo(discard: Boolean) {
        val rec = activeRecorder
        val file = activeAudioFile
        activeRecorder = null
        activeAudioFile = null
        recordingAudio = false
        runCatching { rec?.stop() }
        runCatching { rec?.release() }
        if (discard || file == null || !file.exists() || file.length() < 256L) {
            file?.delete()
            return
        }
        scope.launch {
            uploadingMedia = true
            try {
                val uploadedUrl = vm.uploadAudioFileForEditor(file)
                rawUploadedMediaTags = rawUploadedMediaTags + """<p><audio src="$uploadedUrl" controls></audio></p>"""
                vm.showToast("Voice memo attached.")
            } catch (e: Exception) {
                errorMsg = e.message ?: "Voice memo upload failed."
            } finally {
                file.delete()
                uploadingMedia = false
            }
        }
    }

    val micPermLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) startVoiceRecording()
        else vm.showToast("Microphone permission is needed for voice memos.", true)
    }

    val cameraLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { success ->
        val uri = pendingCameraUri
        pendingCameraUri = null
        if (!success || uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            uploadingMedia = true
            try {
                val uploadedUrl = vm.uploadImageUriForEditor(ctx, uri)
                rawUploadedMediaTags = rawUploadedMediaTags + """<p><img src="$uploadedUrl" alt="Camera photo" /></p>"""
                vm.showToast("Camera photo attached.")
            } catch (e: Exception) {
                errorMsg = e.message ?: "Failed to upload camera photo."
            } finally {
                uploadingMedia = false
            }
        }
    }

    val photoPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            uploadingMedia = true
            try {
                val uploadedUrl = vm.uploadImageUriForEditor(ctx, uri)
                rawUploadedMediaTags = rawUploadedMediaTags + """<p><img src="$uploadedUrl" alt="Diary photo" /></p>"""
                vm.showToast("Photo attached.")
            } catch (e: Exception) {
                errorMsg = e.message ?: "Failed to attach photo."
            } finally {
                uploadingMedia = false
            }
        }
    }

    val writableSpaces = remember(state.ownedSpaces, state.sharedSpaces) {
        state.ownedSpaces + state.sharedSpaces.filter { it.myRole == "contributor" }
    }

    fun convertBodyToSafeHtml(): String =
        ComposerMarkdown.markdownLinesToSafeHtml(bodyText, rawUploadedMediaTags)

    fun submit(isDraft: Boolean) {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty()) {
            errorMsg = "Title is required."
            return
        }
        val today = LocalDate.now().format(DateTimeFormatter.ISO_LOCAL_DATE)
        if (dateTag.isNotBlank() && dateTag > today) {
            errorMsg = "Diary entry date cannot be in the future."
            return
        }
        if (!isDraft && scheduledAtIso.isNotBlank()) {
            val instant = runCatching { Instant.parse(scheduledAtIso) }.getOrNull()
            if (instant == null || !instant.isAfter(Instant.now())) {
                errorMsg = "Scheduled publish date/time must be in the future."
                return
            }
        }

        scope.launch {
            saving = true
            errorMsg = ""
            try {
                val htmlBody = convertBodyToSafeHtml()
                var passHash: String? = null
                var encBody: String? = null
                var recWrap: String? = null
                val activePass = passphrase
                if (!activePass.isNullOrBlank()) {
                    val locked = PostCrypto.lockPostBody(htmlBody, activePass, state.profile?.recoveryPublicKey)
                    passHash = locked.passphraseHash
                    encBody = locked.encryptedBody
                    recWrap = locked.recoveryKeyWrap
                }

                if (editingPostId == null) {
                    vm.api.createPost(
                        title = cleanTitle,
                        subtitle = subtitle.trim(),
                        body = if (passHash != null) "" else htmlBody,
                        isDraft = isDraft,
                        passphraseHash = passHash,
                        encryptedBody = encBody,
                        recoveryKeyWrap = recWrap,
                        dateTag = dateTag.takeIf { it.isNotBlank() },
                        clientToday = today,
                        scheduledAt = if (isDraft) null else scheduledAtIso.takeIf { it.isNotBlank() },
                        vanishAt = vanishAtIso.takeIf { it.isNotBlank() },
                        unlockAt = unlockAtIso.takeIf { it.isNotBlank() },
                        spaceId = selectedSpaceId.takeIf { it.isNotBlank() },
                        tagIds = selectedTags.map { it.id },
                    )
                } else {
                    val isAuthor = loadedAuthorId == null || loadedAuthorId == state.user?.id
                    val updates = buildJsonObject {
                        put("title", cleanTitle)
                        put("subtitle", subtitle.trim())
                        put("is_markdown", false)
                        put("client_today", today)
                        if (dateTag.isBlank()) put("date_tag", JsonNull) else put("date_tag", dateTag)
                        if (isAuthor) {
                            put("is_draft", isDraft)
                            if (isDraft) {
                                put("scheduled_at", JsonNull)
                            } else if (scheduledAtIso.isNotBlank()) {
                                put("scheduled_at", scheduledAtIso)
                            } else if (!initialWasPublishedSchedule) {
                                put("scheduled_at", JsonNull)
                            }
                            if (vanishAtIso.isBlank()) put("vanish_at", JsonNull) else put("vanish_at", vanishAtIso)
                            if (unlockAtIso.isBlank()) put("unlock_at", JsonNull) else put("unlock_at", unlockAtIso)
                            if (selectedSpaceId.isBlank()) put("space_id", JsonNull) else put("space_id", selectedSpaceId)
                            put("tag_ids", buildJsonArray { selectedTags.forEach { add(JsonPrimitive(it.id)) } })
                            if (passHash != null) {
                                put("passphrase_hash", passHash)
                                put("encrypted_body", encBody)
                                if (recWrap != null) put("recovery_key_wrap", recWrap) else put("recovery_key_wrap", JsonNull)
                                put("body", "")
                            } else {
                                put("passphrase_hash", JsonNull)
                                put("encrypted_body", JsonNull)
                                put("recovery_key_wrap", JsonNull)
                                put("body", htmlBody)
                            }
                        } else {
                            put("body", htmlBody)
                        }
                    }
                    vm.api.updatePost(editingPostId, updates)
                }

                vm.showToast(
                    when {
                        isDraft -> "Draft saved."
                        scheduledAtIso.isNotBlank() -> "Post scheduled."
                        else -> "Entry saved."
                    }
                )
                vm.refreshHomeAll()
                onSaved(selectedSpaceId.takeIf { it.isNotBlank() })
            } catch (e: Exception) {
                errorMsg = e.message ?: "Unable to save entry."
            } finally {
                saving = false
            }
        }
    }

    val optCount = listOf(scheduledAtIso, unlockAtIso, vanishAtIso).count { it.isNotBlank() }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(c.bg)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding(),
    ) {
        // Header Bar
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
        ) {
            TextButton(onClick = onBack) {
                ArkiveIcon(ArkiveIconKind.BACK, size = 18.dp, tint = c.text)
            }
            Text(
                text = if (editingPostId == null) "New Entry" else "Edit Entry",
                color = c.text,
                fontSize = 18.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.weight(1f),
            )
            OutlinedButton(
                onClick = { showOptions = !showOptions },
                border = BorderStroke(1.dp, if (optCount > 0 || showOptions) c.accent else c.border),
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
            ) {
                Text("Options${if (optCount > 0) " ($optCount)" else ""}", color = c.text, fontSize = 12.5.sp)
            }
            Spacer(modifier = Modifier.width(6.dp))
            OutlinedButton(
                onClick = {
                    if (!passphrase.isNullOrBlank()) passphrase = null else showLockDialog = true
                },
                border = BorderStroke(1.dp, if (!passphrase.isNullOrBlank()) c.accent else c.border),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
            ) {
                ArkiveIcon(ArkiveIconKind.LOCK, size = 14.dp, tint = if (!passphrase.isNullOrBlank()) c.accent else c.textSecondary)
                Spacer(modifier = Modifier.width(4.dp))
                Text(if (!passphrase.isNullOrBlank()) "Locked" else "Lock", color = c.text, fontSize = 12.sp)
            }
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (!loadedExisting) {
                Text("Loading entry...", color = c.textMuted, fontSize = 13.sp)
            }

            if (showOptions) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = c.bgSurface,
                    border = BorderStroke(1.dp, c.border),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Advanced Options", color = c.textSecondary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            OutlinedButton(
                                onClick = { showSchedulePicker = true },
                                border = BorderStroke(1.dp, if (scheduledAtIso.isNotBlank()) c.accent else c.border),
                                modifier = Modifier.weight(1f),
                            ) {
                                Text(
                                    if (scheduledAtIso.isNotBlank()) "Scheduled: ${formatDateTimeLocalFriendly(scheduledAtIso)}"
                                    else "Schedule Publish",
                                    color = c.text,
                                    fontSize = 12.sp,
                                    maxLines = 1,
                                )
                            }
                            OutlinedButton(
                                onClick = { showUnlockPicker = true },
                                border = BorderStroke(1.dp, if (unlockAtIso.isNotBlank()) c.accent else c.border),
                                modifier = Modifier.weight(1f),
                            ) {
                                Text(
                                    if (unlockAtIso.isNotBlank()) "Future Me: ${formatDisplayDate(unlockAtIso)}"
                                    else "Time-Lock",
                                    color = c.text,
                                    fontSize = 12.sp,
                                    maxLines = 1,
                                )
                            }
                        }

                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("Off" to "", "1h" to "60", "24h" to "1440", "7d" to "10080").forEach { (label, mins) ->
                                OutlinedButton(
                                    onClick = {
                                        vanishAtIso = if (mins.isEmpty()) "" else Instant.now().plusSeconds(mins.toLong() * 60).toString()
                                    },
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                ) {
                                    Text("Vanish $label", color = c.textSecondary, fontSize = 11.5.sp)
                                }
                            }
                            OutlinedButton(
                                onClick = { showVanishCustomPicker = true },
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                            ) {
                                Text(
                                    if (vanishAtIso.isNotBlank()) "Vanish: ${formatDateTimeLocalFriendly(vanishAtIso)}"
                                    else "Custom Vanish",
                                    color = if (vanishAtIso.isNotBlank()) c.danger else c.textSecondary,
                                    fontSize = 11.5.sp,
                                )
                            }

                            Box {
                                OutlinedButton(
                                    onClick = { showTemplateMenu = true },
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                ) { Text("Templates", color = c.textSecondary, fontSize = 11.5.sp) }
                                DropdownMenu(
                                    expanded = showTemplateMenu,
                                    onDismissRequest = { showTemplateMenu = false },
                                    modifier = Modifier.background(c.bgSurface),
                                ) {
                                    state.templates.forEach { tpl ->
                                        DropdownMenuItem(
                                            text = { Text(tpl.name, color = c.text) },
                                            onClick = {
                                                if (subtitle.isBlank() && tpl.subtitle.isNotBlank()) subtitle = tpl.subtitle
                                                bodyText = if (bodyText.isBlank()) stripHtmlPlain(tpl.body) else "$bodyText\n\n${stripHtmlPlain(tpl.body)}"
                                                showTemplateMenu = false
                                            },
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Space, Entry Date (strictly <= today!), Tags Row
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Box(modifier = Modifier.weight(1f)) {
                    val spName = writableSpaces.find { it.id == selectedSpaceId }?.name ?: "Personal"
                    OutlinedButton(
                        onClick = { showSpaceMenu = true },
                        border = BorderStroke(1.dp, c.border),
                        modifier = Modifier.fillMaxWidth().height(42.dp),
                    ) { Text(spName, color = c.text, fontSize = 12.5.sp, maxLines = 1) }
                    DropdownMenu(
                        expanded = showSpaceMenu,
                        onDismissRequest = { showSpaceMenu = false },
                        modifier = Modifier.background(c.bgSurface),
                    ) {
                        DropdownMenuItem(
                            text = { Text("Personal (No Space)", color = c.text) },
                            onClick = { selectedSpaceId = ""; showSpaceMenu = false },
                        )
                        writableSpaces.forEach { sp ->
                            DropdownMenuItem(
                                text = { Text(sp.name, color = c.text) },
                                onClick = { selectedSpaceId = sp.id; showSpaceMenu = false },
                            )
                        }
                    }
                }

                OutlinedButton(
                    onClick = { showDatePicker = true },
                    border = BorderStroke(1.dp, if (dateTag.isNotBlank()) c.accent else c.border),
                    modifier = Modifier.weight(1f).height(42.dp),
                ) {
                    Text(
                        if (dateTag.isNotBlank()) formatDisplayDate(dateTag) else "Date",
                        color = c.text,
                        fontSize = 12.5.sp,
                        maxLines = 1,
                    )
                }

                OutlinedButton(
                    onClick = { showTagDialog = true },
                    border = BorderStroke(1.dp, if (selectedTags.isNotEmpty()) c.accent else c.border),
                    modifier = Modifier.height(42.dp),
                ) {
                    Text("Tags (${selectedTags.size})", color = c.text, fontSize = 12.5.sp)
                }
            }

            if (selectedTags.isNotEmpty()) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    selectedTags.forEach { tg ->
                        TagPillView(tag = tg, onRemove = { selectedTags = selectedTags.filterNot { it.id == tg.id } })
                    }
                }
            }

            OutlinedTextField(
                value = title,
                onValueChange = { title = it; errorMsg = "" },
                label = { Text("Title") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = subtitle,
                onValueChange = { subtitle = it },
                label = { Text("Subtitle (optional)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            // Rich Formatting, Camera, Gallery & Voice Memo Toolbar
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = c.bgSurface,
                border = BorderStroke(1.dp, c.border),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 6.dp, vertical = 4.dp),
                ) {
                    TextButton(
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        onClick = { bodyText += "**bold**" },
                    ) { Text("B", color = c.textSecondary, fontWeight = FontWeight.Bold, fontSize = 13.sp) }

                    TextButton(
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        onClick = { bodyText += "*italic*" },
                    ) { Text("I", color = c.textSecondary, fontWeight = FontWeight.Medium, fontSize = 13.sp) }

                    TextButton(
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        onClick = { bodyText += if (bodyText.endsWith("\n") || bodyText.isEmpty()) "## " else "\n## " },
                    ) { ArkiveIcon(ArkiveIconKind.HEADING, size = 15.dp, tint = c.textSecondary) }

                    TextButton(
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        onClick = { bodyText += if (bodyText.endsWith("\n") || bodyText.isEmpty()) "- " else "\n- " },
                    ) { ArkiveIcon(ArkiveIconKind.LIST, size = 15.dp, tint = c.textSecondary) }

                    TextButton(
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        onClick = { bodyText += if (bodyText.endsWith("\n") || bodyText.isEmpty()) "- [ ] " else "\n- [ ] " },
                    ) { Text("[ ]", color = c.textSecondary, fontWeight = FontWeight.SemiBold, fontSize = 12.sp) }

                    TextButton(
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        onClick = { bodyText += if (bodyText.endsWith("\n") || bodyText.isEmpty()) "> " else "\n> " },
                    ) { ArkiveIcon(ArkiveIconKind.QUOTE, size = 15.dp, tint = c.textSecondary) }

                    TextButton(
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        onClick = { linkLabelInput = ""; linkUrlInput = ""; showLinkDialog = true },
                    ) { Text("Link", color = c.textSecondary, fontSize = 12.sp) }

                    TextButton(
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        onClick = {
                            wikiQuery = ""
                            showWikilinkDialog = true
                            scope.launch {
                                runCatching { vm.api.getLinkCandidates("") }.onSuccess { wikiResults = it.posts }
                            }
                        },
                    ) { Text("[[Entry]]", color = c.accent, fontSize = 12.sp, fontWeight = FontWeight.Medium) }

                    TextButton(
                        enabled = !uploadingMedia,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        onClick = {
                            photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                        },
                    ) {
                        ArkiveIcon(ArkiveIconKind.IMAGE, size = 15.dp, tint = c.accent)
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            if (uploadingMedia) "..." else "Photo",
                            color = c.accent,
                            fontSize = 12.sp,
                        )
                    }

                    TextButton(
                        enabled = !uploadingMedia,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        onClick = {
                            val imgFile = File(ctx.cacheDir, "cam-${System.currentTimeMillis()}.jpg")
                            val uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.fileprovider", imgFile)
                            pendingCameraUri = uri
                            cameraLauncher.launch(uri)
                        },
                    ) { Text("Camera", color = c.textSecondary, fontSize = 12.sp) }

                    TextButton(
                        enabled = !uploadingMedia && !recordingAudio,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        onClick = {
                            val granted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                            if (granted) startVoiceRecording() else micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        },
                    ) {
                        Text("Voice", color = c.accent, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                    }
                }
            }

            if (recordingAudio) {
                val mins = recordSeconds / 60
                val secs = recordSeconds % 60
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = c.danger.copy(alpha = 0.12f),
                    border = BorderStroke(1.dp, c.danger.copy(alpha = 0.5f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    ) {
                        Box(modifier = Modifier.size(8.dp).background(c.danger, CircleShape))
                        Text(
                            "Recording %d:%02d".format(mins, secs),
                            color = c.text,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.weight(1f),
                        )
                        TextButton(onClick = { stopAndUploadVoiceMemo(discard = true) }) {
                            Text("Cancel", color = c.textMuted, fontSize = 12.sp)
                        }
                        Button(
                            onClick = { stopAndUploadVoiceMemo(discard = false) },
                            colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                        ) { Text("Attach Memo", fontSize = 12.sp) }
                    }
                }
            }

            if (rawUploadedMediaTags.isNotEmpty()) {
                val imgCount = rawUploadedMediaTags.count { it.contains("<img", ignoreCase = true) }
                val audioCount = rawUploadedMediaTags.count { it.contains("<audio", ignoreCase = true) }
                Text(
                    buildList {
                        if (imgCount > 0) add("$imgCount photo(s)")
                        if (audioCount > 0) add("$audioCount voice memo(s)")
                    }.joinToString(" · ") + " attached",
                    color = c.textMuted,
                    fontSize = 12.sp,
                )
            }

            OutlinedTextField(
                value = bodyText,
                onValueChange = { bodyText = it },
                placeholder = { Text("Write your thoughts...") },
                minLines = 10,
                modifier = Modifier.fillMaxWidth(),
            )

            if (errorMsg.isNotBlank()) {
                Text(errorMsg, color = c.danger, fontSize = 13.sp)
            }
            Spacer(modifier = Modifier.height(12.dp))
        }

        // Action Bar
        Surface(
            color = c.bgSurface,
            border = BorderStroke(1.dp, c.border),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
            ) {
                OutlinedButton(
                    enabled = !saving,
                    onClick = { submit(isDraft = true) },
                    border = BorderStroke(1.dp, c.border),
                    modifier = Modifier.weight(1f).height(44.dp),
                ) { Text("Draft", color = c.text) }

                Button(
                    enabled = !saving,
                    onClick = { submit(isDraft = false) },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                    modifier = Modifier.weight(1.4f).height(44.dp),
                ) {
                    Text(
                        when {
                            saving -> "Saving..."
                            scheduledAtIso.isNotBlank() -> "Schedule Post"
                            editingPostId != null -> "Save Changes"
                            else -> "Post"
                        },
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
        }
    }

    if (showDatePicker) {
        ThemedDatePickerDialog(
            title = "Entry Date",
            initialDate = runCatching { LocalDate.parse(dateTag) }.getOrNull(),
            includeTime = false,
            disableFuture = true,
            onSelect = { d, _ -> dateTag = d.format(DateTimeFormatter.ISO_LOCAL_DATE) },
            onClear = { dateTag = "" },
            onDismiss = { showDatePicker = false },
        )
    }

    if (showSchedulePicker) {
        ThemedDatePickerDialog(
            title = "Schedule Publish",
            includeTime = true,
            disablePast = true,
            onSelect = { d, t ->
                scheduledAtIso = LocalDateTime.of(d, t).atZone(ZoneId.systemDefault()).toInstant().toString()
            },
            onClear = { scheduledAtIso = "" },
            onDismiss = { showSchedulePicker = false },
        )
    }

    if (showUnlockPicker) {
        ThemedDatePickerDialog(
            title = "Time-Lock (Future Me)",
            includeTime = true,
            disablePast = true,
            onSelect = { d, t ->
                unlockAtIso = LocalDateTime.of(d, t).atZone(ZoneId.systemDefault()).toInstant().toString()
            },
            onClear = { unlockAtIso = "" },
            onDismiss = { showUnlockPicker = false },
        )
    }

    if (showVanishCustomPicker) {
        ThemedDatePickerDialog(
            title = "Custom Vanish Time",
            includeTime = true,
            disablePast = true,
            onSelect = { d, t ->
                vanishAtIso = LocalDateTime.of(d, t).atZone(ZoneId.systemDefault()).toInstant().toString()
            },
            onClear = { vanishAtIso = "" },
            onDismiss = { showVanishCustomPicker = false },
        )
    }

    if (showLockDialog) {
        AlertDialog(
            onDismissRequest = { showLockDialog = false },
            containerColor = c.bgSurface,
            title = { Text("Encrypt entry with passphrase", color = c.text) },
            text = {
                OutlinedTextField(
                    value = lockInput,
                    onValueChange = { lockInput = it },
                    label = { Text("Passphrase") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            },
            confirmButton = {
                Button(
                    enabled = lockInput.isNotBlank(),
                    onClick = { passphrase = lockInput; lockInput = ""; showLockDialog = false },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                ) { Text("Set Lock") }
            },
            dismissButton = {
                TextButton(onClick = { showLockDialog = false }) { Text("Cancel", color = c.textMuted) }
            },
        )
    }

    if (showTagDialog) {
        AlertDialog(
            onDismissRequest = { showTagDialog = false },
            containerColor = c.bgSurface,
            title = { Text("Select Tags", color = c.text) },
            text = {
                if (state.tags.isEmpty()) {
                    Text("No tags yet. Create tags inside Settings -> Workspace.", color = c.textMuted)
                } else {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        state.tags.forEach { tag ->
                            val picked = selectedTags.any { it.id == tag.id }
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                border = BorderStroke(1.5.dp, if (picked) c.accent else c.border),
                                color = c.bgElevated,
                                modifier = Modifier.clickable {
                                    selectedTags = if (picked) selectedTags.filterNot { it.id == tag.id } else selectedTags + tag
                                },
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)) {
                                    TagPillView(tag = tag)
                                    if (picked) {
                                        Spacer(modifier = Modifier.width(6.dp))
                                        ArkiveIcon(ArkiveIconKind.CHECK, size = 12.dp, tint = c.accent)
                                    }
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showTagDialog = false }) { Text("Done", color = c.accent) }
            },
        )
    }

    if (showLinkDialog) {
        AlertDialog(
            onDismissRequest = { showLinkDialog = false },
            containerColor = c.bgSurface,
            title = { Text("Insert Link", color = c.text) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = linkLabelInput,
                        onValueChange = { linkLabelInput = it },
                        label = { Text("Display text (optional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = linkUrlInput,
                        onValueChange = { linkUrlInput = it },
                        label = { Text("https://...") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = linkUrlInput.isNotBlank(),
                    onClick = {
                        val rawUrl = linkUrlInput.trim()
                        val safeUrl = if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://") || rawUrl.startsWith("mailto:")) rawUrl else "https://$rawUrl"
                        val label = linkLabelInput.trim().ifBlank { safeUrl }
                        bodyText += "${if (bodyText.isEmpty() || bodyText.endsWith("\n") || bodyText.endsWith(" ")) "" else " "}[$label]($safeUrl) "
                        showLinkDialog = false
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                ) { Text("Insert") }
            },
            dismissButton = {
                TextButton(onClick = { showLinkDialog = false }) { Text("Cancel", color = c.textMuted) }
            },
        )
    }

    if (showWikilinkDialog) {
        AlertDialog(
            onDismissRequest = { showWikilinkDialog = false },
            containerColor = c.bgSurface,
            title = { Text("Link Another Entry", color = c.text) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = wikiQuery,
                        onValueChange = { q ->
                            wikiQuery = q
                            scope.launch {
                                runCatching { vm.api.getLinkCandidates(q) }.onSuccess { wikiResults = it.posts }
                            }
                        },
                        label = { Text("Search entry title...") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Column(
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier.fillMaxWidth().heightIn(max = 220.dp).verticalScroll(rememberScrollState()),
                    ) {
                        if (wikiResults.isEmpty()) {
                            Text("No matching entries.", color = c.textMuted, fontSize = 12.5.sp)
                        } else {
                            wikiResults.forEach { entry ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            val t = entry.title.trim().ifBlank { "Untitled" }.replace("|", "-")
                                            bodyText += "${if (bodyText.isEmpty() || bodyText.endsWith("\n") || bodyText.endsWith(" ")) "" else " "}[[$t|${entry.id}]] "
                                            showWikilinkDialog = false
                                        }
                                        .padding(vertical = 8.dp, horizontal = 6.dp),
                                ) {
                                    Text(entry.title.ifBlank { "Untitled" }, color = c.text, fontSize = 13.5.sp, modifier = Modifier.weight(1f))
                                    Text(formatDisplayDate(entry.dateTag ?: entry.createdAt), color = c.textMuted, fontSize = 11.sp)
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showWikilinkDialog = false }) { Text("Close", color = c.textMuted) }
            },
        )
    }
}
