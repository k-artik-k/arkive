package app.arkive.diary.ui.components

import android.media.MediaPlayer
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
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
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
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
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.core.text.HtmlCompat
import app.arkive.diary.data.api.ArkiveApiClient
import app.arkive.diary.data.model.Post
import app.arkive.diary.data.model.Tag
import app.arkive.diary.ui.theme.LocalArkiveColors
import app.arkive.diary.ui.theme.parseHexColorOrDefault
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

fun stripHtmlPlain(html: String?): String {
    if (html.isNullOrBlank()) return ""
    return HtmlCompat.fromHtml(html, HtmlCompat.FROM_HTML_MODE_COMPACT)
        .toString()
        .replace('\uFFFC', ' ')
        .replace(Regex("\\s+"), " ")
        .trim()
}

fun formatDisplayDate(isoOrDate: String?): String {
    if (isoOrDate.isNullOrBlank()) return ""
    val dayPart = isoOrDate.take(10)
    return try {
        val ld = LocalDate.parse(dayPart)
        ld.format(DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.US))
    } catch (_: Exception) {
        dayPart
    }
}

fun formatDateTimeLocalFriendly(iso: String?): String {
    if (iso.isNullOrBlank()) return ""
    return try {
        val zdt = Instant.parse(iso).atZone(ZoneId.systemDefault())
        zdt.format(DateTimeFormatter.ofPattern("MMM d, yyyy · HH:mm", Locale.US))
    } catch (_: Exception) {
        iso.take(16).replace('T', ' ')
    }
}

fun buildAscendingYearRange(minYear: Int = 1970, maxYear: Int = LocalDate.now().year): List<Int> {
    val safeMin = minYear.coerceAtMost(maxYear)
    return (safeMin..maxYear).toList()
}

