package com.ridemesh.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.navigation.compose.rememberNavController
import com.ridemesh.app.ui.navigation.RideMeshNavGraph
import com.ridemesh.app.ui.theme.RideMeshTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            RideMeshTheme {
                val navController = rememberNavController()
                RideMeshNavGraph(navController = navController)
            }
        }
    }
}
