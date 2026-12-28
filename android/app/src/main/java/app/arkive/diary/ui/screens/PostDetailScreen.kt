package app.arkive.diary.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import app.arkive.diary.BuildConfig
import app.arkive.diary.data.model.Post
import app.arkive.diary.security.PostCrypto
import app.arkive.diary.ui.ArkiveViewModel
import app.arkive.diary.ui.MainUiState
import app.arkive.diary.ui.components.ArkiveIcon
import app.arkive.diary.ui.components.ArkiveIconKind
import app.arkive.diary.ui.components.BadgePill
import app.arkive.diary.ui.components.IdenticonAvatar
import app.arkive.diary.ui.components.PassphraseUnlockDialog
import app.arkive.diary.ui.components.RichPostBodyView
import app.arkive.diary.ui.components.TagPillView
import app.arkive.diary.ui.components.formatDateTimeLocalFriendly
import app.arkive.diary.ui.components.formatDisplayDate
import app.arkive.diary.ui.theme.LocalArkiveColors
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private val REACTION_ITEMS = listOf(
    "heart" to "Love",
    "clap" to "Appreciate",
    "smile" to "Smile",
    "insight" to "Insightful",
    "bookmark" to "Save",
    "star" to "Notable",
    "dislike" to "Dislike",
)

