package app.arkive.diary.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import kotlin.math.pow

@Immutable
data class ArkivePalette(
    val themeId: String,
    val isLight: Boolean,
    val bg: Color,
    val bgSurface: Color,
    val bgElevated: Color,
    val bgHover: Color,
    val text: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val border: Color,
    val borderLight: Color,
    val accent: Color,
    val accentDim: Color,
    val accentContrast: Color,
    val danger: Color,
    val success: Color,
    val bodyFontFamily: FontFamily,
)

data class ThemePreset(val id: String, val label: String)

data class AccentPreset(val hex: String, val label: String)

val ARKIVE_THEMES = listOf(
    ThemePreset("slate", "Slate Dark"),
    ThemePreset("oled", "Pitch Black"),
    ThemePreset("warm-paper", "Warm Paper"),
    ThemePreset("sepia", "Espresso Dusk"),
)

val ARKIVE_ACCENTS = listOf(
    AccentPreset("#b94d3f", "Terracotta"),
    AccentPreset("#2d8a68", "Forest Sage"),
    AccentPreset("#2f7cf6", "Cobalt"),
    AccentPreset("#d9822b", "Warm Amber"),
    AccentPreset("#8a4baf", "Plum"),
    AccentPreset("#7a4b2b", "Umber Brown"),
)

val LocalArkiveColors = staticCompositionLocalOf {
    buildArkivePalette("slate", "#b94d3f", "sans")
}

fun parseHexColorOrDefault(hex: String?, fallback: Color): Color {
    if (hex.isNullOrBlank()) return fallback
    return try {
        Color(android.graphics.Color.parseColor(hex.trim()))
    } catch (_: IllegalArgumentException) {
        fallback
    }
}

private fun srgbChannel(v: Float): Double =
    if (v <= 0.03928f) v / 12.92 else ((v + 0.055f) / 1.055f).toDouble().pow(2.4)

fun contrastColorFor(color: Color): Color {
    val lum = 0.2126 * srgbChannel(color.red) +
        0.7152 * srgbChannel(color.green) +
        0.0722 * srgbChannel(color.blue)
    return if (lum > 0.38) Color(0xFF141414) else Color(0xFFFFFFFF)
}

fun buildArkivePalette(themeId: String, accentHex: String, readingFont: String): ArkivePalette {
    val accent = parseHexColorOrDefault(accentHex, Color(0xFFB94D3F))
    val contrast = contrastColorFor(accent)
    val font = when (readingFont) {
        "serif" -> FontFamily.Serif
        "mono" -> FontFamily.Monospace
        else -> FontFamily.SansSerif
    }

    return when (themeId) {
        "warm-paper" -> ArkivePalette(
            themeId = "warm-paper",
            isLight = true,
            bg = Color(0xFFF7F4EE),
            bgSurface = Color(0xFFFFFFFF),
            bgElevated = Color(0xFFEFEAE1),
            bgHover = Color(0xFFE6E0D4),
            text = Color(0xFF1C1917),
            textSecondary = Color(0xFF44403C),
            textMuted = Color(0xFF6B655F),
            border = Color(0xFFDCD5C9),
            borderLight = Color(0xFFE7E1D6),
            accent = accent,
            accentDim = accent.copy(alpha = 0.14f),
            accentContrast = contrast,
            danger = Color(0xFFC35949),
            success = Color(0xFF1F8F4D),
            bodyFontFamily = font,
        )
        "oled" -> ArkivePalette(
            themeId = "oled",
            isLight = false,
            bg = Color(0xFF000000),
            bgSurface = Color(0xFF0A0B0D),
            bgElevated = Color(0xFF121417),
            bgHover = Color(0xFF1A1D21),
            text = Color(0xFFF5F5F7),
            textSecondary = Color(0xFFC6C8CE),
            textMuted = Color(0xFF8D9199),
            border = Color(0xFF23262B),
            borderLight = Color(0xFF2F333A),
            accent = accent,
            accentDim = accent.copy(alpha = 0.16f),
            accentContrast = contrast,
            danger = Color(0xFFC35949),
            success = Color(0xFF27AE60),
            bodyFontFamily = font,
        )
        "sepia" -> ArkivePalette(
            themeId = "sepia",
            isLight = false,
            bg = Color(0xFF1C1714),
            bgSurface = Color(0xFF251F1A),
            bgElevated = Color(0xFF2D2520),
            bgHover = Color(0xFF382F28),
            text = Color(0xFFF3ECE2),
            textSecondary = Color(0xFFD4C7B8),
            textMuted = Color(0xFF9F9182),
            border = Color(0xFF3F342C),
            borderLight = Color(0xFF4D4036),
            accent = accent,
            accentDim = accent.copy(alpha = 0.16f),
            accentContrast = contrast,
            danger = Color(0xFFC35949),
            success = Color(0xFF34A867),
            bodyFontFamily = font,
        )
        else -> ArkivePalette(
            themeId = "slate",
            isLight = false,
            bg = Color(0xFF0E1113),
            bgSurface = Color(0xFF14181C),
            bgElevated = Color(0xFF191E23),
            bgHover = Color(0xFF20262C),
            text = Color(0xFFF3F5F7),
            textSecondary = Color(0xFFC2C9D2),
            textMuted = Color(0xFF8B949E),
            border = Color(0xFF2C3239),
            borderLight = Color(0xFF383F47),
            accent = accent,
            accentDim = accent.copy(alpha = 0.15f),
            accentContrast = contrast,
            danger = Color(0xFFC35949),
            success = Color(0xFF27AE60),
            bodyFontFamily = font,
        )
    }
}

