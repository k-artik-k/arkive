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
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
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
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import app.arkive.diary.BuildConfig
import app.arkive.diary.data.model.GalleryPhoto
import app.arkive.diary.data.model.Space
import app.arkive.diary.ui.ArkiveViewModel
import app.arkive.diary.ui.MainUiState
import app.arkive.diary.ui.components.ArkiveIcon
import app.arkive.diary.ui.components.ArkiveIconKind
import app.arkive.diary.ui.components.BadgePill
import app.arkive.diary.ui.components.DEFAULT_SPACE_ICONS
import app.arkive.diary.ui.components.PostCardItem
import app.arkive.diary.ui.components.mapSpaceIconKind
import app.arkive.diary.ui.theme.LocalArkiveColors
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SpacesOverviewScreen(
    state: MainUiState,
    vm: ArkiveViewModel,
    onOpenSpace: (String) -> Unit,
) {
    val c = LocalArkiveColors.current
    val scope = rememberCoroutineScope()
    var showCreate by remember { mutableStateOf(false) }
    var newName by remember { mutableStateOf("") }
    var newIcon by remember { mutableStateOf("icon:notebook") }
    var createErr by remember { mutableStateOf("") }
    var creating by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { vm.refreshMeta() }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier.fillMaxSize().background(c.bg),
    ) {
        item {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Spaces", color = c.text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
                Button(
                    onClick = { showCreate = true },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                ) { Text("+ New Space", fontSize = 12.5.sp) }
            }
        }

        item {
            Text("Owned Spaces (${state.ownedSpaces.size})", color = c.textMuted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        }

        items(state.ownedSpaces, key = { it.id }) { sp ->
            SpaceRowCard(space = sp, onClick = { onOpenSpace(sp.id) })
        }

        if (state.sharedSpaces.isNotEmpty()) {
            item {
                Spacer(modifier = Modifier.height(6.dp))
                Text("Shared With You (${state.sharedSpaces.size})", color = c.textMuted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
            items(state.sharedSpaces, key = { it.id }) { sp ->
                SpaceRowCard(space = sp, onClick = { onOpenSpace(sp.id) })
            }
        }

        item { Spacer(modifier = Modifier.height(80.dp)) }
    }

    if (showCreate) {
        AlertDialog(
            onDismissRequest = { showCreate = false },
            containerColor = c.bgSurface,
            title = { Text("Create Space", color = c.text) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = newName,
                        onValueChange = { newName = it; createErr = "" },
                        label = { Text("Space name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Text("Icon", color = c.textSecondary, fontSize = 12.sp)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        DEFAULT_SPACE_ICONS.forEach { (key, label) ->
                            val picked = newIcon == key
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (picked) c.accentDim else c.bgElevated,
                                border = BorderStroke(1.dp, if (picked) c.accent else c.border),
                                modifier = Modifier.clickable { newIcon = key },
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)) {
                                    ArkiveIcon(mapSpaceIconKind(key), size = 14.dp, tint = if (picked) c.accent else c.text)
                                    Spacer(modifier = Modifier.width(5.dp))
                                    Text(label, color = c.text, fontSize = 12.sp)
                                }
                            }
                        }
                    }
                    if (createErr.isNotBlank()) Text(createErr, color = c.danger, fontSize = 12.sp)
                }
            },
            confirmButton = {
                Button(
                    enabled = !creating && newName.isNotBlank(),
                    onClick = {
                        scope.launch {
                            creating = true
                            try {
                                vm.api.createSpace(newName, newIcon)
                                newName = ""
                                showCreate = false
                                vm.refreshMeta()
                            } catch (e: Exception) {
                                createErr = e.message ?: "Failed to create space."
                            } finally {
                                creating = false
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                ) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreate = false }) { Text("Cancel", color = c.textMuted) } },
        )
    }
}