@Composable
fun PostDetailPagerScreen(
    initialPostId: String,
    orderedIds: List<String>,
    state: MainUiState,
    vm: ArkiveViewModel,
    onBack: () -> Unit,
    onEdit: (postId: String, decryptedBody: String?, passphrase: String?) -> Unit,
    onOpenOtherPost: (postId: String) -> Unit,
) {
    val c = LocalArkiveColors.current
    val ids = remember(initialPostId, orderedIds) {
        if (initialPostId in orderedIds) orderedIds else listOf(initialPostId)
    }
    val initialIdx = ids.indexOf(initialPostId).coerceAtLeast(0)
    val pagerState = rememberPagerState(initialPage = initialIdx, pageCount = { ids.size })
    val decryptedMap = remember { mutableStateMapOf<String, String>() }
    val passMap = remember { mutableStateMapOf<String, String>() }

    HorizontalPager(
        state = pagerState,
        modifier = Modifier
            .fillMaxSize()
            .background(c.bg)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding(),
    ) { page ->
        val pid = ids[page]
        SinglePostDetailPage(
            postId = pid,
            pageLabel = if (ids.size > 1) "${page + 1} / ${ids.size}" else "",
            state = state,
            vm = vm,
            cachedPlaintext = decryptedMap[pid],
            onStoreDecrypted = { plain, pass ->
                decryptedMap[pid] = plain
                if (pass != null) passMap[pid] = pass
            },
            onBack = onBack,
            onEdit = { onEdit(pid, decryptedMap[pid], passMap[pid]) },
            onOpenOtherPost = onOpenOtherPost,
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SinglePostDetailPage(
    postId: String,
    pageLabel: String,
    state: MainUiState,
    vm: ArkiveViewModel,
    cachedPlaintext: String?,
    onStoreDecrypted: (String, String?) -> Unit,
    onBack: () -> Unit,
    onEdit: () -> Unit,
    onOpenOtherPost: (String) -> Unit,
) {
    val c = LocalArkiveColors.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()

    var post by remember(postId) { mutableStateOf<Post?>(null) }
    var loading by remember(postId) { mutableStateOf(true) }
    var errorMsg by remember(postId) { mutableStateOf("") }
    var showUnlockDialog by remember(postId) { mutableStateOf(false) }
    var unlockError by remember(postId) { mutableStateOf("") }
    var unlockBusy by remember(postId) { mutableStateOf(false) }
    var showMenu by remember(postId) { mutableStateOf(false) }
    var confirmDelete by remember(postId) { mutableStateOf(false) }
    var showEditorsDialog by remember(postId) { mutableStateOf(false) }
    var editorMembers by remember(postId) { mutableStateOf(listOf<app.arkive.diary.data.model.EditorCandidate>()) }
    var selectedEditors by remember(postId) { mutableStateOf(setOf<String>()) }
    var deleteVoteBusy by remember(postId) { mutableStateOf(false) }
    var lightboxUrl by remember(postId) { mutableStateOf("") }
    var commentText by remember(postId) { mutableStateOf("") }
    var commentBusy by remember(postId) { mutableStateOf(false) }

    fun reload() {
        scope.launch {
            loading = true
            errorMsg = ""
            try {
                post = vm.api.getPost(postId).post
            } catch (e: Exception) {
                errorMsg = e.message ?: "Post unavailable."
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(postId) { reload() }

    Column(modifier = Modifier.fillMaxSize()) {
        // Top Header
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
        ) {
            TextButton(onClick = onBack) {
                ArkiveIcon(ArkiveIconKind.BACK, size = 18.dp, tint = c.text)
            }
            if (pageLabel.isNotBlank()) {
                Text(pageLabel, color = c.textMuted, fontSize = 12.sp)
            }
            Spacer(modifier = Modifier.weight(1f))

            val p = post
            val isOwner = p != null && p.userId == state.user?.id
            val isSpaceOwner = p != null && p.spaceId != null && (p.spaceRole == "owner" || p.spaces?.userId == state.user?.id)
            val canEdit = p != null && (isOwner || p.canEdit) && !p.isTimeLocked
            if (canEdit) {
                TextButton(onClick = onEdit) {
                    ArkiveIcon(ArkiveIconKind.EDIT, size = 16.dp, tint = c.accent)
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Edit", color = c.accent, fontSize = 13.sp)
                }
            }
            if (p != null) {
                Box {
                    TextButton(onClick = { showMenu = true }) {
                        ArkiveIcon(ArkiveIconKind.MORE, size = 18.dp, tint = c.text)
                    }
                    DropdownMenu(
                        expanded = showMenu,
                        onDismissRequest = { showMenu = false },
                        modifier = Modifier.background(c.bgSurface),
                    ) {
                        DropdownMenuItem(
                            text = { Text("Copy link", color = c.text) },
                            onClick = {
                                showMenu = false
                                val url = if (p.spaces?.shareLink != null) {
                                    "${BuildConfig.API_ORIGIN}/shared/${p.spaces.shareLink}?post=${p.id}"
                                } else {
                                    "${BuildConfig.API_ORIGIN}/post/${p.id}"
                                }
                                val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                cm.setPrimaryClip(ClipData.newPlainText("arKive Link", url))
                                vm.showToast("Link copied.")
                            },
                        )
                        if (p.canManageEditors) {
                            DropdownMenuItem(
                                text = { Text("Manage Edit Access", color = c.text) },
                                onClick = {
                                    showMenu = false
                                    scope.launch {
                                        runCatching { vm.api.getPostEditors(p.id) }.onSuccess { res ->
                                            editorMembers = res.members
                                            selectedEditors = res.editorIds.toSet()
                                            showEditorsDialog = true
                                        }.onFailure { vm.showToast(it.message ?: "Unable to load access.", true) }
                                    }
                                },
                            )
                        }
                        if (isOwner) {
                            DropdownMenuItem(
                                text = { Text(if (p.isPinned) "Unpin" else "Pin", color = c.text) },
                                onClick = {
                                    showMenu = false
                                    scope.launch {
                                        runCatching { vm.api.updatePost(p.id, buildJsonObject { put("is_pinned", !p.isPinned) }) }
                                        reload()
                                        vm.refreshFeed()
                                    }
                                },
                            )
                            DropdownMenuItem(
                                text = { Text(if (p.isDraft) "Publish entry" else "Move to Drafts", color = c.text) },
                                onClick = {
                                    showMenu = false
                                    scope.launch {
                                        runCatching { vm.api.updatePost(p.id, buildJsonObject { put("is_draft", !p.isDraft) }) }
                                        reload()
                                        vm.refreshFeed()
                                    }
                                },
                            )
                        }
                        if (isOwner || canEdit || isSpaceOwner) {
                            DropdownMenuItem(
                                text = {
                                    Text(
                                        when {
                                            isSpaceOwner && !isOwner -> "Remove from Space"
                                            p.spaceId != null && !p.isDraft && !isSpaceOwner -> "Delete Post"
                                            else -> "Move to Trash"
                                        },
                                        color = c.danger,
                                    )
                                },
                                onClick = {
                                    showMenu = false
                                    confirmDelete = true
                                },
                            )
                        }
                    }
                }
            }
        }

        if (loading) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text("Loading entry...", color = c.textMuted)
            }
            return
        }

        val current = post
        if (current == null) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(errorMsg.ifBlank { "Entry unavailable" }, color = c.danger)
                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedButton(onClick = onBack) { Text("Back", color = c.text) }
                }
            }
            return
        }

        if (current.isTimeLocked) {
            Box(modifier = Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = c.bgSurface,
                    border = BorderStroke(1.dp, c.border),
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(28.dp)) {
                        ArkiveIcon(ArkiveIconKind.SEALED, size = 34.dp, tint = c.accent)
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(current.title, color = c.text, fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            "Time-locked letter sealed until ${formatDateTimeLocalFriendly(current.unlockAt)}",
                            color = c.textMuted,
                            fontSize = 13.5.sp,
                        )
                    }
                }
            }
            return
        }

        if (current.passphraseHash != null && cachedPlaintext == null) {
            Box(modifier = Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = c.bgSurface,
                    border = BorderStroke(1.dp, c.border),
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(28.dp)) {
                        ArkiveIcon(ArkiveIconKind.LOCK, size = 34.dp, tint = c.accent)
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(current.title, color = c.text, fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
                        Spacer(modifier = Modifier.height(8.dp))
                        Text("This entry is end-to-end encrypted.", color = c.textMuted, fontSize = 13.sp)
                        Spacer(modifier = Modifier.height(16.dp))
                        Button(
                            onClick = { showUnlockDialog = true },
                            colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                        ) { Text("Unlock Entry") }
                    }
                }
            }
        } else {
            val effectiveHtml = cachedPlaintext ?: current.body
            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp, vertical = 8.dp),
            ) {
                current.deleteRequest?.takeIf { it.status == "pending" }?.let { delReq ->
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = c.danger.copy(alpha = 0.12f),
                        border = BorderStroke(1.dp, c.danger.copy(alpha = 0.45f)),
                        modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp),
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                "Delete requested by @${delReq.requester?.username ?: "member"}",
                                color = c.text,
                                fontSize = 13.5.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                            Text(
                                "${delReq.approvedCount}/${delReq.requiredCount} accepted" +
                                    if (delReq.pendingUsers.isNotEmpty()) " · Waiting for ${delReq.pendingUsers.joinToString(", ") { "@${it.username}" }}" else "",
                                color = c.textSecondary,
                                fontSize = 12.sp,
                            )
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                if (delReq.canVote && delReq.myVote != "approve") {
                                    Button(
                                        enabled = !deleteVoteBusy,
                                        onClick = {
                                            scope.launch {
                                                deleteVoteBusy = true
                                                runCatching { vm.api.respondDeleteRequest(current.id, "approve") }.onSuccess { res ->
                                                    if (res.deleted) {
                                                        vm.showToast("Shared post moved to Trash.")
                                                        vm.refreshHomeAll()
                                                        onBack()
                                                    } else {
                                                        post = current.copy(deleteRequest = res.deleteRequest)
                                                        vm.showToast("Accepted delete request.")
                                                    }
                                                }
                                                deleteVoteBusy = false
                                            }
                                        },
                                        colors = ButtonDefaults.buttonColors(containerColor = c.danger, contentColor = Color.White),
                                    ) { Text("Accept Delete", fontSize = 12.sp) }
                                }
                                if (delReq.canVote) {
                                    OutlinedButton(
                                        enabled = !deleteVoteBusy,
                                        onClick = {
                                            scope.launch {
                                                deleteVoteBusy = true
                                                runCatching { vm.api.respondDeleteRequest(current.id, "reject") }.onSuccess {
                                                    post = current.copy(deleteRequest = null)
                                                    vm.showToast("Deletion declined.")
                                                }
                                                deleteVoteBusy = false
                                            }
                                        },
                                    ) { Text("Decline", color = c.text, fontSize = 12.sp) }
                                }
                                if (delReq.canCancel) {
                                    TextButton(
                                        enabled = !deleteVoteBusy,
                                        onClick = {
                                            scope.launch {
                                                deleteVoteBusy = true
                                                runCatching { vm.api.respondDeleteRequest(current.id, "cancel") }.onSuccess {
                                                    post = current.copy(deleteRequest = null)
                                                    vm.showToast("Request cancelled.")
                                                }
                                                deleteVoteBusy = false
                                            }
                                        },
                                    ) { Text("Cancel Request", color = c.textMuted, fontSize = 12.sp) }
                                }
                            }
                        }
                    }
                }

                Text(current.title, color = c.text, fontSize = 24.sp, fontWeight = FontWeight.SemiBold, lineHeight = 30.sp)
                if (current.subtitle.isNotBlank()) {
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(current.subtitle, color = c.textSecondary, fontSize = 15.sp, fontStyle = FontStyle.Italic)
                }

                Spacer(modifier = Modifier.height(12.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    current.postTags.mapNotNull { it.tags }.forEach { tag -> TagPillView(tag = tag) }
                    current.spaces?.let { BadgePill(it.name, c.bgElevated, c.textSecondary) }
                    if (current.userId != state.user?.id && current.author != null) {
                        BadgePill("by @${current.author.username}", c.bgElevated, c.textMuted)
                    }
                    if (current.editor != null && current.lastEditedBy != null && current.lastEditedBy != current.userId) {
                        BadgePill("edited by @${current.editor.username}", c.bgElevated, c.textMuted)
                    }
                    if (current.isDraft) BadgePill("Draft", c.bgElevated, c.textMuted)
                    if (current.isScheduled) BadgePill("Scheduled · ${formatDateTimeLocalFriendly(current.scheduledAt)}", c.accentDim, c.accent)
                    if (!current.vanishAt.isNullOrBlank()) BadgePill("Vanishes ${formatDisplayDate(current.vanishAt)}", c.bgElevated, c.danger)
                    Text(
                        formatDisplayDate(current.dateTag ?: current.publishedAt ?: current.createdAt),
                        color = c.textMuted,
                        fontSize = 12.sp,
                        modifier = Modifier.align(Alignment.CenterVertically),
                    )
                }

                Spacer(modifier = Modifier.height(18.dp))
                RichPostBodyView(
                    html = effectiveHtml,
                    apiClient = vm.api,
                    onImageClick = { lightboxUrl = it },
                )

                if (current.backlinks.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(24.dp))
                    Text("Referenced in", color = c.textSecondary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    Spacer(modifier = Modifier.height(8.dp))
                    current.backlinks.forEach { bl ->
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = c.bgSurface,
                            border = BorderStroke(1.dp, c.border),
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 3.dp)
                                .clickable { onOpenOtherPost(bl.id) },
                        ) {
                            Row(
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.padding(12.dp),
                            ) {
                                Text(bl.title.ifBlank { "Untitled" }, color = c.text, fontSize = 13.5.sp)
                                Text(formatDisplayDate(bl.dateTag ?: bl.createdAt), color = c.textMuted, fontSize = 12.sp)
                            }
                        }
                    }
                }

                if (current.canInteract && !current.isDraft) {
                    Spacer(modifier = Modifier.height(24.dp))
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        val map = current.reactions.associateBy { it.emoji }
                        REACTION_ITEMS.forEach { (key, label) ->
                            val item = map[key]
                            val mine = item?.mine == true
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = if (mine) c.accentDim else c.bgSurface,
                                border = BorderStroke(1.dp, if (mine) c.accent else c.border),
                                modifier = Modifier.clickable {
                                    scope.launch {
                                        runCatching { vm.api.toggleReaction(current.id, key) }.onSuccess { res ->
                                            post = current.copy(reactions = res.reactions)
                                        }
                                    }
                                },
                            ) {
                                Text(
                                    "$label${if ((item?.count ?: 0) > 0) " (${item!!.count})" else ""}",
                                    color = if (mine) c.accent else c.textSecondary,
                                    fontSize = 12.sp,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(16.dp))
                    Text("Replies (${current.comments.size})", color = c.textSecondary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    Spacer(modifier = Modifier.height(8.dp))

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = commentText,
                            onValueChange = { commentText = it },
                            placeholder = { Text("Write a reply...") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        Button(
                            enabled = !commentBusy && commentText.isNotBlank(),
                            onClick = {
                                scope.launch {
                                    commentBusy = true
                                    runCatching { vm.api.addComment(current.id, commentText.trim()) }.onSuccess { res ->
                                        res.comment?.let { added ->
                                            post = current.copy(comments = current.comments + added)
                                            commentText = ""
                                        }
                                    }
                                    commentBusy = false
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                        ) { Text("Send") }
                    }

                    Spacer(modifier = Modifier.height(10.dp))
                    current.comments.forEach { cm ->
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = c.bgSurface,
                            border = BorderStroke(1.dp, c.border),
                            modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.Top,
                                modifier = Modifier.padding(12.dp),
                            ) {
                                IdenticonAvatar(
                                    avatarUrl = cm.author?.avatarUrl,
                                    identiconSeed = cm.author?.id ?: cm.userId,
                                    apiClient = vm.api,
                                    size = 28.dp,
                                )
                                Spacer(modifier = Modifier.width(10.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("@${cm.author?.username ?: "member"}", color = c.textSecondary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                    Spacer(modifier = Modifier.height(2.dp))
                                    Text(cm.body, color = c.text, fontSize = 13.5.sp)
                                }
                                if (cm.userId == state.user?.id || current.userId == state.user?.id) {
                                    TextButton(onClick = {
                                        scope.launch {
                                            runCatching { vm.api.deleteComment(current.id, cm.id) }.onSuccess {
                                                post = current.copy(comments = current.comments.filterNot { it.id == cm.id })
                                            }
                                        }
                                    }) { Text("Del", color = c.danger, fontSize = 11.5.sp) }
                                }
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(48.dp))
            }
        }
    }

    if (showUnlockDialog && post != null) {
        PassphraseUnlockDialog(
            hasRecovery = post!!.hasRecovery,
            errorText = unlockError,
            busy = unlockBusy,
            onUnlockPassphrase = { pass ->
                unlockError = ""
                try {
                    val plain = PostCrypto.unlockPostBody(post!!.passphraseHash, post!!.encryptedBody, pass)
                    onStoreDecrypted(plain, pass)
                    showUnlockDialog = false
                } catch (e: Exception) {
                    unlockError = e.message ?: "Incorrect passphrase."
                }
            },
            onRecoverCredentials = { pw, code ->
                scope.launch {
                    unlockBusy = true
                    unlockError = ""
                    try {
                        val cekRes = vm.api.recoverPost(post!!.id, password = pw, recoveryCode = code)
                        val plain = PostCrypto.unlockPostBodyWithCek(post!!.encryptedBody, cekRes.cek)
                        onStoreDecrypted(plain, null)
                        showUnlockDialog = false
                    } catch (e: Exception) {
                        unlockError = e.message ?: "Recovery failed."
                    } finally {
                        unlockBusy = false
                    }
                }
            },
            onDismiss = { showUnlockDialog = false },
        )
    }

    if (confirmDelete && post != null) {
        val isPostOwner = post!!.userId == state.user?.id
        val isSpaceOwner = post!!.spaceId != null && (post!!.spaceRole == "owner" || post!!.spaces?.userId == state.user?.id)
        val requiresConsensus = post!!.spaceId != null && !post!!.isDraft && !isSpaceOwner
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            containerColor = c.bgSurface,
            title = {
                Text(
                    when {
                        isSpaceOwner && !isPostOwner -> "Remove from Space"
                        requiresConsensus -> "Delete Shared Post"
                        else -> "Move to Trash"
                    },
                    color = c.text,
                )
            },
            text = {
                Text(
                    when {
                        isSpaceOwner && !isPostOwner ->
                            "Remove \"${post!!.title}\" from your space immediately? The author keeps it privately."
                        requiresConsensus ->
                            "If other members belong to this space, a delete request will be sent and everyone must accept before deletion."
                        else ->
                            "Move \"${post!!.title}\" to Trash? You can restore it within 30 days."
                    },
                    color = c.textMuted,
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        confirmDelete = false
                        scope.launch {
                            runCatching { vm.api.deletePost(post!!.id, permanent = false) }.onSuccess { res ->
                                if (res.pendingApproval) {
                                    post = post!!.copy(deleteRequest = res.deleteRequest)
                                    vm.showToast("Delete request sent. Other members must accept.")
                                } else {
                                    vm.showToast(if (res.removedFromSpace) "Removed from space." else "Moved to Trash.")
                                    vm.refreshHomeAll()
                                    onBack()
                                }
                            }.onFailure { vm.showToast(it.message ?: "Unable to delete.", true) }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.danger, contentColor = Color.White),
                ) {
                    Text(
                        when {
                            isSpaceOwner && !isPostOwner -> "Remove Post"
                            requiresConsensus -> "Confirm Delete"
                            else -> "Move to Trash"
                        }
                    )
                }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Cancel", color = c.textMuted) } },
        )
    }

    if (showEditorsDialog && post != null) {
        AlertDialog(
            onDismissRequest = { showEditorsDialog = false },
            containerColor = c.bgSurface,
            title = { Text("Manage Edit Access", color = c.text) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Contributors already have edit permission. Tap members to grant or revoke edit access on this post.",
                        color = c.textMuted,
                        fontSize = 12.sp,
                    )
                    if (editorMembers.isEmpty()) {
                        Text("No other members in this space.", color = c.textMuted, fontSize = 12.5.sp)
                    } else {
                        editorMembers.forEach { m ->
                            val active = m.inherited || (m.id in selectedEditors)
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (active) c.accentDim else c.bgElevated,
                                border = BorderStroke(1.dp, if (active) c.accent else c.border),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable(enabled = !m.inherited) {
                                        selectedEditors = if (m.id in selectedEditors) {
                                            selectedEditors - m.id
                                        } else {
                                            selectedEditors + m.id
                                        }
                                    },
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                ) {
                                    Text("@${m.username}", color = c.text, fontWeight = FontWeight.Medium)
                                    Text(
                                        when {
                                            m.inherited -> "${m.spaceRole} (auto)"
                                            active -> "Can edit"
                                            else -> m.spaceRole
                                        },
                                        color = if (active) c.accent else c.textMuted,
                                        fontSize = 12.sp,
                                    )
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        scope.launch {
                            runCatching { vm.api.updatePostEditors(post!!.id, selectedEditors.toList()) }.onSuccess {
                                showEditorsDialog = false
                                reload()
                                vm.showToast("Edit access saved.")
                            }.onFailure { vm.showToast(it.message ?: "Failed to save.", true) }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                ) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showEditorsDialog = false }) { Text("Close", color = c.textMuted) } },
        )
    }

    if (lightboxUrl.isNotBlank()) {
        Dialog(onDismissRequest = { lightboxUrl = "" }) {
            var bmp by remember(lightboxUrl) { mutableStateOf<android.graphics.Bitmap?>(null) }
            LaunchedEffect(lightboxUrl) { bmp = vm.api.loadBitmap(lightboxUrl) }
            Surface(shape = RoundedCornerShape(14.dp), color = c.bgSurface) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(12.dp)) {
                    bmp?.let {
                        Image(bitmap = it.asImageBitmap(), contentDescription = "Preview", contentScale = ContentScale.Fit, modifier = Modifier.fillMaxWidth())
                    }
                    TextButton(onClick = { lightboxUrl = "" }) { Text("Close", color = c.accent) }
                }
            }
        }
    }
}
