package app.arkive.diary.ui

import android.app.Application
import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.arkive.diary.ArkiveWidgetHelper
import app.arkive.diary.data.api.ArkiveApiClient
import app.arkive.diary.data.api.ArkiveApiException
import app.arkive.diary.data.model.ActivityLog
import app.arkive.diary.data.model.AuthUser
import app.arkive.diary.data.model.BlockedUser
import app.arkive.diary.data.model.CalendarPost
import app.arkive.diary.data.model.CalendarStats
import app.arkive.diary.data.model.DeleteRequestSummary
import app.arkive.diary.data.model.GalleryPhoto
import app.arkive.diary.data.model.MomentumResponse
import app.arkive.diary.data.model.OfflineFeedSnapshot
import app.arkive.diary.data.model.OfflineQuickOutboxItem
import app.arkive.diary.data.model.PersonSummary
import app.arkive.diary.data.model.Post
import app.arkive.diary.data.model.PostTemplate
import app.arkive.diary.data.model.Profile
import app.arkive.diary.data.model.Space
import app.arkive.diary.data.model.SpaceMember
import app.arkive.diary.data.model.Tag
import app.arkive.diary.data.model.UserPreferences
import app.arkive.diary.reminder.ReminderScheduler
import app.arkive.diary.security.SecureStorage
import app.arkive.diary.ui.components.buildAscendingYearRange
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import java.io.File
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.UUID

enum class HomeFeedTab { ENTRIES, DRAFTS, SCHEDULED }

data class MainUiState(
    val initializing: Boolean = true,
    val user: AuthUser? = null,
    val profile: Profile? = null,
    val appLocked: Boolean = false,
    val biometricEnabled: Boolean = false,
    val themeId: String = "slate",
    val accentHex: String = "#b94d3f",
    val readingFont: String = "sans",

    // Home Feed
    val feedTab: HomeFeedTab = HomeFeedTab.ENTRIES,
    val posts: List<Post> = emptyList(),
    val pinnedPosts: List<Post> = emptyList(),
    val hasMorePosts: Boolean = false,
    val feedPage: Int = 0,
    val feedLoading: Boolean = false,
    val feedRefreshing: Boolean = false,
    val feedError: String = "",
    val searchQuery: String = "",
    val selectedTagFilter: Tag? = null,
    val momentum: MomentumResponse? = null,
    val onThisDay: List<Post> = emptyList(),
    val dueVanishPosts: List<Post> = emptyList(),

    // Metadata
    val tags: List<Tag> = emptyList(),
    val ownedSpaces: List<Space> = emptyList(),
    val sharedSpaces: List<Space> = emptyList(),
    val templates: List<PostTemplate> = emptyList(),
    val people: List<PersonSummary> = emptyList(),
    val blockedUsers: List<BlockedUser> = emptyList(),
    val trashPosts: List<Post> = emptyList(),
    val activityLogs: List<ActivityLog> = emptyList(),

    // Calendar
    val calYear: Int = LocalDate.now().year,
    val calYears: List<Int> = buildAscendingYearRange(1970, LocalDate.now().year),
    val calActiveYears: List<Int> = emptyList(),
    val calPosts: List<CalendarPost> = emptyList(),
    val calStats: CalendarStats = CalendarStats(),
    val calIncludeAll: Boolean = true,
    val calLoading: Boolean = false,

    // Active Space Detail
    val activeSpace: Space? = null,
    val spacePosts: List<Post> = emptyList(),
    val spacePinned: List<Post> = emptyList(),
    val spaceGallery: List<GalleryPhoto> = emptyList(),
    val spaceMembers: List<SpaceMember> = emptyList(),
    val spacePendingDeleteRequests: List<DeleteRequestSummary> = emptyList(),
    val spaceHasMore: Boolean = false,
    val spacePage: Int = 0,
    val spaceLoading: Boolean = false,
    val spaceCalYear: Int = LocalDate.now().year,
    val spaceCalYears: List<Int> = buildAscendingYearRange(1970, LocalDate.now().year),
    val spaceCalActiveYears: List<Int> = emptyList(),
    val spaceCalPosts: List<CalendarPost> = emptyList(),
    val spaceCalStats: CalendarStats = CalendarStats(),

    // Notifications & Offline State
    val toast: String = "",
    val toastIsError: Boolean = false,
    val isOfflineCache: Boolean = false,
    val pendingOutboxCount: Int = 0,
)