@Composable
fun TagPillView(
    tag: Tag,
    onClick: (() -> Unit)? = null,
    onRemove: (() -> Unit)? = null,
) {
    val pillBg = parseHexColorOrDefault(tag.pillColor, LocalArkiveColors.current.bgElevated)
    val pillFg = parseHexColorOrDefault(tag.textColor, LocalArkiveColors.current.text)
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = pillBg,
        modifier = if (onClick != null) Modifier.clickable { onClick() } else Modifier,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
        ) {
            Text(
                text = "#${tag.name}",
                color = pillFg,
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Medium,
            )
            if (onRemove != null) {
                Spacer(modifier = Modifier.width(4.dp))
                Text(
                    text = "×",
                    color = pillFg,
                    fontSize = 13.sp,
                    modifier = Modifier.clickable { onRemove() },
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PostCardItem(
    post: Post,
    canManage: Boolean,
    showAuthor: Boolean = false,
    selectable: Boolean = false,
    selected: Boolean = false,
    onToggleSelect: () -> Unit = {},
    onOpen: () -> Unit,
    onTogglePin: () -> Unit,
    onMoveToTrash: () -> Unit,
    onTagClick: (Tag) -> Unit = {},
) {
    val c = LocalArkiveColors.current

    @Composable
    fun CardContent() {
        Surface(
            shape = RoundedCornerShape(14.dp),
            color = if (selected) c.accentDim else c.bgSurface,
            border = BorderStroke(1.dp, if (selected) c.accent else c.border),
            modifier = Modifier
                .fillMaxWidth()
                .clickable { if (selectable) onToggleSelect() else onOpen() },
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = post.title.ifBlank { "Untitled" },
                        color = c.text,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    if (post.isPinned) {
                        ArkiveIcon(ArkiveIconKind.PIN, size = 14.dp, tint = c.accent)
                    }
                    if (post.passphraseHash != null) {
                        ArkiveIcon(ArkiveIconKind.LOCK, size = 14.dp, tint = c.textMuted)
                    }
                }

                if (post.isDraft || post.isScheduled || post.isTimeLocked) {
                    Spacer(modifier = Modifier.height(6.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (post.isDraft) {
                            BadgePill("Draft", c.bgElevated, c.textMuted)
                        }
                        if (post.isScheduled && !post.scheduledAt.isNullOrBlank()) {
                            BadgePill("Scheduled · ${formatDateTimeLocalFriendly(post.scheduledAt)}", c.accentDim, c.accent)
                        }
                        if (post.isTimeLocked && !post.unlockAt.isNullOrBlank()) {
                            BadgePill("Sealed until ${formatDisplayDate(post.unlockAt)}", c.bgElevated, c.textSecondary)
                        }
                    }
                }

                if (!post.isTimeLocked && post.subtitle.isNotBlank()) {
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = post.subtitle,
                        color = c.textSecondary,
                        fontSize = 13.sp,
                        fontStyle = FontStyle.Italic,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                val preview = when {
                    post.isTimeLocked -> "Time-locked letter sealed until ${formatDisplayDate(post.unlockAt)}."
                    post.passphraseHash != null -> "Protected entry — enter passphrase to read."
                    else -> stripHtmlPlain(post.body)
                }
                if (preview.isNotBlank()) {
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = preview,
                        color = c.textMuted,
                        fontSize = 13.5.sp,
                        lineHeight = 19.sp,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                Spacer(modifier = Modifier.height(10.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    post.postTags.mapNotNull { it.tags }.forEach { tag ->
                        TagPillView(tag = tag, onClick = { onTagClick(tag) })
                    }
                    post.spaces?.let { sp ->
                        BadgePill(sp.name, c.bgElevated, c.textSecondary)
                    }
                    if (showAuthor && post.author != null) {
                        BadgePill("@${post.author.username}", c.bgElevated, c.textMuted)
                    }
                    if (!post.vanishAt.isNullOrBlank()) {
                        BadgePill("Vanishes ${formatDisplayDate(post.vanishAt)}", c.bgElevated, c.danger)
                    }
                    val shownDate = formatDisplayDate(post.dateTag ?: post.publishedAt ?: post.createdAt)
                    if (shownDate.isNotBlank()) {
                        Text(
                            text = shownDate,
                            color = c.textMuted,
                            fontSize = 11.5.sp,
                            modifier = Modifier.align(Alignment.CenterVertically),
                        )
                    }
                }
            }
        }
    }

    if (!canManage || selectable) {
        CardContent()
        return
    }

    val dismissState = rememberSwipeToDismissBoxState(
        confirmValueChange = { value ->
            when (value) {
                SwipeToDismissBoxValue.StartToEnd -> {
                    onTogglePin()
                    false
                }
                SwipeToDismissBoxValue.EndToStart -> {
                    onMoveToTrash()
                    false
                }
                SwipeToDismissBoxValue.Settled -> false
            }
        }
    )

    SwipeToDismissBox(
        state = dismissState,
        backgroundContent = {
            val dir = dismissState.dismissDirection
            val bg = when (dir) {
                SwipeToDismissBoxValue.StartToEnd -> c.accentDim
                SwipeToDismissBoxValue.EndToStart -> c.danger.copy(alpha = 0.16f)
                SwipeToDismissBoxValue.Settled -> Color.Transparent
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(92.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(bg)
                    .padding(horizontal = 20.dp),
            ) {
                if (dir == SwipeToDismissBoxValue.StartToEnd) {
                    Row(
                        modifier = Modifier.align(Alignment.CenterStart),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        ArkiveIcon(ArkiveIconKind.PIN, size = 16.dp, tint = c.accent)
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(if (post.isPinned) "Unpin" else "Pin", color = c.accent, fontWeight = FontWeight.Medium)
                    }
                }
                if (dir == SwipeToDismissBoxValue.EndToStart) {
                    Row(
                        modifier = Modifier.align(Alignment.CenterEnd),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Trash", color = c.danger, fontWeight = FontWeight.Medium)
                        Spacer(modifier = Modifier.width(6.dp))
                        ArkiveIcon(ArkiveIconKind.TRASH, size = 16.dp, tint = c.danger)
                    }
                }
            }
        },
        content = { CardContent() },
    )
}

@Composable
fun BadgePill(text: String, bg: Color, fg: Color) {
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = bg,
    ) {
        Text(
            text = text,
            color = fg,
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium,
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp),
        )
    }
}

sealed class BodySegment {
    data class TextBlock(val text: String) : BodySegment()
    data class ImageBlock(val src: String) : BodySegment()
    data class AudioBlock(val src: String) : BodySegment()
}

fun splitRichBodySegments(html: String): List<BodySegment> {
    if (html.isBlank()) return emptyList()
    val mediaRegex = Regex("""(<img[^>]+src=["']([^"']+)["'][^>]*>|<audio[^>]+src=["']([^"']+)["'][^>]*>.*?</audio>)""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
    val result = mutableListOf<BodySegment>()
    var cursor = 0
    for (match in mediaRegex.findAll(html)) {
        if (match.range.first > cursor) {
            val txt = stripHtmlPlain(html.substring(cursor, match.range.first))
            if (txt.isNotBlank()) result += BodySegment.TextBlock(txt)
        }
        val imgSrc = match.groupValues.getOrNull(2).orEmpty()
        val audioSrc = match.groupValues.getOrNull(3).orEmpty()
        if (imgSrc.isNotBlank()) result += BodySegment.ImageBlock(imgSrc)
        else if (audioSrc.isNotBlank()) result += BodySegment.AudioBlock(audioSrc)
        cursor = match.range.last + 1
    }
    if (cursor < html.length) {
        val tail = stripHtmlPlain(html.substring(cursor))
        if (tail.isNotBlank()) result += BodySegment.TextBlock(tail)
    }
    return result
}

@Composable
fun RichPostBodyView(
    html: String,
    apiClient: ArkiveApiClient,
    onImageClick: (String) -> Unit,
) {
    val c = LocalArkiveColors.current
    val segments = remember(html) { splitRichBodySegments(html) }

    if (segments.isEmpty()) {
        Text("No content.", color = c.textMuted, fontSize = 14.sp)
        return
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        segments.forEach { seg ->
            when (seg) {
                is BodySegment.TextBlock -> {
                    Text(
                        text = seg.text,
                        color = c.text,
                        fontFamily = c.bodyFontFamily,
                        fontSize = 15.5.sp,
                        lineHeight = 25.sp,
                    )
                }
                is BodySegment.ImageBlock -> {
                    var bmp by remember(seg.src) { mutableStateOf<android.graphics.Bitmap?>(null) }
                    LaunchedEffect(seg.src) {
                        bmp = apiClient.loadBitmap(seg.src)
                    }
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = c.bgElevated,
                        border = BorderStroke(1.dp, c.border),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onImageClick(seg.src) },
                    ) {
                        val loaded = bmp
                        if (loaded != null) {
                            Image(
                                bitmap = loaded.asImageBitmap(),
                                contentDescription = "Entry image",
                                contentScale = ContentScale.FillWidth,
                                modifier = Modifier.fillMaxWidth().heightIn(max = 360.dp),
                            )
                        } else {
                            Box(
                                modifier = Modifier.fillMaxWidth().height(120.dp),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text("Loading photo...", color = c.textMuted, fontSize = 12.sp)
                            }
                        }
                    }
                }
                is BodySegment.AudioBlock -> {
                    VoiceMemoPlayer(src = apiClient.resolveMediaUrl(seg.src))
                }
            }
        }
    }
}

@Composable
fun VoiceMemoPlayer(src: String) {
    val c = LocalArkiveColors.current
    var playing by remember { mutableStateOf(false) }
    var player by remember { mutableStateOf<MediaPlayer?>(null) }

    DisposableEffect(src) {
        onDispose {
            runCatching { player?.release() }
            player = null
        }
    }

    Surface(
        shape = RoundedCornerShape(12.dp),
        color = c.bgElevated,
        border = BorderStroke(1.dp, c.border),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
        ) {
            Button(
                onClick = {
                    if (playing) {
                        runCatching { player?.pause() }
                        playing = false
                    } else {
                        try {
                            val mp = player ?: MediaPlayer().apply {
                                setDataSource(src)
                                setOnCompletionListener { playing = false }
                                prepare()
                            }
                            player = mp
                            mp.start()
                            playing = true
                        } catch (_: Exception) {
                            playing = false
                        }
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
            ) {
                Text(if (playing) "Pause" else "Play Memo", fontSize = 12.5.sp)
            }
            Spacer(modifier = Modifier.width(12.dp))
            Text("Voice attachment", color = c.textSecondary, fontSize = 13.sp)
        }
    }
}

/**
 * Custom themed calendar/time picker supporting:
 * - Ascending years capped dynamically at LocalDate.now().year (when !disablePast)
 * - disableFuture (strictly blocks days/months after today for diary entries)
 * - disablePast + hour/minute selector (for Scheduled Posts, Future Me, Vanish custom)
 */
@Composable
fun ThemedDatePickerDialog(
    title: String,
    initialDate: LocalDate? = null,
    initialTime: LocalTime? = null,
    includeTime: Boolean = false,
    disableFuture: Boolean = false,
    disablePast: Boolean = false,
    onSelect: (LocalDate, LocalTime) -> Unit,
    onClear: (() -> Unit)? = null,
    onDismiss: () -> Unit,
) {
    val c = LocalArkiveColors.current
    val today = remember { LocalDate.now() }
    val nowTime = remember { LocalTime.now() }
    val defaultDate = initialDate ?: today

    var viewYear by remember { mutableIntStateOf(defaultDate.year.coerceIn(1970, if (disablePast) today.year + 12 else today.year)) }
    var viewMonth by remember { mutableIntStateOf(defaultDate.monthValue) }
    var pickedDate by remember { mutableStateOf(defaultDate) }
    var pickedHour by remember { mutableIntStateOf(initialTime?.hour ?: if (disablePast) 9 else 12) }
    var pickedMinute by remember { mutableIntStateOf(initialTime?.minute ?: 0) }
    var showYearMenu by remember { mutableStateOf(false) }

    val yearList = remember(disablePast) {
        if (disablePast) buildAscendingYearRange(today.year, today.year + 12)
        else buildAscendingYearRange(1970, today.year)
    }
    val maxYear = yearList.last()
    val minYear = yearList.first()

    val ym = YearMonth.of(viewYear, viewMonth)
    val daysInMonth = ym.lengthOfMonth()
    val firstOffset = ym.atDay(1).dayOfWeek.value % 7

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(16.dp),
            color = c.bgSurface,
            border = BorderStroke(1.dp, c.border),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(title, color = c.text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                Spacer(modifier = Modifier.height(10.dp))

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    TextButton(
                        onClick = {
                            if (viewMonth > 1) viewMonth -= 1
                            else if (viewYear > minYear) { viewYear -= 1; viewMonth = 12 }
                        },
                        enabled = viewYear > minYear || viewMonth > 1,
                    ) {
                        ArkiveIcon(ArkiveIconKind.CHEVRON_LEFT, size = 16.dp, tint = c.text)
                    }

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            ym.month.getDisplayName(java.time.format.TextStyle.SHORT, Locale.US),
                            color = c.text,
                            fontWeight = FontWeight.Medium,
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Box {
                            OutlinedButton(
                                onClick = { showYearMenu = true },
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                border = BorderStroke(1.dp, c.border),
                            ) {
                                Text("$viewYear", color = c.text, fontSize = 13.sp)
                            }
                            DropdownMenu(
                                expanded = showYearMenu,
                                onDismissRequest = { showYearMenu = false },
                                modifier = Modifier.background(c.bgSurface).heightIn(max = 260.dp),
                            ) {
                                yearList.forEach { yr ->
                                    DropdownMenuItem(
                                        text = {
                                            Text(
                                                yr.toString(),
                                                color = if (yr == viewYear) c.accent else c.text,
                                                fontWeight = if (yr == viewYear) FontWeight.SemiBold else FontWeight.Normal,
                                            )
                                        },
                                        onClick = {
                                            viewYear = yr
                                            if (disableFuture && yr == today.year && viewMonth > today.monthValue) {
                                                viewMonth = today.monthValue
                                            }
                                            showYearMenu = false
                                        },
                                    )
                                }
                            }
                        }
                    }

                    val atMaxMonth = disableFuture && (viewYear > today.year || (viewYear == today.year && viewMonth >= today.monthValue))
                    TextButton(
                        onClick = {
                            if (viewMonth < 12) viewMonth += 1
                            else if (viewYear < maxYear) { viewYear += 1; viewMonth = 1 }
                        },
                        enabled = !atMaxMonth && (viewYear < maxYear || viewMonth < 12),
                    ) {
                        ArkiveIcon(ArkiveIconKind.CHEVRON_RIGHT, size = 16.dp, tint = c.text)
                    }
                }

                Row(modifier = Modifier.fillMaxWidth()) {
                    listOf("Su", "Mo", "Tu", "We", "Th", "Fr", "Sa").forEach { wd ->
                        Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.Center) {
                            Text(wd, color = c.textMuted, fontSize = 11.5.sp)
                        }
                    }
                }
                Spacer(modifier = Modifier.height(6.dp))

                LazyVerticalGrid(
                    columns = GridCells.Fixed(7),
                    modifier = Modifier.fillMaxWidth().height(216.dp),
                ) {
                    items(firstOffset) { Box(Modifier.size(34.dp)) }
                    items(daysInMonth) { idx ->
                        val day = idx + 1
                        val cell = LocalDate.of(viewYear, viewMonth, day)
                        val disabled = (disableFuture && cell.isAfter(today)) || (disablePast && cell.isBefore(today))
                        val isSelected = cell == pickedDate
                        Box(
                            modifier = Modifier
                                .padding(2.dp)
                                .size(32.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (isSelected) c.accent else Color.Transparent)
                                .let { if (!disabled) it.clickable { pickedDate = cell } else it },
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = "$day",
                                color = when {
                                    isSelected -> c.accentContrast
                                    disabled -> c.textMuted.copy(alpha = 0.28f)
                                    else -> c.text
                                },
                                fontSize = 12.5.sp,
                                fontWeight = if (cell == today || isSelected) FontWeight.SemiBold else FontWeight.Normal,
                            )
                        }
                    }
                }

                if (includeTime) {
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Time", color = c.textSecondary, fontSize = 13.sp)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            OutlinedButton(
                                onClick = { pickedHour = (pickedHour + 23) % 24 },
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                            ) { Text("-", color = c.text) }
                            Text(
                                " %02d ".format(pickedHour),
                                color = c.text,
                                fontWeight = FontWeight.SemiBold,
                            )
                            OutlinedButton(
                                onClick = { pickedHour = (pickedHour + 1) % 24 },
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                            ) { Text("+", color = c.text) }
                            Text(":", color = c.textMuted, modifier = Modifier.padding(horizontal = 4.dp))
                            OutlinedButton(
                                onClick = { pickedMinute = (pickedMinute + 55) % 60 },
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                            ) { Text("-", color = c.text) }
                            Text(
                                " %02d ".format(pickedMinute),
                                color = c.text,
                                fontWeight = FontWeight.SemiBold,
                            )
                            OutlinedButton(
                                onClick = { pickedMinute = (pickedMinute + 5) % 60 },
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                            ) { Text("+", color = c.text) }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(10.dp))
                Row(
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row {
                        if (!disablePast) {
                            TextButton(onClick = { pickedDate = today; viewYear = today.year; viewMonth = today.monthValue }) {
                                Text("Today", color = c.accent)
                            }
                        } else {
                            TextButton(onClick = {
                                val tom = today.plusDays(1)
                                pickedDate = tom; viewYear = tom.year; viewMonth = tom.monthValue; pickedHour = 9; pickedMinute = 0
                            }) {
                                Text("Tomorrow", color = c.accent)
                            }
                        }
                        if (onClear != null) {
                            TextButton(onClick = { onClear(); onDismiss() }) {
                                Text("Clear", color = c.textMuted)
                            }
                        }
                    }
                    val invalidPastDateTime = disablePast && includeTime &&
                        LocalDateTime.of(pickedDate, LocalTime.of(pickedHour, pickedMinute)) <= LocalDateTime.of(today, nowTime)
                    Row {
                        TextButton(onClick = onDismiss) { Text("Cancel", color = c.textMuted) }
                        Button(
                            enabled = !invalidPastDateTime && !(disableFuture && pickedDate.isAfter(today)),
                            onClick = {
                                onSelect(pickedDate, LocalTime.of(pickedHour, pickedMinute))
                                onDismiss()
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                        ) { Text("Apply") }
                    }
                }
            }
        }
    }
}

@Composable
fun AvatarPreviewDialog(
    username: String,
    avatarUrl: String?,
    identiconSeed: String,
    apiClient: ArkiveApiClient,
    onDismiss: () -> Unit,
) {
    val c = LocalArkiveColors.current
    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(20.dp),
            color = c.bgSurface,
            border = BorderStroke(1.dp, c.border),
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.padding(24.dp),
            ) {
                IdenticonAvatar(
                    avatarUrl = avatarUrl,
                    identiconSeed = identiconSeed,
                    apiClient = apiClient,
                    size = 180.dp,
                )
                Spacer(modifier = Modifier.height(14.dp))
                Text("@$username", color = c.text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                Spacer(modifier = Modifier.height(12.dp))
                TextButton(onClick = onDismiss) {
                    Text("Close", color = c.accent)
                }
            }
        }
    }
}

@Composable
fun PassphraseUnlockDialog(
    hasRecovery: Boolean,
    errorText: String,
    busy: Boolean,
    onUnlockPassphrase: (String) -> Unit,
    onRecoverCredentials: (password: String?, recoveryCode: String?) -> Unit,
    onDismiss: () -> Unit,
) {
    val c = LocalArkiveColors.current
    var recoverMode by remember { mutableStateOf(false) }
    var passphrase by remember { mutableStateOf("") }
    var accountPassword by remember { mutableStateOf("") }
    var recoveryCode by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = c.bgSurface,
        title = { Text(if (recoverMode) "Recover locked entry" else "Unlock entry", color = c.text) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (!recoverMode) {
                    OutlinedTextField(
                        value = passphrase,
                        onValueChange = { passphrase = it },
                        label = { Text("Entry passphrase") },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (hasRecovery) {
                        TextButton(onClick = { recoverMode = true }) {
                            Text("Forgot post passphrase?", color = c.accent)
                        }
                    }
                } else {
                    Text(
                        "Enter either your account password OR your ARK recovery code to decrypt this entry.",
                        color = c.textMuted,
                        fontSize = 12.5.sp,
                    )
                    OutlinedTextField(
                        value = accountPassword,
                        onValueChange = { accountPassword = it },
                        label = { Text("Account password (optional)") },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = recoveryCode,
                        onValueChange = { recoveryCode = it },
                        label = { Text("Or ARK recovery code") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                if (errorText.isNotBlank()) {
                    Text(errorText, color = c.danger, fontSize = 12.5.sp)
                }
            }
        },
        confirmButton = {
            Button(
                enabled = !busy,
                onClick = {
                    if (!recoverMode) onUnlockPassphrase(passphrase)
                    else onRecoverCredentials(accountPassword.takeIf { it.isNotBlank() }, recoveryCode.takeIf { it.isNotBlank() })
                },
                colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
            ) {
                Text(if (busy) "Working..." else if (recoverMode) "Recover" else "Unlock")
            }
        },
        dismissButton = {
            TextButton(onClick = {
                if (recoverMode) recoverMode = false else onDismiss()
            }) { Text(if (recoverMode) "Back" else "Cancel", color = c.textMuted) }
        },
    )
}

@Composable
fun VanishReviewDialog(
    duePosts: List<Post>,
    onConfirmDelete: (Post) -> Unit,
    onKeepPost: (Post) -> Unit,
    onDismissAll: () -> Unit,
) {
    if (duePosts.isEmpty()) return
    val c = LocalArkiveColors.current
    val current = duePosts.first()

    AlertDialog(
        onDismissRequest = onDismissAll,
        containerColor = c.bgSurface,
        title = { Text("Confirm vanish (${duePosts.size} due)", color = c.text) },
        text = {
            Column(
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.verticalScroll(rememberScrollState()),
            ) {
                Text(
                    "\"${current.title.ifBlank { "Untitled" }}\" reached its vanish timer.",
                    color = c.text,
                    fontWeight = FontWeight.Medium,
                )
                Text(
                    "Move it to Trash (30-day recovery window) or turn off Vanish mode to keep it.",
                    color = c.textMuted,
                    fontSize = 13.sp,
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onConfirmDelete(current) },
                colors = ButtonDefaults.buttonColors(containerColor = c.danger, contentColor = Color.White),
            ) { Text("Move to Trash") }
        },
        dismissButton = {
            Row {
                TextButton(onClick = onDismissAll) { Text("Later", color = c.textMuted) }
                TextButton(onClick = { onKeepPost(current) }) { Text("Keep entry", color = c.accent) }
            }
        },
    )
}
