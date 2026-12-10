package com.ridemesh.app.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.ui.components.RideMeshLogo
import com.ridemesh.app.ui.theme.*
import kotlinx.coroutines.delay

/**
 * Stage 1 Splash Screen
 * Deep forest gradient background, official RideMesh geometric R logo,
 * "Smart Rides. Better Connections." tagline, lightweight loading indicator.
 */
@Composable
fun SplashScreen(
    onNavigateNext: () -> Unit
) {
    val alpha = remember { Animatable(0f) }

    LaunchedEffect(Unit) {
        alpha.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = 450)
        )
        delay(500)
        onNavigateNext()
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(ForestDeep, ForestPrimary, EmeraldDark)
                )
            )
    ) {
        // Centered Brand Content
        Column(
            modifier = Modifier
                .fillMaxSize()
                .alpha(alpha.value)
                .padding(bottom = 120.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            RideMeshLogo(size = 100.dp)
            Spacer(modifier = Modifier.height(20.dp))
            Text(
                text = "RideMesh",
                fontSize = 34.sp,
                fontWeight = FontWeight.ExtraBold,
                color = SoftMint,
                letterSpacing = (-0.5).sp
            )
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = "Smart Rides. Better Connections.",
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                color = SageAccent,
                letterSpacing = 0.6.sp
            )
            Spacer(modifier = Modifier.height(24.dp))
            CircularProgressIndicator(
                color = SageAccent,
                trackColor = JadeAction,
                strokeWidth = 2.5.dp,
                modifier = Modifier.size(24.dp)
            )
        }

        // Bottom Corridor Horizon Accent
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(140.dp)
                .align(Alignment.BottomCenter)
        ) {
            val w = size.width
            val h = size.height

            val skylineColor = EmeraldDark.copy(alpha = 0.7f)
            drawRect(skylineColor, Offset(w * 0.05f, h * 0.45f), Size(w * 0.12f, h * 0.55f))
            drawRect(skylineColor, Offset(w * 0.20f, h * 0.30f), Size(w * 0.14f, h * 0.70f))
            drawRect(skylineColor, Offset(w * 0.38f, h * 0.50f), Size(w * 0.10f, h * 0.50f))
            drawRect(skylineColor, Offset(w * 0.52f, h * 0.25f), Size(w * 0.16f, h * 0.75f))
            drawRect(skylineColor, Offset(w * 0.72f, h * 0.40f), Size(w * 0.12f, h * 0.60f))
            drawRect(skylineColor, Offset(w * 0.86f, h * 0.35f), Size(w * 0.10f, h * 0.65f))

            drawRect(ForestDeep, Offset(0f, h * 0.80f), Size(w, h * 0.20f))

            val dashW = w * 0.08f
            for (i in 0..7) {
                drawRoundRect(
                    color = SageAccent.copy(alpha = 0.5f),
                    topLeft = Offset(i * (dashW * 1.6f) + (w * 0.04f), h * 0.89f),
                    size = Size(dashW, 4f),
                    cornerRadius = CornerRadius(2f, 2f)
                )
            }
        }
    }
}