class ArkiveViewModel(app: Application) : AndroidViewModel(app) {

    val storage = SecureStorage(app)
    val api = ArkiveApiClient(storage)

    private val _state = MutableStateFlow(
        MainUiState(
            themeId = storage.loadCachedTheme(),
            accentHex = storage.loadCachedAccent(),
        )
    )
    val state: StateFlow<MainUiState> = _state.asStateFlow()

    private val dailyPrompts = listOf(
        "What felt heavier or lighter today?",
        "One small detail from today worth keeping.",
        "What is quietly taking up space in your head?",
        "One small moment worth remembering today.",
        "What would make tomorrow feel like a win?",
        "If nobody else read this, what would you say?",
        "A conversation you keep replaying, and why.",
        "Something ordinary today that surprised you.",
        "Where did your energy go without you noticing?",
        "What are you avoiding naming out loud right now?",
        "One boundary you are glad you kept recently.",
        "What did today teach you about your own pace?",
        "A habit that helped you this week, even slightly.",
        "Something you want your next-month self to remember.",
        "Who crossed your mind today, and what reminded you?",
        "What felt unfinished when the day wrapped up?",
        "One honest sentence about how this week is actually going.",
        "A quiet win nobody else saw today.",
        "What deserves less of your worry tomorrow?",
        "How does tonight feel different from a month ago?",
    )

    fun promptForIndex(index: Int): String = dailyPrompts[index.mod(dailyPrompts.size)]

    init {
        loadSession()
    }

    fun showToast(message: String, isError: Boolean = false) {
        _state.update { it.copy(toast = message, toastIsError = isError) }
    }

    fun clearToast() {
        _state.update { it.copy(toast = "") }
    }

    fun lockApp() {
        val st = _state.value
        if (st.profile?.hasAppPin == true || st.biometricEnabled) {
            _state.update { it.copy(appLocked = true) }
        }
    }

    fun unlockAppLocally() {
        _state.update { it.copy(appLocked = false) }
    }

    fun handleIncomingAuthToken(token: String) {
        storage.saveToken(token)
        loadSession()
    }

    fun loadSession() {
        viewModelScope.launch {
            val existingToken = storage.loadToken()
            if (existingToken.isBlank()) {
                _state.update { it.copy(initializing = false, user = null, profile = null, appLocked = false) }
                ArkiveWidgetHelper.clearWidgets(getApplication())
                return@launch
            }
            try {
                val res = api.getProfile()
                val prof = res.profile
                val bioOn = if (prof != null) storage.isBiometricEnabled(prof.id) else false
                val shouldLock = prof != null && (prof.hasAppPin || bioOn)
                if (prof != null) {
                    storage.saveLastUserId(prof.id)
                    storage.saveCachedAppearance(prof.preferences.theme, prof.preferences.accentColor)
                    ReminderScheduler.sync(getApplication(), prof.preferences.reminder, _state.value.momentum?.postedToday == true)
                }
                val outboxCount = prof?.let { loadOutboxList(it.id).size } ?: 0
                _state.update {
                    it.copy(
                        initializing = false,
                        user = res.user,
                        profile = prof,
                        biometricEnabled = bioOn,
                        appLocked = shouldLock,
                        themeId = prof?.preferences?.theme ?: it.themeId,
                        accentHex = prof?.preferences?.accentColor ?: it.accentHex,
                        readingFont = prof?.preferences?.readingFont ?: it.readingFont,
                        isOfflineCache = false,
                        pendingOutboxCount = outboxCount,
                    )
                }
                if (res.user != null) {
                    refreshHomeAll()
                    refreshMeta()
                }
            } catch (e: Exception) {
                if (e is ArkiveApiException && e.status == 401) {
                    storage.clearToken()
                    storage.clearOfflineData()
                    _state.update { it.copy(initializing = false, user = null, profile = null, appLocked = false) }
                    ArkiveWidgetHelper.clearWidgets(getApplication())
                } else {
                    val uid = storage.loadLastUserId()
                    val cachedRaw = if (uid.isNotBlank()) storage.loadOfflineSnapshot(uid) else null
                    val snap = cachedRaw?.let { runCatching { api.json.decodeFromString<OfflineFeedSnapshot>(it) }.getOrNull() }
                    val cachedProf = snap?.profile
                    if (snap != null && cachedProf != null) {
                        val bioOn = storage.isBiometricEnabled(cachedProf.id)
                        val shouldLock = cachedProf.hasAppPin || bioOn
                        val outboxCount = loadOutboxList(cachedProf.id).size
                        _state.update {
                            it.copy(
                                initializing = false,
                                user = AuthUser(id = cachedProf.id, email = cachedProf.email),
                                profile = cachedProf,
                                biometricEnabled = bioOn,
                                appLocked = shouldLock,
                                themeId = cachedProf.preferences.theme,
                                accentHex = cachedProf.preferences.accentColor,
                                readingFont = cachedProf.preferences.readingFont,
                                posts = snap.posts,
                                pinnedPosts = snap.pinnedPosts,
                                tags = snap.tags,
                                ownedSpaces = snap.ownedSpaces,
                                sharedSpaces = snap.sharedSpaces,
                                momentum = snap.momentum,
                                isOfflineCache = true,
                                pendingOutboxCount = outboxCount,
                                feedError = "",
                            )
                        }
                    } else {
                        _state.update { it.copy(initializing = false, feedError = e.message ?: "Unable to connect") }
                    }
                }
            }
        }
    }

