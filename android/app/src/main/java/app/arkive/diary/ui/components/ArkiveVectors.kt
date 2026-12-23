package app.arkive.diary.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.arkive.diary.data.api.ArkiveApiClient
import app.arkive.diary.ui.theme.LocalArkiveColors
import kotlinx.coroutines.delay
import java.nio.charset.StandardCharsets
import java.security.MessageDigest

enum class ArkiveIconKind {
    MENU, BACK, PLUS, SEARCH, CALENDAR, FOLDER, HOME, TRASH, SETTINGS,
    PIN, LOCK, SEALED, EDIT, SHARE, CHEVRON_LEFT, CHEVRON_RIGHT, CHECK, CLOSE,
    FINGERPRINT, IMAGE, CLOCK, TAG, PEOPLE, REFRESH, COPY, BOOK, BOLD, ITALIC,
    LIST, QUOTE, CODE, HEADING, MORE,
}

val DEFAULT_SPACE_ICONS = listOf(
    "icon:notebook" to "Notebook",
    "icon:book" to "Journal",
    "icon:feather" to "Quick",
    "icon:spark" to "Ideas",
    "icon:compass" to "Travel",
    "icon:lock" to "Private",
    "icon:home" to "Home",
    "icon:leaf" to "Calm",
)

@Composable
fun BookStackLogo(
    modifier: Modifier = Modifier,
    size: Dp = 32.dp,
    tint: Color = LocalArkiveColors.current.text,
    accent: Color = LocalArkiveColors.current.accent,
) {
    Canvas(modifier = modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val stroke = Stroke(width = w * 0.068f, cap = StrokeCap.Round, join = StrokeJoin.Round)

        // Bottom horizontal book
        drawRoundRect(
            color = tint,
            topLeft = Offset(w * 0.14f, h * 0.66f),
            size = Size(w * 0.72f, h * 0.21f),
            cornerRadius = CornerRadius(w * 0.05f, w * 0.05f),
            style = stroke,
        )
        drawLine(tint, Offset(w * 0.26f, h * 0.765f), Offset(w * 0.74f, h * 0.765f), strokeWidth = w * 0.045f, cap = StrokeCap.Round)

        // Middle tilted book (3D stack angle)
        drawRoundRect(
            color = tint,
            topLeft = Offset(w * 0.20f, h * 0.41f),
            size = Size(w * 0.60f, h * 0.19f),
            cornerRadius = CornerRadius(w * 0.05f, w * 0.05f),
            style = stroke,
        )

        // Top accent spine book
        drawRoundRect(
            color = accent,
            topLeft = Offset(w * 0.25f, h * 0.16f),
            size = Size(w * 0.50f, h * 0.19f),
            cornerRadius = CornerRadius(w * 0.05f, w * 0.05f),
            style = stroke,
        )
        drawLine(accent, Offset(w * 0.36f, h * 0.255f), Offset(w * 0.64f, h * 0.255f), strokeWidth = w * 0.045f, cap = StrokeCap.Round)
    }
}

@Composable
fun StartupBookSplash(onFinished: () -> Unit) {
    val c = LocalArkiveColors.current
    val progress = remember { Animatable(0f) }
    val alphaAnim = remember { Animatable(1f) }

    LaunchedEffect(Unit) {
        progress.animateTo(1f, tween(durationMillis = 680, easing = FastOutSlowInEasing))
        delay(220)
        alphaAnim.animateTo(0f, tween(durationMillis = 220))
        onFinished()
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(c.bg)
            .alpha(alphaAnim.value),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            val openFactor = progress.value
            Canvas(modifier = Modifier.size(64.dp)) {
                val w = size.width
                val h = size.height
                val stroke = Stroke(width = 3.6f, cap = StrokeCap.Round, join = StrokeJoin.Round)
                val cx = w / 2f
                val pageSpread = 0.36f * openFactor + 0.06f

                val leftPath = Path().apply {
                    moveTo(cx, h * 0.24f)
                    cubicTo(cx - w * (0.14f + pageSpread * 0.5f), h * 0.18f, w * 0.12f, h * 0.22f, w * 0.10f, h * 0.26f)
                    lineTo(w * 0.10f, h * 0.76f)
                    cubicTo(w * 0.14f, h * 0.72f, cx - w * 0.12f, h * 0.74f, cx, h * 0.80f)
                }
                val rightPath = Path().apply {
                    moveTo(cx, h * 0.24f)
                    cubicTo(cx + w * (0.14f + pageSpread * 0.5f), h * 0.18f, w * 0.88f, h * 0.22f, w * 0.90f, h * 0.26f)
                    lineTo(w * 0.90f, h * 0.76f)
                    cubicTo(w * 0.86f, h * 0.72f, cx + w * 0.12f, h * 0.74f, cx, h * 0.80f)
                }
                drawPath(leftPath, c.text, style = stroke)
                drawPath(rightPath, c.text, style = stroke)
                drawLine(c.accent, Offset(cx, h * 0.24f), Offset(cx, h * 0.80f), strokeWidth = 3.8f, cap = StrokeCap.Round)
            }
            Spacer(modifier = Modifier.height(14.dp))
            Text(
                text = "arKive",
                color = c.text,
                fontSize = 22.sp,
                fontWeight = FontWeight.SemiBold,
                letterSpacing = (-0.5).sp,
                modifier = Modifier.alpha(progress.value),
            )
        }
    }
}

