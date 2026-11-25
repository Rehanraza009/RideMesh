package com.ridemesh.app.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.ui.components.RideMeshLogo
import com.ridemesh.app.ui.theme.ElectricBlue
import com.ridemesh.app.ui.theme.NavyDark
import com.ridemesh.app.ui.theme.NavyPrimary
import com.ridemesh.app.ui.theme.TealGreen
import kotlinx.coroutines.delay

/**
 * 01. Splash Screen
 * Approved Figma Visual Baseline:
 * - Solid Navy #102744 background
 * - Centered RideMesh rounded logo emblem
 * - Bold "RideMesh" + "Move Smarter." tagline
 * - Bottom cityscape & multi-modal mobility illustration (car & scooter)
 */
@Composable
fun SplashScreen(
    onNavigateNext: () -> Unit
) {
    val alpha = remember { Animatable(0f) }

    LaunchedEffect(Unit) {
        alpha.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = 800)
        )
        delay(1200)
        onNavigateNext()
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(NavyPrimary)
    ) {
        // Centered Brand Content
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(bottom = 140.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            RideMeshLogo(size = 96.dp)
            Spacer(modifier = Modifier.height(20.dp))
            Text(
                text = "RideMesh",
                fontSize = 36.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White,
                letterSpacing = 1.sp
            )
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = "Move Smarter.",
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold,
                color = TealGreen,
                letterSpacing = 1.5.sp
            )
            Spacer(modifier = Modifier.height(10.dp))
            Text(
                text = "Intelligent Indian Mobility & Carpooling",
                fontSize = 13.sp,
                color = Color.White.copy(alpha = 0.70f)
            )
        }

        // Bottom City Skyline & Mobility Silhouette (Figma Artwork)
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(160.dp)
                .align(Alignment.BottomCenter)
        ) {
            val w = size.width
            val h = size.height

            // 1. Subtle background building silhouettes
            val skylineColor = Color(0xFF1E3A5F).copy(alpha = 0.45f)
            drawRect(skylineColor, Offset(w * 0.05f, h * 0.45f), Size(w * 0.12f, h * 0.55f))
            drawRect(skylineColor, Offset(w * 0.20f, h * 0.30f), Size(w * 0.14f, h * 0.70f))
            drawRect(skylineColor, Offset(w * 0.38f, h * 0.50f), Size(w * 0.10f, h * 0.50f))
            drawRect(skylineColor, Offset(w * 0.52f, h * 0.25f), Size(w * 0.16f, h * 0.75f))
            drawRect(skylineColor, Offset(w * 0.72f, h * 0.40f), Size(w * 0.12f, h * 0.60f))
            drawRect(skylineColor, Offset(w * 0.86f, h * 0.35f), Size(w * 0.10f, h * 0.65f))

            // 2. Road surface layer
            drawRect(Color(0xFF0D1B2A), Offset(0f, h * 0.82f), Size(w, h * 0.18f))

            // Road lane divider dash
            val dashW = w * 0.08f
            for (i in 0..7) {
                drawRect(
                    Color.White.copy(alpha = 0.4f),
                    Offset(i * (dashW * 1.6f) + (w * 0.04f), h * 0.90f),
                    Size(dashW, 3f)
                )
            }

            // 3. Stylized Car Silhouette (Electric Blue)
            val carLeft = w * 0.18f
            val carTop = h * 0.70f
            drawRoundRect(
                color = ElectricBlue,
                topLeft = Offset(carLeft, carTop + 10f),
                size = Size(74f, 22f),
                cornerRadius = CornerRadius(6f, 6f)
            )
            drawRoundRect(
                color = ElectricBlue,
                topLeft = Offset(carLeft + 16f, carTop),
                size = Size(42f, 16f),
                cornerRadius = CornerRadius(6f, 6f)
            )
            // Car wheels
            drawCircle(Color.White, radius = 6f, center = Offset(carLeft + 16f, carTop + 32f))
            drawCircle(Color.White, radius = 6f, center = Offset(carLeft + 58f, carTop + 32f))

            // 4. Stylized Scooter Silhouette (Teal Green)
            val bikeLeft = w * 0.62f
            val bikeTop = h * 0.68f
            drawRoundRect(
                color = TealGreen,
                topLeft = Offset(bikeLeft + 10f, bikeTop + 10f),
                size = Size(32f, 18f),
                cornerRadius = CornerRadius(4f, 4f)
            )
            // Bike wheels
            drawCircle(Color.White, radius = 6f, center = Offset(bikeLeft + 8f, bikeTop + 32f))
            drawCircle(Color.White, radius = 6f, center = Offset(bikeLeft + 42f, bikeTop + 32f))
        }
    }
}