@Composable
fun ArkiveTheme(
    themeId: String = "slate",
    accentHex: String = "#b94d3f",
    readingFont: String = "sans",
    content: @Composable () -> Unit,
) {
    val palette = buildArkivePalette(themeId, accentHex, readingFont)

    val colorScheme = if (palette.isLight) {
        lightColorScheme(
            primary = palette.accent,
            onPrimary = palette.accentContrast,
            secondary = palette.textSecondary,
            background = palette.bg,
            onBackground = palette.text,
            surface = palette.bgSurface,
            onSurface = palette.text,
            surfaceVariant = palette.bgElevated,
            onSurfaceVariant = palette.textSecondary,
            outline = palette.border,
            error = palette.danger,
        )
    } else {
        darkColorScheme(
            primary = palette.accent,
            onPrimary = palette.accentContrast,
            secondary = palette.textSecondary,
            background = palette.bg,
            onBackground = palette.text,
            surface = palette.bgSurface,
            onSurface = palette.text,
            surfaceVariant = palette.bgElevated,
            onSurfaceVariant = palette.textSecondary,
            outline = palette.border,
            error = palette.danger,
        )
    }

    val typography = Typography(
        headlineMedium = TextStyle(
            fontWeight = FontWeight.SemiBold,
            fontSize = 24.sp,
            lineHeight = 30.sp,
            letterSpacing = (-0.4).sp,
        ),
        titleLarge = TextStyle(
            fontWeight = FontWeight.SemiBold,
            fontSize = 19.sp,
            lineHeight = 25.sp,
            letterSpacing = (-0.25).sp,
        ),
        titleMedium = TextStyle(
            fontWeight = FontWeight.Medium,
            fontSize = 15.sp,
            lineHeight = 21.sp,
        ),
        bodyLarge = TextStyle(
            fontFamily = palette.bodyFontFamily,
            fontSize = 15.sp,
            lineHeight = 23.sp,
        ),
        bodyMedium = TextStyle(
            fontFamily = palette.bodyFontFamily,
            fontSize = 13.5.sp,
            lineHeight = 20.sp,
        ),
        labelMedium = TextStyle(
            fontWeight = FontWeight.Medium,
            fontSize = 12.sp,
            lineHeight = 16.sp,
        ),
    )

    CompositionLocalProvider(LocalArkiveColors provides palette) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = typography,
            content = content,
        )
    }
}
