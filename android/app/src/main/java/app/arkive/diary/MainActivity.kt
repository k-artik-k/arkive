package app.arkive.diary

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.core.content.IntentCompat
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Snackbar
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import app.arkive.diary.ui.ArkiveViewModel
import app.arkive.diary.ui.MainUiState
import app.arkive.diary.ui.components.ArkiveIcon
import app.arkive.diary.ui.components.ArkiveIconKind
import app.arkive.diary.ui.components.BadgePill
import app.arkive.diary.ui.components.BookStackLogo
import app.arkive.diary.ui.components.IdenticonAvatar
import app.arkive.diary.ui.components.StartupBookSplash
import app.arkive.diary.ui.components.VanishReviewDialog
import app.arkive.diary.ui.components.mapSpaceIconKind
import app.arkive.diary.ui.screens.AppLockScreen
import app.arkive.diary.ui.screens.AuthFlowScreen
import app.arkive.diary.ui.screens.ComposerScreen
import app.arkive.diary.ui.screens.HomeScreen
import app.arkive.diary.ui.screens.PersonalCalendarScreen
import app.arkive.diary.ui.screens.PostDetailPagerScreen
import app.arkive.diary.ui.screens.SettingsScreen
import app.arkive.diary.ui.screens.SpaceDetailScreen
import app.arkive.diary.ui.screens.SpaceSettingsScreen
import app.arkive.diary.ui.screens.SpacesOverviewScreen
import app.arkive.diary.ui.theme.ArkiveTheme
import app.arkive.diary.ui.theme.LocalArkiveColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

sealed class AppRoute {
    data object Home : AppRoute()
    data object Calendar : AppRoute()
    data object Spaces : AppRoute()
    data class SpaceDetail(val spaceId: String) : AppRoute()
    data class SpaceSettings(val spaceId: String) : AppRoute()
    data object Settings : AppRoute()
    data class PostDetail(val postId: String, val orderedIds: List<String>) : AppRoute()
    data class Composer(
        val postId: String? = null,
        val spaceId: String? = null,
        val dateTag: String? = null,
        val decryptedBody: String? = null,
        val passphrase: String? = null,
        val initialTitle: String? = null,
        val initialBody: String? = null,
        val sharedImageUris: List<String> = emptyList(),
    ) : AppRoute()
}

class MainActivity : AppCompatActivity() {

    private val vm: ArkiveViewModel by viewModels()
    private var backgroundedAtMs: Long = 0L
    private var pendingDeepRoute = mutableStateOf<AppRoute?>(null)
    private var pendingQuickNote = mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        handleIntentDeepLink(intent)