@Composable
fun ArkiveIcon(
    kind: ArkiveIconKind,
    modifier: Modifier = Modifier,
    size: Dp = 18.dp,
    tint: Color = LocalArkiveColors.current.textSecondary,
    strokeWidthDp: Float = 1.8f,
) {
    Canvas(modifier = modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val sw = strokeWidthDp * density
        val st = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round)

        when (kind) {
            ArkiveIconKind.MENU -> {
                drawLine(tint, Offset(w * 0.15f, h * 0.28f), Offset(w * 0.85f, h * 0.28f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.15f, h * 0.50f), Offset(w * 0.85f, h * 0.50f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.15f, h * 0.72f), Offset(w * 0.85f, h * 0.72f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.BACK -> {
                drawLine(tint, Offset(w * 0.82f, h * 0.50f), Offset(w * 0.18f, h * 0.50f), sw, StrokeCap.Round)
                val p = Path().apply {
                    moveTo(w * 0.46f, h * 0.22f)
                    lineTo(w * 0.18f, h * 0.50f)
                    lineTo(w * 0.46f, h * 0.78f)
                }
                drawPath(p, tint, style = st)
            }
            ArkiveIconKind.PLUS -> {
                drawLine(tint, Offset(w * 0.50f, h * 0.18f), Offset(w * 0.50f, h * 0.82f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.18f, h * 0.50f), Offset(w * 0.82f, h * 0.50f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.CLOSE -> {
                drawLine(tint, Offset(w * 0.22f, h * 0.22f), Offset(w * 0.78f, h * 0.78f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.78f, h * 0.22f), Offset(w * 0.22f, h * 0.78f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.SEARCH -> {
                drawCircle(tint, radius = w * 0.29f, center = Offset(w * 0.43f, h * 0.43f), style = st)
                drawLine(tint, Offset(w * 0.65f, h * 0.65f), Offset(w * 0.86f, h * 0.86f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.CALENDAR -> {
                drawRoundRect(tint, Offset(w * 0.14f, h * 0.22f), Size(w * 0.72f, h * 0.64f), CornerRadius(w * 0.1f, w * 0.1f), st)
                drawLine(tint, Offset(w * 0.14f, h * 0.42f), Offset(w * 0.86f, h * 0.42f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.34f, h * 0.12f), Offset(w * 0.34f, h * 0.27f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.66f, h * 0.12f), Offset(w * 0.66f, h * 0.27f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.HOME -> {
                val p = Path().apply {
                    moveTo(w * 0.14f, h * 0.48f)
                    lineTo(w * 0.50f, h * 0.16f)
                    lineTo(w * 0.86f, h * 0.48f)
                    lineTo(w * 0.86f, h * 0.84f)
                    lineTo(w * 0.14f, h * 0.84f)
                    close()
                }
                drawPath(p, tint, style = st)
            }
            ArkiveIconKind.FOLDER -> {
                val p = Path().apply {
                    moveTo(w * 0.12f, h * 0.24f)
                    lineTo(w * 0.42f, h * 0.24f)
                    lineTo(w * 0.52f, h * 0.34f)
                    lineTo(w * 0.88f, h * 0.34f)
                    lineTo(w * 0.88f, h * 0.80f)
                    lineTo(w * 0.12f, h * 0.80f)
                    close()
                }
                drawPath(p, tint, style = st)
            }
            ArkiveIconKind.TRASH -> {
                drawLine(tint, Offset(w * 0.18f, h * 0.26f), Offset(w * 0.82f, h * 0.26f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.38f, h * 0.16f), Offset(w * 0.62f, h * 0.16f), sw, StrokeCap.Round)
                drawRoundRect(tint, Offset(w * 0.24f, h * 0.26f), Size(w * 0.52f, h * 0.58f), CornerRadius(w * 0.08f, w * 0.08f), st)
            }
            ArkiveIconKind.SETTINGS -> {
                drawCircle(tint, radius = w * 0.16f, center = Offset(w * 0.5f, h * 0.5f), style = st)
                drawCircle(tint, radius = w * 0.34f, center = Offset(w * 0.5f, h * 0.5f), style = st)
            }
            ArkiveIconKind.PIN -> {
                drawLine(tint, Offset(w * 0.50f, h * 0.66f), Offset(w * 0.50f, h * 0.90f), sw, StrokeCap.Round)
                val p = Path().apply {
                    moveTo(w * 0.30f, h * 0.18f)
                    lineTo(w * 0.70f, h * 0.18f)
                    lineTo(w * 0.64f, h * 0.48f)
                    lineTo(w * 0.78f, h * 0.66f)
                    lineTo(w * 0.22f, h * 0.66f)
                    lineTo(w * 0.36f, h * 0.48f)
                    close()
                }
                drawPath(p, tint, style = st)
            }
            ArkiveIconKind.LOCK -> {
                drawRoundRect(tint, Offset(w * 0.18f, h * 0.45f), Size(w * 0.64f, h * 0.42f), CornerRadius(w * 0.1f, w * 0.1f), st)
                drawArc(tint, startAngle = 180f, sweepAngle = 180f, useCenter = false, topLeft = Offset(w * 0.30f, h * 0.16f), size = Size(w * 0.40f, h * 0.44f), style = st)
            }
            ArkiveIconKind.SEALED -> {
                drawRoundRect(tint, Offset(w * 0.14f, h * 0.26f), Size(w * 0.72f, h * 0.50f), CornerRadius(w * 0.1f, w * 0.1f), st)
                val p = Path().apply {
                    moveTo(w * 0.14f, h * 0.30f)
                    lineTo(w * 0.50f, h * 0.56f)
                    lineTo(w * 0.86f, h * 0.30f)
                }
                drawPath(p, tint, style = st)
            }
            ArkiveIconKind.EDIT -> {
                val p = Path().apply {
                    moveTo(w * 0.18f, h * 0.82f)
                    lineTo(w * 0.24f, h * 0.60f)
                    lineTo(w * 0.68f, h * 0.16f)
                    lineTo(w * 0.84f, h * 0.32f)
                    lineTo(w * 0.40f, h * 0.76f)
                    close()
                }
                drawPath(p, tint, style = st)
            }
            ArkiveIconKind.SHARE -> {
                drawCircle(tint, radius = w * 0.11f, center = Offset(w * 0.75f, h * 0.23f), style = st)
                drawCircle(tint, radius = w * 0.11f, center = Offset(w * 0.25f, h * 0.50f), style = st)
                drawCircle(tint, radius = w * 0.11f, center = Offset(w * 0.75f, h * 0.77f), style = st)
                drawLine(tint, Offset(w * 0.34f, h * 0.45f), Offset(w * 0.66f, h * 0.28f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.34f, h * 0.55f), Offset(w * 0.66f, h * 0.72f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.CHEVRON_LEFT -> {
                val p = Path().apply {
                    moveTo(w * 0.64f, h * 0.20f)
                    lineTo(w * 0.34f, h * 0.50f)
                    lineTo(w * 0.64f, h * 0.80f)
                }
                drawPath(p, tint, style = st)
            }
            ArkiveIconKind.CHEVRON_RIGHT -> {
                val p = Path().apply {
                    moveTo(w * 0.36f, h * 0.20f)
                    lineTo(w * 0.66f, h * 0.50f)
                    lineTo(w * 0.36f, h * 0.80f)
                }
                drawPath(p, tint, style = st)
            }
            ArkiveIconKind.CHECK -> {
                val p = Path().apply {
                    moveTo(w * 0.18f, h * 0.54f)
                    lineTo(w * 0.40f, h * 0.76f)
                    lineTo(w * 0.84f, h * 0.26f)
                }
                drawPath(p, tint, style = st)
            }
            ArkiveIconKind.FINGERPRINT -> {
                drawArc(tint, 200f, 140f, false, Offset(w * 0.16f, h * 0.14f), Size(w * 0.68f, h * 0.68f), style = st)
                drawArc(tint, 190f, 200f, false, Offset(w * 0.28f, h * 0.28f), Size(w * 0.44f, h * 0.48f), style = st)
                drawLine(tint, Offset(w * 0.50f, h * 0.44f), Offset(w * 0.50f, h * 0.86f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.IMAGE -> {
                drawRoundRect(tint, Offset(w * 0.14f, h * 0.18f), Size(w * 0.72f, h * 0.64f), CornerRadius(w * 0.1f, w * 0.1f), st)
                drawCircle(tint, radius = w * 0.08f, center = Offset(w * 0.36f, h * 0.38f), style = st)
                val p = Path().apply {
                    moveTo(w * 0.16f, h * 0.74f)
                    lineTo(w * 0.46f, h * 0.50f)
                    lineTo(w * 0.64f, h * 0.64f)
                    lineTo(w * 0.76f, h * 0.54f)
                    lineTo(w * 0.86f, h * 0.66f)
                }
                drawPath(p, tint, style = st)
            }
            ArkiveIconKind.CLOCK -> {
                drawCircle(tint, radius = w * 0.36f, center = Offset(w * 0.5f, h * 0.5f), style = st)
                drawLine(tint, Offset(w * 0.5f, h * 0.30f), Offset(w * 0.5f, h * 0.52f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.5f, h * 0.52f), Offset(w * 0.66f, h * 0.62f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.TAG -> {
                val p = Path().apply {
                    moveTo(w * 0.16f, h * 0.18f)
                    lineTo(w * 0.50f, h * 0.18f)
                    lineTo(w * 0.86f, h * 0.54f)
                    lineTo(w * 0.52f, h * 0.86f)
                    lineTo(w * 0.16f, h * 0.50f)
                    close()
                }
                drawPath(p, tint, style = st)
                drawCircle(tint, radius = w * 0.06f, center = Offset(w * 0.34f, h * 0.36f), style = st)
            }
            ArkiveIconKind.PEOPLE -> {
                drawCircle(tint, radius = w * 0.14f, center = Offset(w * 0.40f, h * 0.34f), style = st)
                drawArc(tint, 180f, 180f, false, Offset(w * 0.16f, h * 0.56f), Size(w * 0.48f, h * 0.36f), style = st)
                drawCircle(tint, radius = w * 0.11f, center = Offset(w * 0.72f, h * 0.38f), style = st)
                drawArc(tint, 200f, 140f, false, Offset(w * 0.58f, h * 0.58f), Size(w * 0.30f, h * 0.28f), style = st)
            }
            ArkiveIconKind.REFRESH -> {
                drawArc(tint, 30f, 290f, false, Offset(w * 0.18f, h * 0.18f), Size(w * 0.64f, h * 0.64f), style = st)
                val p = Path().apply {
                    moveTo(w * 0.68f, h * 0.16f)
                    lineTo(w * 0.82f, h * 0.26f)
                    lineTo(w * 0.68f, h * 0.38f)
                }
                drawPath(p, tint, style = st)
            }
            ArkiveIconKind.COPY -> {
                drawRoundRect(tint, Offset(w * 0.34f, h * 0.30f), Size(w * 0.48f, h * 0.54f), CornerRadius(w * 0.08f, w * 0.08f), st)
                drawLine(tint, Offset(w * 0.20f, h * 0.64f), Offset(w * 0.20f, h * 0.18f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.20f, h * 0.18f), Offset(w * 0.64f, h * 0.18f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.BOOK -> {
                drawRoundRect(tint, Offset(w * 0.20f, h * 0.16f), Size(w * 0.60f, h * 0.68f), CornerRadius(w * 0.08f, w * 0.08f), st)
                drawLine(tint, Offset(w * 0.34f, h * 0.16f), Offset(w * 0.34f, h * 0.84f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.BOLD -> {
                drawLine(tint, Offset(w * 0.32f, h * 0.22f), Offset(w * 0.32f, h * 0.78f), sw * 1.2f, StrokeCap.Round)
                drawArc(tint, -90f, 180f, false, Offset(w * 0.32f, h * 0.22f), Size(w * 0.36f, h * 0.28f), style = st)
                drawArc(tint, -90f, 180f, false, Offset(w * 0.32f, h * 0.50f), Size(w * 0.40f, h * 0.28f), style = st)
            }
            ArkiveIconKind.ITALIC -> {
                drawLine(tint, Offset(w * 0.42f, h * 0.22f), Offset(w * 0.68f, h * 0.22f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.32f, h * 0.78f), Offset(w * 0.58f, h * 0.78f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.56f, h * 0.22f), Offset(w * 0.44f, h * 0.78f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.LIST -> {
                drawCircle(tint, w * 0.05f, Offset(w * 0.20f, h * 0.30f))
                drawCircle(tint, w * 0.05f, Offset(w * 0.20f, h * 0.50f))
                drawCircle(tint, w * 0.05f, Offset(w * 0.20f, h * 0.70f))
                drawLine(tint, Offset(w * 0.36f, h * 0.30f), Offset(w * 0.84f, h * 0.30f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.36f, h * 0.50f), Offset(w * 0.84f, h * 0.50f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.36f, h * 0.70f), Offset(w * 0.84f, h * 0.70f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.QUOTE -> {
                drawLine(tint, Offset(w * 0.26f, h * 0.22f), Offset(w * 0.26f, h * 0.78f), sw * 1.4f, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.44f, h * 0.36f), Offset(w * 0.82f, h * 0.36f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.44f, h * 0.62f), Offset(w * 0.72f, h * 0.62f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.CODE -> {
                val p1 = Path().apply {
                    moveTo(w * 0.38f, h * 0.28f)
                    lineTo(w * 0.16f, h * 0.50f)
                    lineTo(w * 0.38f, h * 0.72f)
                }
                val p2 = Path().apply {
                    moveTo(w * 0.62f, h * 0.28f)
                    lineTo(w * 0.84f, h * 0.50f)
                    lineTo(w * 0.62f, h * 0.72f)
                }
                drawPath(p1, tint, style = st)
                drawPath(p2, tint, style = st)
            }
            ArkiveIconKind.HEADING -> {
                drawLine(tint, Offset(w * 0.26f, h * 0.20f), Offset(w * 0.26f, h * 0.80f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.74f, h * 0.20f), Offset(w * 0.74f, h * 0.80f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.26f, h * 0.50f), Offset(w * 0.74f, h * 0.50f), sw, StrokeCap.Round)
            }
            ArkiveIconKind.MORE -> {
                drawCircle(tint, w * 0.06f, Offset(w * 0.24f, h * 0.50f))
                drawCircle(tint, w * 0.06f, Offset(w * 0.50f, h * 0.50f))
                drawCircle(tint, w * 0.06f, Offset(w * 0.76f, h * 0.50f))
            }
        }
    }
}

fun mapSpaceIconKind(icon: String?): ArkiveIconKind = when (icon) {
    "icon:lock" -> ArkiveIconKind.LOCK
    "icon:home" -> ArkiveIconKind.HOME
    "icon:book" -> ArkiveIconKind.BOOK
    "icon:feather" -> ArkiveIconKind.EDIT
    "icon:spark" -> ArkiveIconKind.TAG
    "icon:compass" -> ArkiveIconKind.CALENDAR
    else -> ArkiveIconKind.FOLDER
}

@Composable
fun IdenticonAvatar(
    avatarUrl: String?,
    identiconSeed: String,
    apiClient: ArkiveApiClient,
    size: Dp = 36.dp,
    onClick: (() -> Unit)? = null,
) {
    val c = LocalArkiveColors.current
    var bitmap by remember(avatarUrl) { mutableStateOf<android.graphics.Bitmap?>(null) }

    LaunchedEffect(avatarUrl) {
        bitmap = if (!avatarUrl.isNullOrBlank()) apiClient.loadBitmap(avatarUrl) else null
    }

    val boxMod = Modifier
        .size(size)
        .clip(CircleShape)
        .background(c.bgElevated)
        .border(1.dp, c.border, CircleShape)
        .let { if (onClick != null) it.clickable { onClick() } else it }

    Box(modifier = boxMod, contentAlignment = Alignment.Center) {
        val loaded = bitmap
        if (loaded != null) {
            Image(
                bitmap = loaded.asImageBitmap(),
                contentDescription = "Avatar",
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        } else {
            val hash = remember(identiconSeed) {
                MessageDigest.getInstance("SHA-256")
                    .digest((identiconSeed.ifBlank { "arkive" }).toByteArray(StandardCharsets.UTF_8))
            }
            val hue = ((hash[0].toInt() and 0xFF) / 255f) * 360f
            val fg = Color.hsl(hue, 0.56f, 0.62f)
            Canvas(modifier = Modifier.fillMaxSize().padding(size * 0.18f)) {
                val cell = this.size.width / 5f
                for (row in 0 until 5) {
                    for (col in 0 until 3) {
                        val idx = (row * 3 + col) % hash.size
                        val on = (hash[idx].toInt() and 0xFF) % 2 == 0
                        if (on) {
                            drawRect(fg, Offset(col * cell, row * cell), Size(cell, cell))
                            if (col != 2) {
                                drawRect(fg, Offset((4 - col) * cell, row * cell), Size(cell, cell))
                            }
                        }
                    }
                }
            }
        }
    }
}
