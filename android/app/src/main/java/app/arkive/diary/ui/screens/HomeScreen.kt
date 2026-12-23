package app.arkive.diary.ui.screens

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.arkive.diary.data.model.Post
import app.arkive.diary.data.model.Tag
import app.arkive.diary.ui.ArkiveViewModel
import app.arkive.diary.ui.HomeFeedTab
import app.arkive.diary.ui.MainUiState
import app.arkive.diary.ui.components.ArkiveIcon
import app.arkive.diary.ui.components.ArkiveIconKind
import app.arkive.diary.ui.components.BadgePill
import app.arkive.diary.ui.components.PostCardItem
import app.arkive.diary.ui.components.TagPillView
import app.arkive.diary.ui.theme.LocalArkiveColors
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.format.DateTimeFormatter

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    state: MainUiState,
    vm: ArkiveViewModel,
    onOpenPost: (Post, List<String>) -> Unit,
    onCreateNew: () -> Unit,
) {
    val c = LocalArkiveColors.current
    val scope = rememberCoroutineScope()

    var quickText by remember { mutableStateOf("") }
    var quickSaving by remember { mutableStateOf(false) }
    var promptIdx by remember { mutableIntStateOf(LocalDate.now().dayOfMonth) }
    var searchExpanded by remember { mutableStateOf(state.searchQuery.isNotBlank()) }
    var localSearch by remember(state.searchQuery) { mutableStateOf(state.searchQuery) }
    var selectMode by remember { mutableStateOf(false) }
    var selectedIds by remember { mutableStateOf(setOf<String>()) }
    var showStreakDialog by remember { mutableStateOf(false) }

    val pagerState = rememberPagerState(
        initialPage = state.feedTab.ordinal,
        pageCount = { HomeFeedTab.entries.size },
    )

    LaunchedEffect(pagerState.currentPage) {
        val targetTab = HomeFeedTab.entries[pagerState.currentPage]
        if (targetTab != state.feedTab) {
            vm.switchFeedTab(targetTab)
        }
    }

    LaunchedEffect(state.feedTab) {
        if (pagerState.currentPage != state.feedTab.ordinal) {
            pagerState.animateScrollToPage(state.feedTab.ordinal)
        }
    }

    val isFiltering = state.searchQuery.isNotBlank() ||
        state.selectedTagFilter != null ||
        state.feedTab != HomeFeedTab.ENTRIES

    val allOrderedIds = remember(state.pinnedPosts, state.posts) {
        (state.pinnedPosts + state.posts).map { it.id }.distinct()
    }

    PullToRefreshBox(
        isRefreshing = state.feedRefreshing,
        onRefresh = { vm.refreshHomeAll(isPullRefresh = true) },
        modifier = Modifier.fillMaxSize().background(c.bg),
    ) {
        Column(modifier = Modifier.fillMaxSize()) {
            // Compact Filter & Search Header
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp),
            ) {
                HomeFeedTab.entries.forEach { tab ->
                    val active = pagerState.currentPage == tab.ordinal
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = if (active) c.accent else c.bgSurface,
                        border = BorderStroke(1.dp, if (active) c.accent else c.border),
                        modifier = Modifier.clickable {
                            scope.launch { pagerState.animateScrollToPage(tab.ordinal) }
                        },
                    ) {
                        Text(
                            text = when (tab) {
                                HomeFeedTab.ENTRIES -> "Entries"
                                HomeFeedTab.DRAFTS -> "Drafts"
                                HomeFeedTab.SCHEDULED -> "Scheduled"
                            },
                            color = if (active) c.accentContrast else c.textSecondary,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.padding(horizontal = 13.dp, vertical = 6.dp),
                        )
                    }
                }
                Spacer(modifier = Modifier.weight(1f))
                Surface(
                    shape = CircleShape,
                    color = if (searchExpanded || state.searchQuery.isNotBlank()) c.accentDim else c.bgSurface,
                    border = BorderStroke(1.dp, c.border),
                    modifier = Modifier.size(34.dp).clickable { searchExpanded = !searchExpanded },
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        ArkiveIcon(ArkiveIconKind.SEARCH, size = 15.dp, tint = c.text)
                    }
                }
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = if (selectMode) c.accentDim else c.bgSurface,
                    border = BorderStroke(1.dp, c.border),
                    modifier = Modifier.clickable {
                        selectMode = !selectMode
                        selectedIds = emptySet()
                    },
                ) {
                    Text(
                        text = if (selectMode) "Done" else "Select",
                        color = if (selectMode) c.accent else c.textSecondary,
                        fontSize = 12.sp,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    )
                }
            }

            if (searchExpanded) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
                ) {
                    OutlinedTextField(
                        value = localSearch,
                        onValueChange = { localSearch = it },
                        placeholder = { Text("Search, &&, ||, date:..., /regex/", fontSize = 13.sp) },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    Button(
                        onClick = { vm.setSearchQuery(localSearch.trim()) },
                        colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                    ) { Text("Go") }
                    if (state.searchQuery.isNotBlank()) {
                        TextButton(onClick = {
                            localSearch = ""
                            vm.setSearchQuery("")
                        }) { Text("Clear", color = c.textMuted) }
                    }
                }
            }

            state.selectedTagFilter?.let { tag ->
                Row(modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                    TagPillView(tag = tag, onRemove = { vm.setTagFilter(null) })
                }
            }

            if (state.isOfflineCache || state.pendingOutboxCount > 0) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = c.bgElevated,
                    border = BorderStroke(1.dp, c.accent.copy(alpha = 0.45f)),
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    ) {
                        Text(
                            text = when {
                                state.pendingOutboxCount > 0 ->
                                    "${state.pendingOutboxCount} offline note(s) waiting to sync"
                                else -> "Showing encrypted offline cache"
                            },
                            color = c.textSecondary,
                            fontSize = 12.sp,
                            modifier = Modifier.weight(1f),
                        )
                        TextButton(
                            onClick = { vm.refreshHomeAll(isPullRefresh = true) },
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                        ) {
                            Text("Sync now", color = c.accent, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }

            if (selectMode) {
                Surface(
                    color = c.bgElevated,
                    border = BorderStroke(1.dp, c.border),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    ) {
                        Text("${selectedIds.size} selected", color = c.text, fontSize = 12.5.sp, fontWeight = FontWeight.Medium)
                        Spacer(modifier = Modifier.weight(1f))
                        TextButton(onClick = {
                            selectedIds = state.posts.map { it.id }.toSet()
                        }) { Text("All", fontSize = 12.sp) }
                        TextButton(
                            enabled = selectedIds.isNotEmpty(),
                            onClick = {
                                scope.launch {
                                    runCatching { vm.api.bulkPosts(selectedIds.toList(), "pin") }
                                    selectedIds = emptySet()
                                    selectMode = false
                                    vm.refreshFeed()
                                }
                            },
                        ) { Text("Pin", fontSize = 12.sp) }
                        TextButton(
                            enabled = selectedIds.isNotEmpty(),
                            onClick = {
                                scope.launch {
                                    runCatching { vm.api.bulkPosts(selectedIds.toList(), "trash") }
                                    selectedIds = emptySet()
                                    selectMode = false
                                    vm.refreshHomeAll()
                                }
                            },
                        ) { Text("Trash", color = c.danger, fontSize = 12.sp) }
                    }
                }
            }

            // Swipeable HorizontalPager for Entries | Drafts | Scheduled
            HorizontalPager(
                state = pagerState,
                modifier = Modifier.fillMaxSize(),
            ) { pageIdx ->
                val tabForPage = HomeFeedTab.entries[pageIdx]
                val isCurrentTab = tabForPage == state.feedTab

                LazyColumn(
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxSize(),
                ) {
                    if (tabForPage == HomeFeedTab.ENTRIES && !isFiltering) {
                        // Momentum & Reflection Prompt Card
                        item(key = "momentum_prompt") {
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = c.bgSurface,
                                border = BorderStroke(1.dp, c.border),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    state.momentum?.let { mom ->
                                        val unlockedCnt = mom.achievements.count { it.unlocked }
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clickable { showStreakDialog = true }
                                                .padding(bottom = 10.dp),
                                        ) {
                                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                                val map = mom.last7.associateBy { it.date }
                                                val today = LocalDate.now()
                                                for (i in 6 downTo 0) {
                                                    val d = today.minusDays(i.toLong())
                                                    val iso = d.format(DateTimeFormatter.ISO_LOCAL_DATE)
                                                    val cnt = map[iso]?.count ?: 0
                                                    val letter = d.dayOfWeek.name.take(1)
                                                    Box(
                                                        modifier = Modifier
                                                            .size(24.dp)
                                                            .clip(RoundedCornerShape(6.dp))
                                                            .background(if (cnt > 0) c.accent else c.bgElevated)
                                                            .let { m -> if (i == 0 && cnt == 0) m.border(1.dp, c.accent, RoundedCornerShape(6.dp)) else m },
                                                        contentAlignment = Alignment.Center,
                                                    ) {
                                                        Text(
                                                            letter,
                                                            color = if (cnt > 0) c.accentContrast else c.textMuted,
                                                            fontSize = 10.sp,
                                                            fontWeight = FontWeight.SemiBold,
                                                        )
                                                    }
                                                }
                                            }
                                            Column(horizontalAlignment = Alignment.End) {
                                                Text(
                                                    "${mom.currentStreak}d streak · ${mom.monthEntries} mo",
                                                    color = c.textSecondary,
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Medium,
                                                )
                                                if (mom.achievements.isNotEmpty()) {
                                                    Text(
                                                        "$unlockedCnt/${mom.achievements.size} badges",
                                                        color = c.accent,
                                                        fontSize = 11.sp,
                                                        fontWeight = FontWeight.SemiBold,
                                                    )
                                                }
                                            }
                                        }
                                    }

                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        val prompt = vm.promptForIndex(promptIdx)
                                        Surface(
                                            shape = RoundedCornerShape(999.dp),
                                            color = c.bgElevated,
                                            border = BorderStroke(1.dp, c.border),
                                            modifier = Modifier
                                                .weight(1f)
                                                .clickable {
                                                    if (quickText.isBlank()) quickText = "$prompt — "
                                                },
                                        ) {
                                            Text(
                                                prompt,
                                                color = c.textSecondary,
                                                fontSize = 12.sp,
                                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                                            )
                                        }
                                        Surface(
                                            shape = CircleShape,
                                            color = c.bgElevated,
                                            border = BorderStroke(1.dp, c.border),
                                            modifier = Modifier.size(30.dp).clickable { promptIdx += 1 },
                                        ) {
                                            Box(contentAlignment = Alignment.Center) {
                                                ArkiveIcon(ArkiveIconKind.REFRESH, size = 14.dp, tint = c.textMuted)
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // Quick Thought inline composer
                        item(key = "quick_thought") {
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = c.bgSurface,
                                border = BorderStroke(1.dp, c.border),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                ) {
                                    OutlinedTextField(
                                        value = quickText,
                                        onValueChange = { quickText = it },
                                        placeholder = { Text("Quick thought for today...", fontSize = 13.5.sp) },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                    )
                                    Button(
                                        enabled = !quickSaving && quickText.isNotBlank(),
                                        onClick = {
                                            quickSaving = true
                                            vm.saveQuickThought(quickText) { ok ->
                                                quickSaving = false
                                                if (ok) quickText = ""
                                            }
                                        },
                                        colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                                    ) { Text(if (quickSaving) "..." else "Save", fontSize = 12.5.sp) }
                                }
                            }
                        }

                        // On This Day Strip
                        if (state.onThisDay.isNotEmpty()) {
                            item(key = "on_this_day") {
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = c.bgSurface,
                                    border = BorderStroke(1.dp, c.border),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(modifier = Modifier.padding(14.dp)) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            ArkiveIcon(ArkiveIconKind.CLOCK, size = 14.dp, tint = c.accent)
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Text("On this day in past years", color = c.textSecondary, fontSize = 12.5.sp, fontWeight = FontWeight.Medium)
                                        }
                                        Spacer(modifier = Modifier.height(8.dp))
                                        state.onThisDay.forEach { otd ->
                                            val yr = (otd.dateTag ?: otd.createdAt).take(4)
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clickable { onOpenPost(otd, listOf(otd.id)) }
                                                    .padding(vertical = 4.dp),
                                            ) {
                                                BadgePill(yr, c.accentDim, c.accent)
                                                Spacer(modifier = Modifier.width(8.dp))
                                                Text(otd.title.ifBlank { "Untitled" }, color = c.text, fontSize = 13.5.sp)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Pinned Horizontal Strip
                    if (isCurrentTab && !isFiltering && state.pinnedPosts.isNotEmpty()) {
                        item(key = "pinned_rail") {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Pinned", color = c.textMuted, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    items(state.pinnedPosts, key = { "pin_${it.id}" }) { pinPost ->
                                        Surface(
                                            shape = RoundedCornerShape(12.dp),
                                            color = c.bgSurface,
                                            border = BorderStroke(1.dp, c.border),
                                            modifier = Modifier
                                                .width(210.dp)
                                                .clickable { onOpenPost(pinPost, allOrderedIds) },
                                        ) {
                                            Column(modifier = Modifier.padding(12.dp)) {
                                                Row(verticalAlignment = Alignment.CenterVertically) {
                                                    ArkiveIcon(ArkiveIconKind.PIN, size = 12.dp, tint = c.accent)
                                                    Spacer(modifier = Modifier.width(5.dp))
                                                    Text(pinPost.title.ifBlank { "Untitled" }, color = c.text, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                                                }
                                                if (pinPost.subtitle.isNotBlank()) {
                                                    Spacer(modifier = Modifier.height(3.dp))
                                                    Text(pinPost.subtitle, color = c.textMuted, fontSize = 12.sp, maxLines = 1)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    if (!isCurrentTab || (state.feedLoading && state.posts.isEmpty())) {
                        item(key = "loading_placeholder") {
                            Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                                Text("Loading entries...", color = c.textMuted, fontSize = 13.5.sp)
                            }
                        }
                    } else if (state.feedError.isNotBlank() && state.posts.isEmpty()) {
                        item(key = "error_placeholder") {
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = c.bgSurface,
                                border = BorderStroke(1.dp, c.border),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    modifier = Modifier.padding(24.dp),
                                ) {
                                    Text(state.feedError, color = c.danger, fontSize = 13.5.sp)
                                    Spacer(modifier = Modifier.height(10.dp))
                                    OutlinedButton(onClick = { vm.refreshFeed() }) {
                                        Text("Retry", color = c.text)
                                    }
                                }
                            }
                        }
                    } else if (state.posts.isEmpty()) {
                        item(key = "empty_placeholder") {
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = c.bgSurface,
                                border = BorderStroke(1.dp, c.border),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    modifier = Modifier.padding(28.dp),
                                ) {
                                    Text(
                                        when (state.feedTab) {
                                            HomeFeedTab.DRAFTS -> "No saved drafts"
                                            HomeFeedTab.SCHEDULED -> "No scheduled entries"
                                            HomeFeedTab.ENTRIES -> if (isFiltering) "No matching entries" else "No entries yet"
                                        },
                                        color = c.text,
                                        fontSize = 16.sp,
                                        fontWeight = FontWeight.Medium,
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    if (!isFiltering && state.feedTab == HomeFeedTab.ENTRIES) {
                                        Button(
                                            onClick = onCreateNew,
                                            colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                                        ) { Text("Write First Entry") }
                                    }
                                }
                            }
                        }
                    } else {
                        items(state.posts, key = { it.id }) { post ->
                            PostCardItem(
                                post = post,
                                canManage = post.userId == state.user?.id,
                                selectable = selectMode && post.userId == state.user?.id,
                                selected = post.id in selectedIds,
                                onToggleSelect = {
                                    selectedIds = if (post.id in selectedIds) selectedIds - post.id else selectedIds + post.id
                                },
                                onOpen = { onOpenPost(post, allOrderedIds) },
                                onTogglePin = { vm.togglePin(post) },
                                onMoveToTrash = { vm.movePostToTrash(post) },
                                onTagClick = { tag ->
                                    vm.setTagFilter(if (state.selectedTagFilter?.id == tag.id) null else tag)
                                },
                            )
                        }

                        if (state.hasMorePosts) {
                            item(key = "load_more") {
                                Box(modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                                    OutlinedButton(
                                        onClick = { vm.loadMoreFeed() },
                                        border = BorderStroke(1.dp, c.border),
                                    ) {
                                        Text("Load more entries", color = c.textSecondary)
                                    }
                                }
                            }
                        }
                    }

                    item { Spacer(modifier = Modifier.height(80.dp)) }
                }
            }
        }
    }

    if (showStreakDialog && state.momentum != null) {
        val mom = state.momentum!!
        val goal = mom.nextMilestone?.takeIf { it.metric == "longestStreak" }?.target?.coerceAtLeast(1) ?: 7
        val targetFraction = (mom.currentStreak.toFloat() / goal.toFloat()).coerceIn(0f, 1f)
        val animatedSweep by animateFloatAsState(
            targetValue = targetFraction * 360f,
            animationSpec = tween(durationMillis = 680, easing = FastOutSlowInEasing),
            label = "streak_arc",
        )
        AlertDialog(
            onDismissRequest = { showStreakDialog = false },
            containerColor = c.bgSurface,
            title = { Text("Streaks & Achievements", color = c.text, fontWeight = FontWeight.SemiBold) },
            text = {
                Column(
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.heightIn(max = 420.dp).verticalScroll(rememberScrollState()),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Box(modifier = Modifier.size(72.dp), contentAlignment = Alignment.Center) {
                            Canvas(modifier = Modifier.size(72.dp)) {
                                drawArc(
                                    color = c.border,
                                    startAngle = -90f,
                                    sweepAngle = 360f,
                                    useCenter = false,
                                    style = Stroke(width = 6.dp.toPx(), cap = StrokeCap.Round),
                                )
                                drawArc(
                                    color = c.accent,
                                    startAngle = -90f,
                                    sweepAngle = animatedSweep,
                                    useCenter = false,
                                    style = Stroke(width = 6.dp.toPx(), cap = StrokeCap.Round),
                                )
                            }
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("${mom.currentStreak}d", color = c.text, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                                Text("streak", color = c.textMuted, fontSize = 10.sp)
                            }
                        }
                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text("Best: ${mom.longestStreak}d · Total: ${mom.totalEntries}", color = c.text, fontSize = 13.5.sp, fontWeight = FontWeight.Medium)
                            Text(
                                mom.nextMilestone?.let { "Next: ${it.title} (${it.progress}/${it.target})" }
                                    ?: "All milestones unlocked",
                                color = c.textSecondary,
                                fontSize = 12.sp,
                            )
                        }
                    }

                    mom.achievements.forEach { ach ->
                        val frac = if (ach.target > 0) (ach.progress.toFloat() / ach.target.toFloat()).coerceIn(0f, 1f) else 0f
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = if (ach.unlocked) c.accentDim else c.bgElevated,
                            border = BorderStroke(1.dp, if (ach.unlocked) c.accent else c.border),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(modifier = Modifier.padding(11.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                                    Text(ach.title, color = c.text, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                    Text(
                                        if (ach.unlocked) "Unlocked" else "${ach.progress}/${ach.target}",
                                        color = if (ach.unlocked) c.accent else c.textMuted,
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                }
                                Text(ach.description, color = c.textSecondary, fontSize = 11.5.sp)
                                LinearProgressIndicator(
                                    progress = { frac },
                                    color = if (ach.unlocked) c.accent else c.textMuted,
                                    trackColor = c.border,
                                    modifier = Modifier.fillMaxWidth().height(4.dp).clip(RoundedCornerShape(999.dp)),
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showStreakDialog = false }) { Text("Close", color = c.accent) }
            },
        )
    }
}