@Composable
private fun SpaceRowCard(space: Space, onClick: () -> Unit) {
    val c = LocalArkiveColors.current
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = c.bgSurface,
        border = BorderStroke(1.dp, c.border),
        modifier = Modifier.fillMaxWidth().clickable { onClick() },
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(14.dp)) {
            ArkiveIcon(mapSpaceIconKind(space.icon), size = 18.dp, tint = c.accent)
            Spacer(modifier = Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(space.name, color = c.text, fontSize = 15.5.sp, fontWeight = FontWeight.Medium)
                Text(
                    if (space.myRole == "owner") "Owner" else "Shared · ${space.myRole}",
                    color = c.textMuted,
                    fontSize = 12.sp,
                )
            }
            val badge = space.unreadCount + space.pendingDeleteCount
            if (badge > 0) {
                BadgePill("($badge)", c.accent, c.accentContrast)
            }
            Spacer(modifier = Modifier.width(6.dp))
            ArkiveIcon(ArkiveIconKind.CHEVRON_RIGHT, size = 16.dp, tint = c.textMuted)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SpaceDetailScreen(
    spaceId: String,
    state: MainUiState,
    vm: ArkiveViewModel,
    onBack: () -> Unit,
    onOpenSettings: (String) -> Unit,
    onCreateInSpace: (spaceId: String, date: String?) -> Unit,
    onOpenPost: (String, List<String>) -> Unit,
) {
    val c = LocalArkiveColors.current
    val scope = rememberCoroutineScope()
    val sp = state.activeSpace

    LaunchedEffect(spaceId) { vm.openSpace(spaceId) }

    val showCalendarTab = sp != null && sp.isShared && sp.hasDatedPosts && sp.showCalendar
    val tabs = remember(showCalendarTab) {
        if (showCalendarTab) listOf("Posts", "Gallery", "Calendar") else listOf("Posts", "Gallery")
    }
    val pagerState = rememberPagerState(pageCount = { tabs.size })
    var lightboxPhoto by remember { mutableStateOf<GalleryPhoto?>(null) }

    val isSpaceOwner = sp?.userId == state.user?.id
    val canWrite = isSpaceOwner || sp?.myRole == "contributor"

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(c.bg)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
        ) {
            TextButton(onClick = onBack) { ArkiveIcon(ArkiveIconKind.BACK, size = 18.dp, tint = c.text) }
            Column(modifier = Modifier.weight(1f)) {
                Text(sp?.name ?: "Space", color = c.text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                if (sp != null) {
                    Text(
                        if (sp.userId == state.user?.id) "Owner" else "Shared · ${sp.myRole}",
                        color = c.textMuted,
                        fontSize = 12.sp,
                    )
                }
            }
            if (sp != null) {
                OutlinedButton(
                    onClick = { onOpenSettings(sp.id) },
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                    border = BorderStroke(1.dp, c.border),
                ) { Text("Settings", color = c.text, fontSize = 12.sp) }
            }
            if (canWrite && sp != null) {
                Spacer(modifier = Modifier.width(6.dp))
                Button(
                    onClick = { onCreateInSpace(sp.id, null) },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                ) { Text("+ New", fontSize = 12.sp) }
            }
        }

        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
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
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
                    )
                }
            }
        }

        HorizontalPager(state = pagerState, modifier = Modifier.fillMaxSize()) { page ->
            when (tabs[page]) {
                "Posts" -> {
                    val orderedIds = remember(state.spacePinned, state.spacePosts) {
                        (state.spacePinned + state.spacePosts).map { it.id }.distinct()
                    }
                    PullToRefreshBox(
                        isRefreshing = state.spaceLoading,
                        onRefresh = { vm.openSpace(spaceId) },
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        LazyColumn(
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.fillMaxSize(),
                        ) {
                            items(state.spacePendingDeleteRequests, key = { "del-${it.id}" }) { delReq ->
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = c.danger.copy(alpha = 0.12f),
                                    border = BorderStroke(1.dp, c.danger.copy(alpha = 0.45f)),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text("Delete requested: ${delReq.postTitle}", color = c.text, fontWeight = FontWeight.SemiBold, fontSize = 13.5.sp)
                                        Text(
                                            "By @${delReq.requester?.username ?: "member"} · ${delReq.approvedCount}/${delReq.requiredCount} accepted",
                                            color = c.textSecondary,
                                            fontSize = 12.sp,
                                        )
                                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            OutlinedButton(onClick = { onOpenPost(delReq.postId, orderedIds) }) {
                                                Text("Open", color = c.text, fontSize = 12.sp)
                                            }
                                            if (delReq.canVote && delReq.myVote != "approve") {
                                                Button(
                                                    onClick = {
                                                        scope.launch {
                                                            runCatching { vm.api.respondDeleteRequest(delReq.postId, "approve") }.onSuccess {
                                                                vm.openSpace(spaceId)
                                                                vm.showToast(if (it.deleted) "Shared post deleted." else "Accepted delete request.")
                                                            }
                                                        }
                                                    },
                                                    colors = ButtonDefaults.buttonColors(containerColor = c.danger, contentColor = Color.White),
                                                ) { Text("Accept", fontSize = 12.sp) }
                                            }
                                            if (delReq.canVote) {
                                                OutlinedButton(onClick = {
                                                    scope.launch {
                                                        runCatching { vm.api.respondDeleteRequest(delReq.postId, "reject") }.onSuccess {
                                                            vm.openSpace(spaceId)
                                                            vm.showToast("Deletion declined.")
                                                        }
                                                    }
                                                }) { Text("Decline", color = c.text, fontSize = 12.sp) }
                                            }
                                        }
                                    }
                                }
                            }
                            items(state.spacePinned + state.spacePosts, key = { it.id }) { post ->
                                PostCardItem(
                                    post = post,
                                    canManage = isSpaceOwner || post.userId == state.user?.id || (canWrite && post.passphraseHash == null && !post.isTimeLocked),
                                    showAuthor = post.userId != state.user?.id,
                                    onOpen = { onOpenPost(post.id, orderedIds) },
                                    onTogglePin = { vm.togglePin(post) },
                                    onMoveToTrash = { vm.movePostToTrash(post) },
                                )
                            }
                            if (state.spaceHasMore) {
                                item {
                                    OutlinedButton(
                                        onClick = { vm.loadMoreSpacePosts(spaceId) },
                                        modifier = Modifier.fillMaxWidth(),
                                    ) { Text("Load more", color = c.textSecondary) }
                                }
                            }
                            item { Spacer(modifier = Modifier.height(48.dp)) }
                        }
                    }
                }

                "Gallery" -> {
                    if (state.spaceGallery.isEmpty()) {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Text("No photos in this space yet.", color = c.textMuted)
                        }
                    } else {
                        LazyVerticalGrid(
                            columns = GridCells.Fixed(3),
                            contentPadding = PaddingValues(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.fillMaxSize(),
                        ) {
                            items(state.spaceGallery, key = { "${it.postId}:${it.src}" }) { photo ->
                                var bmp by remember(photo.src) { mutableStateOf<android.graphics.Bitmap?>(null) }
                                LaunchedEffect(photo.src) { bmp = vm.api.loadBitmap(photo.src) }
                                Box(
                                    modifier = Modifier
                                        .aspectRatio(1f)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(c.bgSurface)
                                        .clickable { lightboxPhoto = photo },
                                ) {
                                    bmp?.let {
                                        Image(bitmap = it.asImageBitmap(), contentDescription = photo.title, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                                    }
                                }
                            }
                        }
                    }
                }

                "Calendar" -> {
                    CalendarSharedGridScreen(
                        title = null,
                        year = state.spaceCalYear,
                        years = state.spaceCalYears,
                        activeYears = state.spaceCalActiveYears,
                        posts = state.spaceCalPosts,
                        stats = state.spaceCalStats,
                        includeAll = false,
                        showIncludeAllToggle = false,
                        loading = state.spaceLoading,
                        canCreate = canWrite,
                        onChangeYear = { vm.loadSpaceCalendarYear(spaceId, it) },
                        onToggleIncludeAll = {},
                        onRefresh = { vm.loadSpaceCalendarYear(spaceId, state.spaceCalYear) },
                        onOpenPost = { pid -> onOpenPost(pid, listOf(pid)) },
                        onWriteForDate = { d -> onCreateInSpace(spaceId, d) },
                    )
                }
            }
        }
    }

    lightboxPhoto?.let { photo ->
        Dialog(onDismissRequest = { lightboxPhoto = null }) {
            var bmp by remember(photo.src) { mutableStateOf<android.graphics.Bitmap?>(null) }
            LaunchedEffect(photo.src) { bmp = vm.api.loadBitmap(photo.src) }
            Surface(shape = RoundedCornerShape(14.dp), color = c.bgSurface) {
                Column(modifier = Modifier.padding(14.dp)) {
                    bmp?.let { Image(bitmap = it.asImageBitmap(), contentDescription = photo.title, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxWidth()) }
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(photo.title, color = c.text, fontWeight = FontWeight.Medium)
                    Row(horizontalArrangement = Arrangement.End, modifier = Modifier.fillMaxWidth()) {
                        TextButton(onClick = {
                            lightboxPhoto = null
                            onOpenPost(photo.postId, listOf(photo.postId))
                        }) { Text("Open entry", color = c.accent) }
                        TextButton(onClick = { lightboxPhoto = null }) { Text("Close", color = c.textMuted) }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SpaceSettingsScreen(
    spaceId: String,
    state: MainUiState,
    vm: ArkiveViewModel,
    onBack: () -> Unit,
    onLeftOrDeleted: () -> Unit,
) {
    val c = LocalArkiveColors.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val sp = state.activeSpace
    val isOwner = sp?.userId == state.user?.id

    var name by remember(sp?.id) { mutableStateOf(sp?.name ?: "") }
    var icon by remember(sp?.id) { mutableStateOf(sp?.icon?.ifBlank { "icon:notebook" } ?: "icon:notebook") }
    var showInMenu by remember(sp?.id) { mutableStateOf(sp?.showInMenu ?: true) }
    var showCalendar by remember(sp?.id) { mutableStateOf(sp?.showCalendar ?: true) }
    var hiddenPref by remember(sp?.id) { mutableStateOf(sp?.hidden ?: false) }
    var mutedPref by remember(sp?.id) { mutableStateOf(sp?.muted ?: false) }
    var inviteUsername by remember { mutableStateOf("") }
    var inviteRole by remember { mutableStateOf("reader") }
    var msg by remember { mutableStateOf("") }

    LaunchedEffect(spaceId) {
        if (sp == null || sp.id != spaceId) vm.openSpace(spaceId)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(c.bg)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding(),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(12.dp)) {
            TextButton(onClick = onBack) { ArkiveIcon(ArkiveIconKind.BACK, size = 18.dp, tint = c.text) }
            Text("Space Settings", color = c.text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
        }

        Column(
            verticalArrangement = Arrangement.spacedBy(14.dp),
            modifier = Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp),
        ) {
            if (sp == null) {
                Text("Loading...", color = c.textMuted)
            } else if (isOwner) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Space name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Text("Icon", color = c.textSecondary, fontSize = 12.sp)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    DEFAULT_SPACE_ICONS.forEach { (key, label) ->
                        val picked = icon == key
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = if (picked) c.accentDim else c.bgSurface,
                            border = BorderStroke(1.dp, if (picked) c.accent else c.border),
                            modifier = Modifier.clickable { icon = key },
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)) {
                                ArkiveIcon(mapSpaceIconKind(key), size = 14.dp, tint = if (picked) c.accent else c.text)
                                Spacer(modifier = Modifier.width(5.dp))
                                Text(label, color = c.text, fontSize = 12.sp)
                            }
                        }
                    }
                }

                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Show in drawer menu", color = c.text)
                    Switch(checked = showInMenu, onCheckedChange = { showInMenu = it })
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Show Calendar for shared members", color = c.text)
                    Switch(checked = showCalendar, onCheckedChange = { showCalendar = it })
                }

                Button(
                    onClick = {
                        scope.launch {
                            runCatching {
                                vm.api.updateSpace(sp.id, name, icon, sp.tagId, showInMenu, showCalendar)
                            }.onSuccess {
                                vm.openSpace(sp.id)
                                vm.showToast("Space updated.")
                            }.onFailure { msg = it.message ?: "Save failed." }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Save Space") }

                // Share link
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = {
                            val link = "${BuildConfig.API_ORIGIN}/shared/${sp.shareLink}"
                            val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                            cm.setPrimaryClip(ClipData.newPlainText("Space Link", link))
                            vm.showToast("Share link copied.")
                        },
                        modifier = Modifier.weight(1f),
                    ) { Text("Copy link", color = c.text) }
                    OutlinedButton(
                        onClick = {
                            scope.launch {
                                runCatching { vm.api.regenerateSpaceLink(sp.id) }.onSuccess {
                                    vm.openSpace(sp.id)
                                    vm.showToast("New link generated.")
                                }
                            }
                        },
                        modifier = Modifier.weight(1f),
                    ) { Text("New link", color = c.text) }
                }

                // Members
                Text("Shared Members", color = c.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = inviteUsername,
                        onValueChange = { inviteUsername = it },
                        label = { Text("Username") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedButton(onClick = {
                        inviteRole = if (inviteRole == "reader") "contributor" else "reader"
                    }) { Text(inviteRole, color = c.text, fontSize = 12.sp) }
                    Button(
                        enabled = inviteUsername.isNotBlank(),
                        onClick = {
                            scope.launch {
                                runCatching { vm.api.addSpaceMember(sp.id, inviteUsername, inviteRole) }
                                    .onSuccess {
                                        inviteUsername = ""
                                        vm.openSpace(sp.id)
                                    }.onFailure { msg = it.message ?: "Failed to add member." }
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                    ) { Text("Add") }
                }

                state.spaceMembers.forEach { m ->
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = c.bgSurface,
                        border = BorderStroke(1.dp, c.border),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(12.dp)) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("@${m.memberUsername}", color = c.text, fontWeight = FontWeight.Medium)
                                Text(m.role, color = c.textMuted, fontSize = 12.sp)
                            }
                            TextButton(onClick = {
                                val nextRole = if (m.role == "reader") "contributor" else "reader"
                                scope.launch {
                                    runCatching { vm.api.updateSpaceMemberRole(sp.id, m.memberUsername, nextRole) }
                                        .onSuccess { vm.openSpace(sp.id) }
                                }
                            }) { Text("Switch role", color = c.accent, fontSize = 12.sp) }
                            TextButton(onClick = {
                                scope.launch {
                                    runCatching { vm.api.removeSpaceMember(sp.id, m.memberUsername) }
                                        .onSuccess { vm.openSpace(sp.id) }
                                }
                            }) { Text("Remove", color = c.danger, fontSize = 12.sp) }
                            TextButton(onClick = {
                                vm.blockUser(m.memberUsername)
                            }) { Text("Block", color = c.danger, fontSize = 12.sp) }
                        }
                    }
                }

                Button(
                    onClick = {
                        scope.launch {
                            runCatching { vm.api.deleteSpace(sp.id) }.onSuccess {
                                vm.refreshMeta()
                                onLeftOrDeleted()
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.danger, contentColor = Color.White),
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Delete Space") }
            } else {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Hide from my sidebar", color = c.text)
                    Switch(checked = hiddenPref, onCheckedChange = {
                        hiddenPref = it
                        scope.launch { vm.api.updateSpacePreferences(sp.id, hidden = it); vm.refreshMeta() }
                    })
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Mute unread badge", color = c.text)
                    Switch(checked = mutedPref, onCheckedChange = {
                        mutedPref = it
                        scope.launch { vm.api.updateSpacePreferences(sp.id, muted = it); vm.refreshMeta() }
                    })
                }
                Button(
                    onClick = {
                        scope.launch {
                            runCatching { vm.api.leaveSpace(sp.id) }.onSuccess {
                                vm.refreshMeta()
                                onLeftOrDeleted()
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.danger, contentColor = Color.White),
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Leave Space") }
            }

            if (msg.isNotBlank()) Text(msg, color = c.danger, fontSize = 13.sp)
        }
    }
}
