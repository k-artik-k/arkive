package app.arkive.diary.ui.screens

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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.arkive.diary.data.model.CalendarPost
import app.arkive.diary.data.model.CalendarStats
import app.arkive.diary.ui.ArkiveViewModel
import app.arkive.diary.ui.MainUiState
import app.arkive.diary.ui.components.ArkiveIcon
import app.arkive.diary.ui.components.ArkiveIconKind
import app.arkive.diary.ui.components.BadgePill
import app.arkive.diary.ui.components.ThemedDatePickerDialog
import app.arkive.diary.ui.components.formatDisplayDate
import app.arkive.diary.ui.theme.LocalArkiveColors
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.time.format.TextStyle
import java.util.Locale

@Composable
fun PersonalCalendarScreen(
    state: MainUiState,
    vm: ArkiveViewModel,
    onOpenPost: (String) -> Unit,
    onWriteForDate: (String) -> Unit,
) {
    LaunchedEffect(state.user?.id) {
        if (state.user != null) vm.loadPersonalCalendar(state.calYear, state.calIncludeAll)
    }

    CalendarSharedGridScreen(
        title = "Personal Calendar",
        year = state.calYear,
        years = state.calYears,
        activeYears = state.calActiveYears,
        posts = state.calPosts,
        stats = state.calStats,
        includeAll = state.calIncludeAll,
        showIncludeAllToggle = true,
        loading = state.calLoading,
        canCreate = true,
        onChangeYear = { vm.loadPersonalCalendar(it, state.calIncludeAll) },
        onToggleIncludeAll = { vm.loadPersonalCalendar(state.calYear, !state.calIncludeAll) },
        onRefresh = { vm.loadPersonalCalendar(state.calYear, state.calIncludeAll) },
        onOpenPost = onOpenPost,
        onWriteForDate = onWriteForDate,
    )
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun CalendarSharedGridScreen(
    title: String?,
    year: Int,
    years: List<Int>,
    activeYears: List<Int>,
    posts: List<CalendarPost>,
    stats: CalendarStats,
    includeAll: Boolean,
    showIncludeAllToggle: Boolean,
    loading: Boolean,
    canCreate: Boolean,
    onChangeYear: (Int) -> Unit,
    onToggleIncludeAll: () -> Unit,
    onRefresh: () -> Unit,
    onOpenPost: (String) -> Unit,
    onWriteForDate: (String) -> Unit,
) {
    val c = LocalArkiveColors.current
    val today = remember { LocalDate.now() }
    val todayStr = remember(today) { today.format(DateTimeFormatter.ISO_LOCAL_DATE) }
    val sortedYears = remember(years) { years.filter { it <= today.year }.sorted() }
    val minY = sortedYears.firstOrNull() ?: 1970
    val maxY = sortedYears.lastOrNull() ?: today.year

    var showYearMenu by remember { mutableStateOf(false) }
    var showJumpPicker by remember { mutableStateOf(false) }
    var selectedDate by remember { mutableStateOf("") }

    val postsByDate = remember(posts) { posts.groupBy { it.dateTag } }
    val activeYearSet = remember(activeYears) { activeYears.toSet() }

    PullToRefreshBox(
        isRefreshing = loading,
        onRefresh = onRefresh,
        modifier = Modifier.fillMaxSize().background(c.bg),
    ) {
        LazyColumn(
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            item(key = "cal_header") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (title != null) {
                        Text(title, color = c.text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
                    }
                    Text(
                        "${stats.totalEntries} entries · ${stats.activeDays} active days · Longest streak: ${stats.longestStreak}d",
                        color = c.textSecondary,
                        fontSize = 12.5.sp,
                    )

                    if (activeYears.isNotEmpty()) {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(activeYears.sorted()) { ay ->
                                val active = ay == year
                                Surface(
                                    shape = RoundedCornerShape(999.dp),
                                    color = if (active) c.accent else c.bgSurface,
                                    border = BorderStroke(1.dp, if (active) c.accent else c.border),
                                    modifier = Modifier.clickable { onChangeYear(ay) },
                                ) {
                                    Text(
                                        "$ay",
                                        color = if (active) c.accentContrast else c.textSecondary,
                                        fontSize = 12.sp,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                    )
                                }
                            }
                        }
                    }

                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        if (showIncludeAllToggle) {
                            OutlinedButton(
                                onClick = onToggleIncludeAll,
                                border = BorderStroke(1.dp, if (includeAll) c.accent else c.border),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                            ) {
                                Text(if (includeAll) "All entries" else "Dated only", color = c.text, fontSize = 12.sp)
                            }
                        }

                        OutlinedButton(
                            onClick = { showJumpPicker = true },
                            border = BorderStroke(1.dp, c.border),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                        ) {
                            Text("Read date...", color = c.text, fontSize = 12.sp)
                        }

                        Row(verticalAlignment = Alignment.CenterVertically) {
                            OutlinedButton(
                                enabled = year > minY,
                                onClick = { onChangeYear((year - 1).coerceAtLeast(minY)) },
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            ) { ArkiveIcon(ArkiveIconKind.CHEVRON_LEFT, size = 14.dp, tint = c.text) }

                            Box(modifier = Modifier.padding(horizontal = 4.dp)) {
                                OutlinedButton(
                                    onClick = { showYearMenu = true },
                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                ) { Text("$year", color = c.text, fontSize = 13.sp, fontWeight = FontWeight.SemiBold) }

                                DropdownMenu(
                                    expanded = showYearMenu,
                                    onDismissRequest = { showYearMenu = false },
                                    modifier = Modifier.background(c.bgSurface).heightIn(max = 260.dp),
                                ) {
                                    sortedYears.forEach { yOpt ->
                                        DropdownMenuItem(
                                            text = {
                                                Text(
                                                    if (yOpt in activeYearSet) "$yOpt ·" else "$yOpt",
                                                    color = if (yOpt == year) c.accent else c.text,
                                                )
                                            },
                                            onClick = {
                                                onChangeYear(yOpt)
                                                showYearMenu = false
                                            },
                                        )
                                    }
                                }
                            }

                            OutlinedButton(
                                enabled = year < maxY,
                                onClick = { onChangeYear((year + 1).coerceAtMost(maxY)) },
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            ) { ArkiveIcon(ArkiveIconKind.CHEVRON_RIGHT, size = 14.dp, tint = c.text) }
                        }
                    }
                }
            }

            items((1..12).toList(), key = { "month_$it" }) { monthNum ->
                val ym = YearMonth.of(year, monthNum)
                val firstOffset = ym.atDay(1).dayOfWeek.value % 7
                val days = ym.lengthOfMonth()

                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = c.bgSurface,
                    border = BorderStroke(1.dp, c.border),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Text(
                            "${ym.month.getDisplayName(TextStyle.FULL, Locale.US)} $year",
                            color = c.text,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Row(modifier = Modifier.fillMaxWidth()) {
                            listOf("S", "M", "T", "W", "T", "F", "S").forEach { d ->
                                Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.Center) {
                                    Text(d, color = c.textMuted, fontSize = 10.5.sp)
                                }
                            }
                        }
                        Spacer(modifier = Modifier.height(4.dp))

                        val totalCells = firstOffset + days
                        val rows = (totalCells + 6) / 7
                        for (r in 0 until rows) {
                            Row(modifier = Modifier.fillMaxWidth()) {
                                for (col in 0 until 7) {
                                    val cellIndex = r * 7 + col
                                    val dayNum = cellIndex - firstOffset + 1
                                    if (dayNum < 1 || dayNum > days) {
                                        Spacer(modifier = Modifier.weight(1f).height(34.dp))
                                    } else {
                                        val iso = "%04d-%02d-%02d".format(year, monthNum, dayNum)
                                        val count = postsByDate[iso]?.size ?: 0
                                        val bgColor = when {
                                            count >= 3 -> c.accent
                                            count == 2 -> c.accent.copy(alpha = 0.65f)
                                            count == 1 -> c.accent.copy(alpha = 0.35f)
                                            else -> c.bgElevated
                                        }
                                        val fgColor = if (count >= 2) c.accentContrast else c.textSecondary
                                        Box(
                                            modifier = Modifier
                                                .weight(1f)
                                                .padding(2.dp)
                                                .height(32.dp)
                                                .clip(RoundedCornerShape(7.dp))
                                                .background(bgColor)
                                                .let { m -> if (iso == todayStr) m.border(1.dp, c.accent, RoundedCornerShape(7.dp)) else m }
                                                .clickable { selectedDate = iso },
                                            contentAlignment = Alignment.Center,
                                        ) {
                                            Text("$dayNum", color = fgColor, fontSize = 12.sp, fontWeight = if (count > 0) FontWeight.SemiBold else FontWeight.Normal)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            item { Spacer(modifier = Modifier.height(64.dp)) }
        }
    }

    if (showJumpPicker) {
        ThemedDatePickerDialog(
            title = "Jump to Date",
            initialDate = runCatching { LocalDate.parse(selectedDate) }.getOrNull(),
            includeTime = false,
            disableFuture = true,
            onSelect = { d, _ ->
                if (d.year != year) onChangeYear(d.year)
                selectedDate = d.format(DateTimeFormatter.ISO_LOCAL_DATE)
            },
            onDismiss = { showJumpPicker = false },
        )
    }

    if (selectedDate.isNotBlank()) {
        val dayEntries = postsByDate[selectedDate].orEmpty()
        ModalBottomSheet(
            onDismissRequest = { selectedDate = "" },
            containerColor = c.bgSurface,
        ) {
            Column(
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp),
            ) {
                Text(formatDisplayDate(selectedDate), color = c.text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                if (dayEntries.isEmpty()) {
                    Text("No entries recorded on this date.", color = c.textMuted, fontSize = 13.5.sp)
                } else {
                    dayEntries.forEach { entry ->
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = c.bgElevated,
                            border = BorderStroke(1.dp, c.border),
                            modifier = Modifier.fillMaxWidth().clickable {
                                selectedDate = ""
                                onOpenPost(entry.id)
                            },
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(entry.title.ifBlank { "Untitled" }, color = c.text, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                    if (entry.isLocked) BadgePill("Locked", c.bgSurface, c.textMuted)
                                    if (entry.isTimeLocked) BadgePill("Sealed", c.bgSurface, c.textMuted)
                                }
                                if (entry.subtitle.isNotBlank()) {
                                    Spacer(modifier = Modifier.height(2.dp))
                                    Text(entry.subtitle, color = c.textSecondary, fontSize = 12.5.sp, fontStyle = FontStyle.Italic)
                                }
                                if (entry.preview.isNotBlank()) {
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(entry.preview, color = c.textMuted, fontSize = 12.5.sp, maxLines = 2)
                                }
                            }
                        }
                    }
                }

                val allowCreate = canCreate && selectedDate <= todayStr
                Row(horizontalArrangement = Arrangement.End, modifier = Modifier.fillMaxWidth().padding(top = 6.dp, bottom = 18.dp)) {
                    if (allowCreate) {
                        Button(
                            onClick = {
                                val target = selectedDate
                                selectedDate = ""
                                onWriteForDate(target)
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                        ) { Text("Write for this date") }
                        Spacer(modifier = Modifier.width(8.dp))
                    }
                    TextButton(onClick = { selectedDate = "" }) { Text("Close", color = c.textMuted) }
                }
            }
        }
    }
}