        setContent {
            val state by vm.state.collectAsState()
            var showBookSplash by remember { mutableStateOf(true) }

            ArkiveTheme(
                themeId = state.themeId,
                accentHex = state.accentHex,
                readingFont = state.readingFont,
            ) {
                val c = LocalArkiveColors.current
                val view = LocalView.current
                LaunchedEffect(c.isLight) {
                    val controller = WindowCompat.getInsetsController(window, view)
                    controller.isAppearanceLightStatusBars = c.isLight
                    controller.isAppearanceLightNavigationBars = c.isLight
                }

                Box(modifier = Modifier.fillMaxSize().background(c.bg)) {
                    when {
                        state.initializing -> {
                            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                BookStackLogo(size = 42.dp)
                            }
                        }
                        state.user == null -> {
                            AuthFlowScreen(vm = vm)
                        }
                        state.appLocked && state.profile != null -> {
                            AppLockScreen(
                                username = state.profile!!.username,
                                hasPin = state.profile!!.hasAppPin,
                                biometricEnabled = state.biometricEnabled,
                                vm = vm,
                            )
                        }
                        else -> {
                            ArkiveMainApp(
                                state = state,
                                vm = vm,
                                pendingRoute = pendingDeepRoute.value,
                                onConsumePendingRoute = { pendingDeepRoute.value = null },
                                pendingQuickNote = pendingQuickNote.value,
                                onConsumeQuickNote = { pendingQuickNote.value = false },
                            )
                        }
                    }

                    if (showBookSplash) {
                        StartupBookSplash { showBookSplash = false }
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntentDeepLink(intent)
    }

    override fun onStop() {
        super.onStop()
        backgroundedAtMs = System.currentTimeMillis()
    }

    override fun onStart() {
        super.onStart()
        val mins = vm.state.value.profile?.preferences?.autoLockMinutes ?: 0
        if (mins > 0 && backgroundedAtMs > 0L) {
            if (System.currentTimeMillis() - backgroundedAtMs >= mins * 60_000L) {
                vm.lockApp()
            }
        }
        backgroundedAtMs = 0L
    }

    private fun handleIntentDeepLink(intent: Intent?) {
        val action = intent?.action
        if (action == Intent.ACTION_SEND) {
            val sharedSubject = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.trim().orEmpty()
            val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim().orEmpty()
            val streamUri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
            val imgs = listOfNotNull(streamUri?.toString())
            if (sharedSubject.isNotBlank() || sharedText.isNotBlank() || imgs.isNotEmpty()) {
                pendingDeepRoute.value = AppRoute.Composer(
                    initialTitle = sharedSubject.ifBlank { null },
                    initialBody = sharedText.ifBlank { null },
                    sharedImageUris = imgs,
                )
            }
            return
        }
        if (action == Intent.ACTION_SEND_MULTIPLE) {
            val sharedSubject = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.trim().orEmpty()
            val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim().orEmpty()
            val uris = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
                ?.take(10)
                ?.map { it.toString() }
                .orEmpty()
            if (sharedSubject.isNotBlank() || sharedText.isNotBlank() || uris.isNotEmpty()) {
                pendingDeepRoute.value = AppRoute.Composer(
                    initialTitle = sharedSubject.ifBlank { null },
                    initialBody = sharedText.ifBlank { null },
                    sharedImageUris = uris,
                )
            }
            return
        }

        val data = intent?.data ?: return
        if (data.scheme != "arkive") return
        when (data.host) {
            "auth-callback" -> {
                val err = data.getQueryParameter("error")
                val token = data.getQueryParameter("token")
                if (!err.isNullOrBlank()) {
                    vm.showToast(err, true)
                } else if (!token.isNullOrBlank()) {
                    vm.handleIncomingAuthToken(token)
                }
            }
            "open" -> {
                val to = data.getQueryParameter("to") ?: "/"
                val postId = if (to.startsWith("/post/")) {
                    to.removePrefix("/post/").substringBefore("?").trim()
                } else {
                    ""
                }
                pendingQuickNote.value = to.contains("quick=1")
                pendingDeepRoute.value = when {
                    postId.isNotEmpty() -> AppRoute.PostDetail(postId, listOf(postId))
                    to.startsWith("/create") -> AppRoute.Composer()
                    to.startsWith("/calendar") -> AppRoute.Calendar
                    to.startsWith("/spaces") -> AppRoute.Spaces
                    else -> AppRoute.Home
                }
            }
        }
    }
}

@Composable
private fun ArkiveMainApp(
    state: MainUiState,
    vm: ArkiveViewModel,
    pendingRoute: AppRoute?,
    onConsumePendingRoute: () -> Unit,
    pendingQuickNote: Boolean,
    onConsumeQuickNote: () -> Unit,
) {
    val c = LocalArkiveColors.current
    val scope = rememberCoroutineScope()
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    var stack by remember { mutableStateOf<List<AppRoute>>(listOf(AppRoute.Home)) }
    val currentRoute = stack.lastOrNull() ?: AppRoute.Home
    var showQuickNoteDialog by remember { mutableStateOf(false) }

    fun navigate(route: AppRoute, clearStack: Boolean = false) {
        stack = if (clearStack) listOf(route) else stack + route
    }

    fun popBack() {
        if (stack.size > 1) stack = stack.dropLast(1)
    }

    LaunchedEffect(pendingRoute) {
        if (pendingRoute != null) {
            navigate(pendingRoute, clearStack = pendingRoute is AppRoute.Home)
            onConsumePendingRoute()
        }
    }

    LaunchedEffect(pendingQuickNote) {
        if (pendingQuickNote) {
            showQuickNoteDialog = true
            onConsumeQuickNote()
        }
    }

    LaunchedEffect(state.toast) {
        if (state.toast.isNotBlank()) {
            delay(2800)
            vm.clearToast()
        }
    }

    BackHandler(enabled = drawerState.isOpen || stack.size > 1) {
        if (drawerState.isOpen) {
            scope.launch { drawerState.close() }
        } else {
            popBack()
        }
    }

    val isFullScreenRoute = currentRoute is AppRoute.Composer ||
        currentRoute is AppRoute.PostDetail ||
        currentRoute is AppRoute.SpaceDetail ||
        currentRoute is AppRoute.SpaceSettings

    ModalNavigationDrawer(
        drawerState = drawerState,
        gesturesEnabled = !isFullScreenRoute,
        drawerContent = {
            ModalDrawerSheet(
                drawerContainerColor = c.bgSurface,
                modifier = Modifier.width(292.dp),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxHeight()
                        .statusBarsPadding()
                        .navigationBarsPadding()
                        .verticalScroll(rememberScrollState())
                        .padding(16.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 8.dp)) {
                        BookStackLogo(size = 28.dp)
                        Spacer(modifier = Modifier.width(10.dp))
                        Text("arKive", color = c.text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
                    }

                    Spacer(modifier = Modifier.height(12.dp))
                    Text("PERSONAL DIARY", color = c.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                    Spacer(modifier = Modifier.height(6.dp))

                    DrawerNavItem(
                        label = "Entries",
                        icon = ArkiveIconKind.HOME,
                        selected = currentRoute is AppRoute.Home,
                        onClick = {
                            navigate(AppRoute.Home, clearStack = true)
                            scope.launch { drawerState.close() }
                        },
                    )
                    DrawerNavItem(
                        label = "Calendar",
                        icon = ArkiveIconKind.CALENDAR,
                        selected = currentRoute is AppRoute.Calendar,
                        onClick = {
                            navigate(AppRoute.Calendar, clearStack = true)
                            scope.launch { drawerState.close() }
                        },
                    )
                    DrawerNavItem(
                        label = "Spaces",
                        icon = ArkiveIconKind.FOLDER,
                        selected = currentRoute is AppRoute.Spaces,
                        onClick = {
                            navigate(AppRoute.Spaces, clearStack = true)
                            scope.launch { drawerState.close() }
                        },
                    )

                    val visibleSpaces = state.ownedSpaces.filter { it.showInMenu } + state.sharedSpaces.filter { !it.hidden }
                    if (visibleSpaces.isNotEmpty()) {
                        Spacer(modifier = Modifier.height(14.dp))
                        HorizontalDivider(color = c.border)
                        Spacer(modifier = Modifier.height(12.dp))
                        Text("SPACES", color = c.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                        Spacer(modifier = Modifier.height(6.dp))
                        visibleSpaces.forEach { sp ->
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        navigate(AppRoute.SpaceDetail(sp.id))
                                        scope.launch { drawerState.close() }
                                    }
                                    .padding(horizontal = 10.dp, vertical = 9.dp),
                            ) {
                                ArkiveIcon(mapSpaceIconKind(sp.icon), size = 15.dp, tint = c.textSecondary)
                                Spacer(modifier = Modifier.width(10.dp))
                                Text(sp.name, color = c.text, fontSize = 14.sp, modifier = Modifier.weight(1f))
                                val pendingBadge = sp.unreadCount + sp.pendingDeleteCount
                                if (pendingBadge > 0) {
                                    BadgePill("($pendingBadge)", c.accent, c.accentContrast)
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.weight(1f))
                    HorizontalDivider(color = c.border)
                    Spacer(modifier = Modifier.height(10.dp))

                    state.profile?.let { prof ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    navigate(AppRoute.Settings, clearStack = true)
                                    scope.launch { drawerState.close() }
                                }
                                .padding(vertical = 8.dp),
                        ) {
                            IdenticonAvatar(
                                avatarUrl = prof.avatarUrl,
                                identiconSeed = prof.id,
                                apiClient = vm.api,
                                size = 34.dp,
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text("@${prof.username}", color = c.text, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                                Text("Settings & Vault", color = c.textMuted, fontSize = 11.5.sp)
                            }
                            ArkiveIcon(ArkiveIconKind.SETTINGS, size = 16.dp, tint = c.textMuted)
                        }
                    }
                }
            }
        },
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            when (val route = currentRoute) {
                is AppRoute.Composer -> {
                    ComposerScreen(
                        state = state,
                        vm = vm,
                        editingPostId = route.postId,
                        initialSpaceId = route.spaceId,
                        initialDateTag = route.dateTag,
                        unlockedExistingBody = route.decryptedBody,
                        unlockedExistingPassphrase = route.passphrase,
                        initialSharedTitle = route.initialTitle,
                        initialSharedBody = route.initialBody,
                        sharedImageUris = route.sharedImageUris,
                        onBack = { popBack() },
                        onSaved = { savedSpace ->
                            if (savedSpace != null && stack.any { it is AppRoute.SpaceDetail }) {
                                vm.openSpace(savedSpace)
                            }
                            popBack()
                        },
                    )
                }

                is AppRoute.PostDetail -> {
                    PostDetailPagerScreen(
                        initialPostId = route.postId,
                        orderedIds = route.orderedIds,
                        state = state,
                        vm = vm,
                        onBack = { popBack() },
                        onEdit = { pid, decBody, pass ->
                            navigate(AppRoute.Composer(postId = pid, decryptedBody = decBody, passphrase = pass))
                        },
                        onOpenOtherPost = { pid -> navigate(AppRoute.PostDetail(pid, listOf(pid))) },
                    )
                }

                is AppRoute.SpaceDetail -> {
                    SpaceDetailScreen(
                        spaceId = route.spaceId,
                        state = state,
                        vm = vm,
                        onBack = { popBack() },
                        onOpenSettings = { sid -> navigate(AppRoute.SpaceSettings(sid)) },
                        onCreateInSpace = { sid, d -> navigate(AppRoute.Composer(spaceId = sid, dateTag = d)) },
                        onOpenPost = { pid, ids -> navigate(AppRoute.PostDetail(pid, ids)) },
                    )
                }

                is AppRoute.SpaceSettings -> {
                    SpaceSettingsScreen(
                        spaceId = route.spaceId,
                        state = state,
                        vm = vm,
                        onBack = { popBack() },
                        onLeftOrDeleted = { navigate(AppRoute.Spaces, clearStack = true) },
                    )
                }

                else -> {
                    Scaffold(
                        containerColor = c.bg,
                        contentWindowInsets = WindowInsets(0, 0, 0, 0),
                        topBar = {
                            Surface(color = c.bg, border = BorderStroke(0.dp, c.bg)) {
                                Column(modifier = Modifier.statusBarsPadding()) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(54.dp)
                                            .padding(horizontal = 12.dp),
                                    ) {
                                        Surface(
                                            shape = CircleShape,
                                            color = c.bgSurface,
                                            border = BorderStroke(1.dp, c.border),
                                            modifier = Modifier.size(36.dp).clickable { scope.launch { drawerState.open() } },
                                        ) {
                                            Box(contentAlignment = Alignment.Center) {
                                                ArkiveIcon(ArkiveIconKind.MENU, size = 16.dp, tint = c.text)
                                            }
                                        }
                                        Spacer(modifier = Modifier.width(12.dp))
                                        Text(
                                            text = when (route) {
                                                is AppRoute.Home -> "arKive"
                                                is AppRoute.Calendar -> "Calendar"
                                                is AppRoute.Spaces -> "Spaces"
                                                is AppRoute.Settings -> "Settings"
                                                else -> "arKive"
                                            },
                                            color = c.text,
                                            fontSize = 19.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            modifier = Modifier.weight(1f),
                                        )
                                        state.profile?.let { prof ->
                                            IdenticonAvatar(
                                                avatarUrl = prof.avatarUrl,
                                                identiconSeed = prof.id,
                                                apiClient = vm.api,
                                                size = 34.dp,
                                                onClick = { navigate(AppRoute.Settings, clearStack = true) },
                                            )
                                        }
                                    }
                                    HorizontalDivider(color = c.border)
                                }
                            }
                        },
                        bottomBar = {
                            Surface(color = c.bgSurface, border = BorderStroke(1.dp, c.border)) {
                                Row(
                                    horizontalArrangement = Arrangement.SpaceAround,
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .navigationBarsPadding()
                                        .height(58.dp),
                                ) {
                                    BottomTabBtn("Entries", ArkiveIconKind.HOME, route is AppRoute.Home) {
                                        navigate(AppRoute.Home, clearStack = true)
                                    }
                                    BottomTabBtn("Calendar", ArkiveIconKind.CALENDAR, route is AppRoute.Calendar) {
                                        navigate(AppRoute.Calendar, clearStack = true)
                                    }
                                    BottomTabBtn("Spaces", ArkiveIconKind.FOLDER, route is AppRoute.Spaces) {
                                        navigate(AppRoute.Spaces, clearStack = true)
                                    }
                                    BottomTabBtn("Settings", ArkiveIconKind.SETTINGS, route is AppRoute.Settings) {
                                        navigate(AppRoute.Settings, clearStack = true)
                                    }
                                }
                            }
                        },
                        floatingActionButton = {
                            if (route is AppRoute.Home || route is AppRoute.Calendar) {
                                FloatingActionButton(
                                    onClick = { navigate(AppRoute.Composer()) },
                                    containerColor = c.accent,
                                    contentColor = c.accentContrast,
                                    shape = RoundedCornerShape(16.dp),
                                ) {
                                    ArkiveIcon(ArkiveIconKind.PLUS, size = 20.dp, tint = c.accentContrast)
                                }
                            }
                        },
                    ) { innerPadding ->
                        Box(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
                            when (route) {
                                is AppRoute.Home -> HomeScreen(
                                    state = state,
                                    vm = vm,
                                    onOpenPost = { post, ids -> navigate(AppRoute.PostDetail(post.id, ids)) },
                                    onCreateNew = { navigate(AppRoute.Composer()) },
                                )
                                is AppRoute.Calendar -> PersonalCalendarScreen(
                                    state = state,
                                    vm = vm,
                                    onOpenPost = { pid -> navigate(AppRoute.PostDetail(pid, listOf(pid))) },
                                    onWriteForDate = { d -> navigate(AppRoute.Composer(dateTag = d)) },
                                )
                                is AppRoute.Spaces -> SpacesOverviewScreen(
                                    state = state,
                                    vm = vm,
                                    onOpenSpace = { sid -> navigate(AppRoute.SpaceDetail(sid)) },
                                )
                                is AppRoute.Settings -> SettingsScreen(state = state, vm = vm)
                                else -> {}
                            }
                        }
                    }
                }
            }

            if (state.toast.isNotBlank()) {
                Snackbar(
                    containerColor = if (state.toastIsError) c.danger else c.bgElevated,
                    contentColor = if (state.toastIsError) androidx.compose.ui.graphics.Color.White else c.text,
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .navigationBarsPadding()
                        .padding(horizontal = 16.dp, vertical = 72.dp),
                ) {
                    Text(state.toast, fontSize = 13.sp)
                }
            }

            VanishReviewDialog(
                duePosts = state.dueVanishPosts,
                onConfirmDelete = { vm.confirmVanishDelete(it) },
                onKeepPost = { vm.keepVanishPost(it) },
                onDismissAll = { vm.dismissVanishPrompts() },
            )

            if (showQuickNoteDialog) {
                QuickNoteModal(
                    onDismiss = { showQuickNoteDialog = false },
                    onSave = { noteText, done -> vm.saveQuickThought(noteText, done) },
                )
            }
        }
    }
}

