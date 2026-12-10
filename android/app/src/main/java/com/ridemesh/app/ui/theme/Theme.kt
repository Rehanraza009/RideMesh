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
    primary = JadeAction,
    onPrimary = SurfaceCard,
    primaryContainer = SoftMint,
    onPrimaryContainer = ForestDeep,
    secondary = SageAccent,
    onSecondary = ForestDeep,
    secondaryContainer = SoftMint,
    onSecondaryContainer = ForestPrimary,
    background = BackgroundLight,
    onBackground = TextPrimary,
    surface = SurfaceCard,
    onSurface = TextPrimary,
    surfaceVariant = SoftMint,
    onSurfaceVariant = TextSecondary,
    outline = SurfaceBorder
)

private val DarkColorScheme = darkColorScheme(
    primary = JadeAction,
    onPrimary = SoftMint,
    primaryContainer = EmeraldDark,
    onPrimaryContainer = SoftMint,
    secondary = SageAccent,
    onSecondary = ForestDeep,
    secondaryContainer = EmeraldDark,
    onSecondaryContainer = SoftMint,
    background = ForestDeep,
    onBackground = SoftMint,
    surface = EmeraldDark,
    onSurface = SoftMint,
    surfaceVariant = ForestPrimary,
    onSurfaceVariant = SageAccent,
    outline = JadeAction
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
            window.statusBarColor = if (darkTheme) ForestDeep.toArgb() else ForestPrimary.toArgb()
            WindowCompat.getInsetsController(window, view).isAppearanceLightStatusBars = false
        }
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        content = content
    )
}
