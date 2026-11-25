package com.ridemesh.app.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

private val LightColorScheme = lightColorScheme(
    primary = ElectricBlue,
    onPrimary = SurfaceCard,
    primaryContainer = BlueTint,
    onPrimaryContainer = NavyPrimary,
    secondary = TealSuccess,
    onSecondary = SurfaceCard,
    secondaryContainer = TealTint,
    onSecondaryContainer = NavyPrimary,
    background = BackgroundLight,
    onBackground = TextPrimary,
    surface = SurfaceCard,
    onSurface = TextPrimary,
    surfaceVariant = BackgroundLight,
    onSurfaceVariant = TextSecondary,
    outline = SurfaceBorder
)

private val DarkColorScheme = darkColorScheme(
    primary = ElectricBlueLight,
    onPrimary = NavyDark,
    primaryContainer = NavySurface,
    onPrimaryContainer = SurfaceCard,
    secondary = TealSuccessLight,
    onSecondary = NavyDark,
    secondaryContainer = TealTint,
    onSecondaryContainer = SurfaceCard,
    background = NavyDark,
    onBackground = SurfaceCard,
    surface = NavySurface,
    onSurface = SurfaceCard,
    outline = NavySurface
)

@Composable
fun RideMeshTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme
    val view = LocalView.current

    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as Activity).window
            window.statusBarColor = if (darkTheme) NavyDark.toArgb() else NavyPrimary.toArgb()
            WindowCompat.getInsetsController(window, view).isAppearanceLightStatusBars = false
        }
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        content = content
    )
}
