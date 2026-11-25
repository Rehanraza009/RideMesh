package com.ridemesh.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.ui.theme.*

@Composable
fun RideMeshLogo(
    modifier: Modifier = Modifier,
    size: Dp = 56.dp,
    showText: Boolean = false,
    textColor: Color = TextPrimary
) {
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Canvas(modifier = Modifier.size(size)) {
            val w = this.size.width
            val h = this.size.height

            // 1. Dark Navy Rounded Background Emblem
            drawRoundRect(
                color = NavyPrimary,
                size = Size(w, h),
                cornerRadius = CornerRadius(w * 0.22f, h * 0.22f)
            )

            // 2. Left Arterial Corridor (Vertical Stem of R)
            val stemWidth = w * 0.16f
            val stemLeft = w * 0.24f
            drawRoundRect(
                color = ElectricBlue,
                topLeft = Offset(stemLeft, h * 0.20f),
                size = Size(stemWidth, h * 0.60f),
                cornerRadius = CornerRadius(stemWidth * 0.4f, stemWidth * 0.4f)
            )

            // Road dash marks on stem
            drawRect(
                color = Color.White,
                topLeft = Offset(stemLeft + (stemWidth * 0.38f), h * 0.28f),
                size = Size(stemWidth * 0.24f, h * 0.10f)
            )
            drawRect(
                color = Color.White,
                topLeft = Offset(stemLeft + (stemWidth * 0.38f), h * 0.46f),
                size = Size(stemWidth * 0.24f, h * 0.10f)
            )
            drawRect(
                color = Color.White,
                topLeft = Offset(stemLeft + (stemWidth * 0.38f), h * 0.64f),
                size = Size(stemWidth * 0.24f, h * 0.10f)
            )

            // 3. Upper Curved Corridor Loop (Top Loop of R)
            val loopPath = Path().apply {
                moveTo(stemLeft + stemWidth, h * 0.22f)
                lineTo(w * 0.60f, h * 0.22f)
                cubicTo(
                    w * 0.82f, h * 0.22f,
                    w * 0.82f, h * 0.52f,
                    w * 0.60f, h * 0.52f
                )
                lineTo(stemLeft + stemWidth, h * 0.52f)
            }
            drawPath(
                path = loopPath,
                color = ElectricBlueLight,
                style = Stroke(width = stemWidth * 0.9f)
            )

            // 4. Diagonal Exit Corridor (Bottom Right Leg of R)
            val rampPath = Path().apply {
                moveTo(w * 0.50f, h * 0.50f)
                lineTo(w * 0.74f, h * 0.78f)
            }
            drawPath(
                path = rampPath,
                color = TealSuccessLight,
                style = Stroke(width = stemWidth * 0.9f)
            )

            // 5. Central Carpool Node / Convergence Meeting Point
            drawCircle(
                color = TealSuccess,
                center = Offset(w * 0.50f, h * 0.50f),
                radius = w * 0.10f
            )
            drawCircle(
                color = Color.White,
                center = Offset(w * 0.50f, h * 0.50f),
                radius = w * 0.045f
            )
        }

        if (showText) {
            Column {
                Text(
                    text = "RideMesh",
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Black,
                    color = textColor,
                    letterSpacing = (-0.5).sp
                )
                Text(
                    text = "SHARE • SAVE • MOVE TOGETHER",
                    fontSize = 8.sp,
                    fontWeight = FontWeight.Bold,
                    color = TealSuccess,
                    letterSpacing = 0.5.sp
                )
            }
        }
    }
}