    suspend fun signIn(identifier: String, password: String): String? = try {
        val res = api.login(identifier, password)
        val prof = res.profile
        val bioOn = if (prof != null) storage.isBiometricEnabled(prof.id) else false
        if (prof != null) {
            storage.saveLastUserId(prof.id)
            storage.saveCachedAppearance(prof.preferences.theme, prof.preferences.accentColor)
        }
        _state.update {
            it.copy(
                user = res.user,
                profile = prof,
                biometricEnabled = bioOn,
                appLocked = false,
                themeId = prof?.preferences?.theme ?: it.themeId,
                accentHex = prof?.preferences?.accentColor ?: it.accentHex,
                readingFont = prof?.preferences?.readingFont ?: it.readingFont,
            )
        }
        refreshHomeAll()
        refreshMeta()
        null
    } catch (e: Exception) {
        e.message ?: "Sign in failed."
    }

    suspend fun register(email: String, password: String, username: String): String? = try {
        val res = api.register(email, password, username)
        res.profile?.id?.let { storage.saveLastUserId(it) }
        _state.update {
            it.copy(
                user = res.user,
                profile = res.profile,
                appLocked = false,
            )
        }
        refreshHomeAll()
        refreshMeta()
        null
    } catch (e: Exception) {
        e.message ?: "Registration failed."
    }

    suspend fun forgotPasswordReset(identifier: String, recoveryCode: String, newPassword: String): String? = try {
        api.forgotPassword(identifier, recoveryCode, newPassword)
        null
    } catch (e: Exception) {
        e.message ?: "Password reset failed."
    }

    fun signOut() {
        viewModelScope.launch {
            runCatching { api.logout() }
            storage.clearOfflineData()
            ArkiveWidgetHelper.clearWidgets(getApplication())
            _state.update {
                MainUiState(
                    initializing = false,
                    themeId = it.themeId,
                    accentHex = it.accentHex,
                )
            }
        }
    }

    fun switchFeedTab(tab: HomeFeedTab) {
        _state.update { it.copy(feedTab = tab) }
        refreshFeed()
    }

    fun setSearchQuery(q: String) {
        _state.update { it.copy(searchQuery = q) }
        refreshFeed()
    }

    fun setTagFilter(tag: Tag?) {
        _state.update { it.copy(selectedTagFilter = tag) }
        refreshFeed()
    }