@Composable
private fun QuickNoteModal(
    onDismiss: () -> Unit,
    onSave: (String, (Boolean) -> Unit) -> Unit,
) {
    val c = LocalArkiveColors.current
    var text by remember { mutableStateOf("") }
    var saving by remember { mutableStateOf(false) }
    val focusRequester = remember { FocusRequester() }

    LaunchedEffect(Unit) {
        delay(80)
        runCatching { focusRequester.requestFocus() }
    }

    AlertDialog(
        onDismissRequest = { if (!saving) onDismiss() },
        containerColor = c.bgElevated,
        title = {
            Text(
                "Quick note",
                color = c.text,
                fontFamily = FontFamily.Serif,
                fontSize = 19.sp,
                fontWeight = FontWeight.SemiBold,
            )
        },
        text = {
            OutlinedTextField(
                value = text,
                onValueChange = { text = it },
                placeholder = { Text("Write a quick thought...", fontSize = 14.sp) },
                minLines = 3,
                maxLines = 6,
                modifier = Modifier
                    .fillMaxWidth()
                    .focusRequester(focusRequester),
            )
        },
        confirmButton = {
            Button(
                enabled = !saving && text.isNotBlank(),
                onClick = {
                    saving = true
                    onSave(text) { ok ->
                        saving = false
                        if (ok) onDismiss()
                    }
                },
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = c.accent,
                    contentColor = c.accentContrast,
                ),
                contentPadding = PaddingValues(horizontal = 18.dp, vertical = 8.dp),
            ) {
                Text(if (saving) "Saving..." else "Save", fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
        },
        dismissButton = {
            TextButton(enabled = !saving, onClick = onDismiss) {
                Text("Cancel", color = c.textMuted, fontSize = 13.sp)
            }
        },
    )
}

@Composable
private fun DrawerNavItem(
    label: String,
    icon: ArkiveIconKind,
    selected: Boolean,
    onClick: () -> Unit,
) {
    val c = LocalArkiveColors.current
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = if (selected) c.accentDim else androidx.compose.ui.graphics.Color.Transparent,
        modifier = Modifier.fillMaxWidth().clickable { onClick() },
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
        ) {
            ArkiveIcon(icon, size = 17.dp, tint = if (selected) c.accent else c.textSecondary)
            Spacer(modifier = Modifier.width(12.dp))
            Text(
                label,
                color = if (selected) c.accent else c.text,
                fontSize = 14.5.sp,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
            )
        }
    }
}

@Composable
private fun BottomTabBtn(
    label: String,
    icon: ArkiveIconKind,
    selected: Boolean,
    onClick: () -> Unit,
) {
    val c = LocalArkiveColors.current
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
        modifier = Modifier
            .clickable { onClick() }
            .padding(horizontal = 14.dp, vertical = 6.dp),
    ) {
        ArkiveIcon(icon, size = 18.dp, tint = if (selected) c.accent else c.textMuted)
        Spacer(modifier = Modifier.height(3.dp))
        Text(
            label,
            color = if (selected) c.accent else c.textMuted,
            fontSize = 11.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
        )
    }
}
