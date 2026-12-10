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
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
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

            // 1. Primary Forest Rounded Emblem Badge
            drawRoundRect(
                color = ForestPrimary,
                size = Size(w, h),
                cornerRadius = CornerRadius(w * 0.24f, h * 0.24f)
            )
            drawRoundRect(
                color = JadeAction,
                topLeft = Offset(w * 0.02f, h * 0.02f),
                size = Size(w * 0.96f, h * 0.96f),
                cornerRadius = CornerRadius(w * 0.22f, h * 0.22f),
                style = Stroke(width = w * 0.025f)
            )

            // 2. Subtle Dark Emerald Halo
            drawCircle(
                color = EmeraldDark,
                center = Offset(w * 0.70f, h * 0.30f),
                radius = w * 0.20f
            )

            // 3. Left Arterial Corridor Stem (Soft Mint R Stem)
            val stemWidth = w * 0.13f
            val stemLeft = w * 0.24f
            drawRoundRect(
                color = SoftMint,
                topLeft = Offset(stemLeft, h * 0.20f),
                size = Size(stemWidth, h * 0.60f),
                cornerRadius = CornerRadius(stemWidth * 0.5f, stemWidth * 0.5f)
            )

            // Road lane dashes
            drawRect(
                color = ForestPrimary,
                topLeft = Offset(stemLeft + (stemWidth * 0.38f), h * 0.28f),
                size = Size(stemWidth * 0.24f, h * 0.09f)
            )
            drawRect(
                color = ForestPrimary,
                topLeft = Offset(stemLeft + (stemWidth * 0.38f), h * 0.45f),
                size = Size(stemWidth * 0.24f, h * 0.09f)
            )
            drawRect(
                color = ForestPrimary,
                topLeft = Offset(stemLeft + (stemWidth * 0.38f), h * 0.62f),
                size = Size(stemWidth * 0.24f, h * 0.09f)
            )

            // 4. Upper Flowing Route Loop (Sage Green)
            val loopPath = Path().apply {
                moveTo(stemLeft + stemWidth * 0.85f, h * 0.26f)
                lineTo(w * 0.58f, h * 0.26f)
                cubicTo(
                    w * 0.80f, h * 0.26f,
                    w * 0.80f, h * 0.56f,
                    w * 0.58f, h * 0.56f
                )
                lineTo(stemLeft + stemWidth * 0.85f, h * 0.56f)
            }
            drawPath(
                path = loopPath,
                color = SageAccent,
                style = Stroke(width = w * 0.10f, cap = StrokeCap.Round, join = StrokeJoin.Round)
            )

            // 5. Diagonal Merging Exit Corridor (Jade + Soft Mint dashes)
            val rampPath = Path().apply {
                moveTo(w * 0.50f, h * 0.56f)
                lineTo(w * 0.72f, h * 0.78f)
            }
            drawPath(
                path = rampPath,
                color = JadeAction,
                style = Stroke(width = w * 0.11f, cap = StrokeCap.Round)
            )
            drawPath(
                path = rampPath,
                color = SoftMint,
                style = Stroke(
                    width = w * 0.032f,
                    cap = StrokeCap.Round,
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(w * 0.06f, w * 0.06f), 0f)
                )
            )

            // 6. Passenger Hub Node (Top Right)
            drawCircle(color = SoftMint, center = Offset(w * 0.71f, h * 0.41f), radius = w * 0.065f)
            drawCircle(color = ForestDeep, center = Offset(w * 0.71f, h * 0.41f), radius = w * 0.035f)

            // 7. Central Convergence Carpool Node
            drawCircle(color = SoftMint, center = Offset(w * 0.50f, h * 0.56f), radius = w * 0.095f)
            drawCircle(color = JadeAction, center = Offset(w * 0.50f, h * 0.56f), radius = w * 0.065f)
            drawCircle(color = SoftMint, center = Offset(w * 0.50f, h * 0.56f), radius = w * 0.030f)

            // 8. Destination Exit Node
            drawCircle(color = SageAccent, center = Offset(w * 0.72f, h * 0.78f), radius = w * 0.055f)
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
                    text = "SMART RIDES • BETTER CONNECTIONS",
                    fontSize = 8.sp,
                    fontWeight = FontWeight.Bold,
                    color = SageAccent,
                    letterSpacing = 0.5.sp
                )
            }
        }
    }
}