    fun refreshHomeAll(isPullRefresh: Boolean = false) {
        viewModelScope.launch {
            if (isPullRefresh) _state.update { it.copy(feedRefreshing = true) }
            syncPendingOutboxInternal()
            val today = LocalDate.now()
            val dates = (6 downTo 0).map { today.minusDays(it.toLong()).format(DateTimeFormatter.ISO_LOCAL_DATE) }
            val md = today.format(DateTimeFormatter.ofPattern("MM-dd"))
            val yr = today.year.toString()

            val momDef = async { runCatching { api.getMomentum(dates) }.getOrNull() }
            val otdDef = async { runCatching { api.getOnThisDay(md, yr).posts }.getOrDefault(emptyList()) }
            val vanishDef = async { runCatching { api.getDueVanishPosts().posts }.getOrDefault(emptyList()) }

            val feedOk = refreshFeedInternal()

            val mom = momDef.await()
            val otd = otdDef.await()
            val vanish = vanishDef.await()
            _state.update {
                it.copy(
                    momentum = mom ?: it.momentum,
                    onThisDay = otd,
                    dueVanishPosts = vanish,
                    feedRefreshing = false,
                    isOfflineCache = if (feedOk) false else it.isOfflineCache,
                )
            }
            if (feedOk) persistOfflineSnapshot()
            val cur = _state.value
            cur.profile?.let { prof ->
                ReminderScheduler.sync(getApplication(), prof.preferences.reminder, cur.momentum?.postedToday == true)
                ArkiveWidgetHelper.syncFromState(
                    getApplication(),
                    prof,
                    cur.momentum,
                    cur.posts.firstOrNull(),
                    cur.biometricEnabled,
                    allPosts = cur.posts,
                    onThisDay = cur.onThisDay,
                )
            }
        }
    }

    fun refreshFeed() {
        viewModelScope.launch { refreshFeedInternal() }
    }

    private suspend fun refreshFeedInternal(): Boolean {
        val st = _state.value
        _state.update { it.copy(feedLoading = true, feedError = "") }
        val drafts = st.feedTab == HomeFeedTab.DRAFTS
        val scheduled = st.feedTab == HomeFeedTab.SCHEDULED
        val isFiltering = st.searchQuery.isNotBlank() || st.selectedTagFilter != null || drafts || scheduled
        return try {
            val feedRes = api.getPosts(
                page = 0,
                search = st.searchQuery,
                tagId = st.selectedTagFilter?.id ?: "",
                drafts = drafts,
                scheduled = scheduled,
                excludePinned = !isFiltering,
            )
            val pinnedRes = if (!isFiltering) {
                runCatching { api.getPinnedPosts(drafts = drafts, scheduled = scheduled).posts }.getOrDefault(emptyList())
            } else {
                emptyList()
            }
            _state.update {
                it.copy(
                    posts = feedRes.posts,
                    pinnedPosts = pinnedRes,
                    hasMorePosts = feedRes.hasMore,
                    feedPage = 0,
                    feedLoading = false,
                    feedRefreshing = false,
                    feedError = "",
                )
            }
            if (!isFiltering) {
                val snap = _state.value
                snap.profile?.let { prof ->
                    ArkiveWidgetHelper.syncFromState(
                        getApplication(),
                        prof,
                        snap.momentum,
                        snap.posts.firstOrNull(),
                        snap.biometricEnabled,
                        allPosts = snap.posts,
                        onThisDay = snap.onThisDay,
                    )
                }
            }
            true
        } catch (e: Exception) {
            _state.update {
                it.copy(
                    feedLoading = false,
                    feedRefreshing = false,
                    feedError = if (it.isOfflineCache) "" else (e.message ?: "Unable to load entries"),
                )
            }
            false
        }
    }

    fun loadMoreFeed() {
        val st = _state.value
        if (st.feedLoading || !st.hasMorePosts) return
        viewModelScope.launch {
            val nextPage = st.feedPage + 1
            val drafts = st.feedTab == HomeFeedTab.DRAFTS
            val scheduled = st.feedTab == HomeFeedTab.SCHEDULED
            val isFiltering = st.searchQuery.isNotBlank() || st.selectedTagFilter != null || drafts || scheduled
            try {
                val res = api.getPosts(
                    page = nextPage,
                    search = st.searchQuery,
                    tagId = st.selectedTagFilter?.id ?: "",
                    drafts = drafts,
                    scheduled = scheduled,
                    excludePinned = !isFiltering,
                )
                _state.update { cur ->
                    val existingIds = cur.posts.map { it.id }.toSet()
                    cur.copy(
                        posts = cur.posts + res.posts.filter { it.id !in existingIds },
                        hasMorePosts = res.hasMore,
                        feedPage = nextPage,
                    )
                }
            } catch (_: Exception) {
            }
        }
    }

    fun refreshMeta() {
        viewModelScope.launch {
            val tagsDef = async { runCatching { api.getTags().tags }.getOrDefault(emptyList()) }
            val spacesDef = async { runCatching { api.getSpaces() }.getOrNull() }
            val tplDef = async { runCatching { api.getTemplates().templates }.getOrDefault(emptyList()) }
            val tags = tagsDef.await().sortedBy { it.name.lowercase() }
            val sp = spacesDef.await()
            val tpl = tplDef.await()
            _state.update {
                it.copy(
                    tags = tags,
                    ownedSpaces = sp?.owned ?: it.ownedSpaces,
                    sharedSpaces = sp?.shared ?: it.sharedSpaces,
                    templates = tpl,
                )
            }
        }
    }

    fun saveQuickThought(text: String, onDone: (Boolean) -> Unit = {}) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        viewModelScope.launch {
            val today = LocalDate.now().format(DateTimeFormatter.ISO_LOCAL_DATE)
            val firstLine = trimmed.lines().firstOrNull()?.take(72) ?: trimmed.take(72)
            val escaped = android.text.TextUtils.htmlEncode(trimmed).replace("\n", "<br/>")
            val bodyHtml = "<p>$escaped</p>"
            try {
                api.createPost(
                    title = firstLine,
                    subtitle = "",
                    body = bodyHtml,
                    isDraft = false,
                    dateTag = today,
                    clientToday = today,
                    quickThought = true,
                )
                showToast("Saved to Quick Thoughts.")
                refreshHomeAll()
                refreshMeta()
                onDone(true)
            } catch (e: Exception) {
                if (e is ArkiveApiException && e.status in 400..499) {
                    showToast(e.message, true)
                    onDone(false)
                } else {
                    val uid = _state.value.profile?.id ?: storage.loadLastUserId()
                    if (uid.isNotBlank()) {
                        val queued = OfflineQuickOutboxItem(
                            id = "offline-${UUID.randomUUID()}",
                            title = firstLine,
                            bodyHtml = bodyHtml,
                            dateTag = today,
                            createdAt = java.time.Instant.now().toString(),
                        )
                        val next = loadOutboxList(uid) + queued
                        saveOutboxList(uid, next)
                        _state.update { it.copy(pendingOutboxCount = next.size, isOfflineCache = true) }
                        showToast("Saved offline — will sync when connected.")
                        onDone(true)
                    } else {
                        showToast(e.message ?: "Could not save quick thought.", true)
                        onDone(false)
                    }
                }
            }
        }
    }

    private fun loadOutboxList(userId: String): List<OfflineQuickOutboxItem> {
        val raw = storage.loadPendingOutbox(userId) ?: return emptyList()
        return runCatching { api.json.decodeFromString<List<OfflineQuickOutboxItem>>(raw) }.getOrDefault(emptyList())
    }

    private fun saveOutboxList(userId: String, items: List<OfflineQuickOutboxItem>) {
        if (items.isEmpty()) {
            storage.savePendingOutbox(userId, "[]")
        } else {
            storage.savePendingOutbox(userId, api.json.encodeToString(items))
        }
    }

    private suspend fun syncPendingOutboxInternal() {
        val uid = _state.value.profile?.id ?: storage.loadLastUserId()
        if (uid.isBlank()) return
        val pending = loadOutboxList(uid)
        if (pending.isEmpty()) {
            if (_state.value.pendingOutboxCount != 0) _state.update { it.copy(pendingOutboxCount = 0) }
            return
        }
        val remaining = mutableListOf<OfflineQuickOutboxItem>()
        var syncedCount = 0
        for ((idx, item) in pending.withIndex()) {
            try {
                api.createPost(
                    title = item.title,
                    subtitle = "",
                    body = item.bodyHtml,
                    isDraft = false,
                    dateTag = item.dateTag.takeIf { it.isNotBlank() },
                    clientToday = item.dateTag.takeIf { it.isNotBlank() },
                    spaceId = item.spaceId,
                    quickThought = item.quickThought,
                )
                syncedCount++
            } catch (e: Exception) {
                if (e is ArkiveApiException && e.status in 400..499) {
                    continue
                }
                remaining.addAll(pending.drop(idx))
                break
            }
        }
        saveOutboxList(uid, remaining)
        _state.update { it.copy(pendingOutboxCount = remaining.size) }
        if (syncedCount > 0) {
            showToast("Synced $syncedCount offline note(s).")
        }
    }

    private fun persistOfflineSnapshot() {
        val cur = _state.value
        val uid = cur.profile?.id ?: return
        if (cur.searchQuery.isNotBlank() || cur.selectedTagFilter != null || cur.feedTab != HomeFeedTab.ENTRIES) return
        val snap = OfflineFeedSnapshot(
            profile = cur.profile,
            posts = cur.posts.take(40),
            pinnedPosts = cur.pinnedPosts.take(15),
            tags = cur.tags,
            ownedSpaces = cur.ownedSpaces,
            sharedSpaces = cur.sharedSpaces,
            momentum = cur.momentum,
        )
        runCatching { storage.saveOfflineSnapshot(uid, api.json.encodeToString(snap)) }
    }

    fun togglePin(post: Post) {
        viewModelScope.launch {
            try {
                val res = api.updatePost(post.id, buildJsonObject { put("is_pinned", !post.isPinned) })
                showToast(if (res.post?.isPinned == true) "Pinned entry." else "Unpinned entry.")
                refreshFeed()
                _state.value.activeSpace?.id?.let { openSpace(it) }
            } catch (e: Exception) {
                showToast(e.message ?: "Failed to update pin.", true)
            }
        }
    }

    fun movePostToTrash(post: Post) {
        viewModelScope.launch {
            try {
                val res = api.deletePost(post.id, permanent = false)
                when {
                    res.pendingApproval -> showToast("Delete request sent. Other members must accept.")
                    res.removedFromSpace -> showToast("Removed from space.")
                    else -> showToast("Moved to Trash.")
                }
                refreshHomeAll()
                _state.value.activeSpace?.id?.let { openSpace(it) }
            } catch (e: Exception) {
                showToast(e.message ?: "Could not delete entry.", true)
            }
        }
    }

    fun confirmVanishDelete(post: Post) {
        viewModelScope.launch {
            runCatching { api.deletePost(post.id, permanent = false) }
            _state.update { it.copy(dueVanishPosts = it.dueVanishPosts.filterNot { p -> p.id == post.id }) }
            refreshFeed()
        }
    }

    fun keepVanishPost(post: Post) {
        viewModelScope.launch {
            runCatching { api.updatePost(post.id, buildJsonObject { put("vanish_at", JsonNull) }) }
            _state.update { it.copy(dueVanishPosts = it.dueVanishPosts.filterNot { p -> p.id == post.id }) }
        }
    }

    fun dismissVanishPrompts() {
        _state.update { it.copy(dueVanishPosts = emptyList()) }
    }

    // ── Calendar ──

    fun loadPersonalCalendar(year: Int = _state.value.calYear, includeAll: Boolean = _state.value.calIncludeAll) {
        viewModelScope.launch {
            val safeYear = year.coerceIn(1970, LocalDate.now().year)
            _state.update { it.copy(calYear = safeYear, calIncludeAll = includeAll, calLoading = true) }
            try {
                val res = api.getCalendar(safeYear, includeAll)
                _state.update {
                    it.copy(
                        calPosts = res.posts,
                        calYears = if (res.years.isNotEmpty()) res.years else it.calYears,
                        calActiveYears = res.activeYears,
                        calStats = res.stats,
                        calLoading = false,
                    )
                }
            } catch (e: Exception) {
                _state.update { it.copy(calLoading = false) }
                showToast(e.message ?: "Unable to load calendar.", true)
            }
        }
    }

    // ── Spaces ──

    fun openSpace(spaceId: String, calYear: Int = _state.value.spaceCalYear) {
        viewModelScope.launch {
            _state.update { it.copy(spaceLoading = true) }
            try {
                val sp = api.getSpace(spaceId).space
                val postsRes = api.getSpacePosts(spaceId, page = 0, excludePinned = true)
                val galRes = runCatching { api.getSpaceGallery(spaceId, 0).photos }.getOrDefault(emptyList())
                val calRes = if (sp?.isShared == true && sp.hasDatedPosts && sp.showCalendar) {
                    runCatching { api.getSpaceCalendar(spaceId, calYear.coerceAtMost(LocalDate.now().year)) }.getOrNull()
                } else {
                    null
                }
                val members = if (sp?.userId == _state.value.user?.id) {
                    runCatching { api.getSpaceMembers(spaceId).members }.getOrDefault(emptyList())
                } else {
                    emptyList()
                }
                _state.update {
                    it.copy(
                        activeSpace = sp,
                        spacePosts = postsRes.posts,
                        spacePinned = postsRes.pinnedPosts,
                        spaceGallery = galRes,
                        spaceMembers = members,
                        spacePendingDeleteRequests = postsRes.pendingDeleteRequests,
                        spaceHasMore = postsRes.hasMore,
                        spacePage = 0,
                        spaceCalYear = calYear,
                        spaceCalYears = calRes?.years ?: it.spaceCalYears,
                        spaceCalActiveYears = calRes?.activeYears ?: emptyList(),
                        spaceCalPosts = calRes?.posts ?: emptyList(),
                        spaceCalStats = calRes?.stats ?: CalendarStats(),
                        spaceLoading = false,
                    )
                }
                refreshMeta()
            } catch (e: Exception) {
                _state.update { it.copy(spaceLoading = false) }
                showToast(e.message ?: "Space unavailable.", true)
            }
        }
    }

    fun loadMoreSpacePosts(spaceId: String) {
        val st = _state.value
        if (st.spaceLoading || !st.spaceHasMore) return
        viewModelScope.launch {
            val next = st.spacePage + 1
            runCatching { api.getSpacePosts(spaceId, page = next, excludePinned = true) }.onSuccess { res ->
                _state.update { cur ->
                    val seen = cur.spacePosts.map { it.id }.toSet()
                    cur.copy(
                        spacePosts = cur.spacePosts + res.posts.filter { it.id !in seen },
                        spaceHasMore = res.hasMore,
                        spacePage = next,
                    )
                }
            }
        }
    }

    fun loadSpaceCalendarYear(spaceId: String, year: Int) {
        val safeYear = year.coerceIn(1970, LocalDate.now().year)
        viewModelScope.launch {
            runCatching { api.getSpaceCalendar(spaceId, safeYear) }.onSuccess { calRes ->
                _state.update {
                    it.copy(
                        spaceCalYear = safeYear,
                        spaceCalYears = calRes.years.ifEmpty { it.spaceCalYears },
                        spaceCalActiveYears = calRes.activeYears,
                        spaceCalPosts = calRes.posts,
                        spaceCalStats = calRes.stats,
                    )
                }
            }
        }
    }

    // ── Trash / People / Activity ──

    fun loadTrash() {
        viewModelScope.launch {
            runCatching { api.getTrash().posts }.onSuccess { list ->
                _state.update { it.copy(trashPosts = list) }
            }
        }
    }

    fun restoreFromTrash(postId: String) {
        viewModelScope.launch {
            runCatching { api.restorePost(postId) }.onSuccess {
                showToast("Entry restored.")
                loadTrash()
                refreshHomeAll()
            }
        }
    }

    fun permanentlyDelete(postId: String) {
        viewModelScope.launch {
            runCatching { api.deletePost(postId, permanent = true) }.onSuccess {
                showToast("Deleted permanently.")
                loadTrash()
            }
        }
    }

    fun emptyTrash() {
        viewModelScope.launch {
            runCatching { api.emptyTrash() }.onSuccess {
                showToast("Trash emptied.")
                loadTrash()
            }
        }
    }

    fun loadPeopleAndActivity() {
        viewModelScope.launch {
            val ppl = runCatching { api.getPeople().people }.getOrDefault(emptyList())
            val blocked = runCatching { api.getBlockedUsers().blocked }.getOrDefault(emptyList())
            val logs = runCatching { api.getActivity().logs }.getOrDefault(emptyList())
            _state.update { it.copy(people = ppl, blockedUsers = blocked, activityLogs = logs) }
        }
    }

    fun blockUser(username: String) {
        viewModelScope.launch {
            try {
                val clean = username.trim().removePrefix("@")
                api.blockUser(clean)
                showToast("Blocked @$clean.")
                loadPeopleAndActivity()
                refreshMeta()
                _state.value.activeSpace?.id?.let { openSpace(it) }
            } catch (e: Exception) {
                showToast(e.message ?: "Could not block user.", true)
            }
        }
    }

    fun unblockUser(username: String) {
        viewModelScope.launch {
            try {
                val clean = username.trim().removePrefix("@")
                api.unblockUser(clean)
                showToast("Unblocked @$clean.")
                loadPeopleAndActivity()
            } catch (e: Exception) {
                showToast(e.message ?: "Could not unblock user.", true)
            }
        }
    }

    // ── Appearance & Profile Preferences ──

    fun updatePreferences(nextPrefs: UserPreferences) {
        storage.saveCachedAppearance(nextPrefs.theme, nextPrefs.accentColor)
        _state.update {
            it.copy(
                themeId = nextPrefs.theme,
                accentHex = nextPrefs.accentColor,
                readingFont = nextPrefs.readingFont,
            )
        }
        viewModelScope.launch {
            try {
                val prefObj = api.json.parseToJsonElement(api.json.encodeToString(nextPrefs)).jsonObject
                val res = api.updateProfile(preferencesJson = prefObj)
                res.profile?.let { prof ->
                    val snap = _state.value
                    ReminderScheduler.sync(getApplication(), prof.preferences.reminder, snap.momentum?.postedToday == true)
                    _state.update { it.copy(profile = prof) }
                    ArkiveWidgetHelper.syncFromState(
                        getApplication(),
                        prof,
                        snap.momentum,
                        snap.posts.firstOrNull(),
                        snap.biometricEnabled,
                        allPosts = snap.posts,
                        onThisDay = snap.onThisDay,
                    )
                }
            } catch (e: Exception) {
                showToast(e.message ?: "Failed to save preferences.", true)
            }
        }
    }

    fun uploadAvatarFromUri(context: Context, uri: Uri) {
        viewModelScope.launch {
            try {
                val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
                val name = resolveFileName(context, uri) ?: "avatar.jpg"
                val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                    ?: throw IllegalStateException("Unable to read selected image.")
                val upload = api.uploadMedia(bytes, name, mime)
                val updated = api.updateProfile(avatarUrl = upload.url).profile
                if (updated != null) _state.update { it.copy(profile = updated) }
                showToast("Profile photo updated.")
            } catch (e: Exception) {
                showToast(e.message ?: "Avatar upload failed.", true)
            }
        }
    }

    suspend fun uploadImageUriForEditor(context: Context, uri: Uri): String {
        val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
        val name = resolveFileName(context, uri) ?: "photo.jpg"
        val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
            ?: throw IllegalStateException("Unable to read image.")
        return api.uploadMedia(bytes, name, mime).url
    }

    suspend fun uploadAudioFileForEditor(file: File): String {
        val bytes = file.readBytes()
        return api.uploadMedia(bytes, file.name, "audio/mp4").url
    }

    fun removeAvatar() {
        viewModelScope.launch {
            runCatching { api.updateProfile(removeAvatar = true).profile }.onSuccess { prof ->
                if (prof != null) _state.update { it.copy(profile = prof) }
                showToast("Reverted to identicon.")
            }
        }
    }

    fun setBiometricEnabled(enabled: Boolean) {
        val id = _state.value.profile?.id ?: return
        storage.setBiometricEnabled(id, enabled)
        _state.update { it.copy(biometricEnabled = enabled) }
        val cur = _state.value
        cur.profile?.let { prof ->
            ArkiveWidgetHelper.syncFromState(
                getApplication(),
                prof,
                cur.momentum,
                cur.posts.firstOrNull(),
                enabled,
                allPosts = cur.posts,
                onThisDay = cur.onThisDay,
            )
        }
    }

    private fun resolveFileName(context: Context, uri: Uri): String? {
        context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0) return cursor.getString(idx)
            }
        }
        return null
    }
}
