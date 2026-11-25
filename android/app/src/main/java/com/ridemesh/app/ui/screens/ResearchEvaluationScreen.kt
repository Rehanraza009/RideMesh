package com.ridemesh.app.ui.screens

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.domain.evaluation.ResearchEvaluationEngine
import com.ridemesh.app.ui.theme.ElectricBlue
import com.ridemesh.app.ui.theme.NavyDark
import com.ridemesh.app.ui.theme.TealGreen
import com.ridemesh.app.ui.viewmodel.EvaluationViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ResearchEvaluationScreen(
    viewModel: EvaluationViewModel,
    onNavigateBack: () -> Unit
) {
    val selectedScenario by viewModel.selectedScenario.collectAsState()
    val benchmarkRun by viewModel.benchmarkRun.collectAsState()
    val isRunning by viewModel.isRunning.collectAsState()
    val statusMessage by viewModel.statusMessage.collectAsState()

    val clipboardManager = LocalClipboardManager.current
    val context = LocalContext.current
    var showCsvDialog by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = "Research Evaluation Dashboard",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = NavyDark
                        )
                        Text(
                            text = "Layer 5 • Empirical Multi-Strategy Benchmark",
                            fontSize = 11.sp,
                            color = Color(0xFF64748B)
                        )
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onNavigateBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = NavyDark)
                    }
                },
                actions = {
                    IconButton(onClick = { showCsvDialog = true }) {
                        Icon(Icons.Default.Download, contentDescription = "Export CSV", tint = ElectricBlue)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.White)
            )
        }
    ) { paddingValues ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .background(Color(0xFFF8FAFC))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Scenario Selection Tabs
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White)
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Text("DEMAND SCENARIO", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFF64748B))
                        Spacer(modifier = Modifier.height(8.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            ScenarioTab("low", "Low Demand", selectedScenario) { viewModel.setScenario("low") }
                            ScenarioTab("balanced", "Balanced (Peak)", selectedScenario) { viewModel.setScenario("balanced") }
                            ScenarioTab("high", "High (Rush Hour)", selectedScenario) { viewModel.setScenario("high") }
                        }
                    }
                }
            }

            // Benchmark Summary Card
            benchmarkRun?.let { run ->
                item {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(containerColor = NavyDark)
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(run.scenarioName, fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Color.White)
                                Text("ID: ${run.runId.takeLast(8)}", fontSize = 11.sp, color = TealGreen, fontWeight = FontWeight.Bold)
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(
                                text = "Evaluating ${run.totalRequests} Commuter Requests against ${run.totalDrivers} Drivers along Greater Noida – Noida Express Corridor.",
                                fontSize = 12.sp,
                                color = Color.White.copy(alpha = 0.8f),
                                lineHeight = 16.sp
                            )
                        }
                    }
                }

                // Strategy Performance Cards
                item {
                    Text(
                        text = "Empirical Strategy Comparison",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = NavyDark
                    )
                }

                items(run.results) { strat ->
                    StrategyCard(result = strat)
                }
            }

            // Re-run Button
            item {
                Button(
                    onClick = { viewModel.runBenchmark() },
                    enabled = !isRunning,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    if (isRunning) {
                        CircularProgressIndicator(color = Color.White, modifier = Modifier.size(20.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Simulating Strategies...")
                    } else {
                        Icon(Icons.Default.PlayArrow, contentDescription = null)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Re-Run Empirical Benchmark", fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }

    if (showCsvDialog) {
        val csv = viewModel.getCsvData()
        AlertDialog(
            onDismissRequest = { showCsvDialog = false },
            title = { Text("Export Research CSV Report", fontWeight = FontWeight.Bold) },
            text = {
                Column {
                    Text("The benchmark results are formatted as standardized CSV for your thesis/evaluator submission:", fontSize = 12.sp)
                    Spacer(modifier = Modifier.height(8.dp))
                    Surface(
                        color = Color(0xFFF1F5F9),
                        shape = RoundedCornerShape(6.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = csv,
                            fontSize = 10.sp,
                            fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace,
                            modifier = Modifier.padding(8.dp)
                        )
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    clipboardManager.setText(AnnotatedString(csv))
                    Toast.makeText(context, "CSV copied to clipboard!", Toast.LENGTH_SHORT).show()
                    showCsvDialog = false
                }) {
                    Text("Copy CSV to Clipboard")
                }
            },
            dismissButton = {
                TextButton(onClick = { showCsvDialog = false }) { Text("Close") }
            }
        )
    }
}

@Composable
private fun StrategyCard(result: ResearchEvaluationEngine.StrategyResult) {
    val isProposed = result.strategyKey == "ridemesh_proposed"

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (isProposed) Color(0xFFF0FDF4) else Color.White
        ),
        border = if (isProposed) androidx.compose.foundation.BorderStroke(1.5.dp, TealGreen) else null,
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = result.strategyName,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = NavyDark
                )
                if (isProposed) {
                    Surface(color = TealGreen, shape = RoundedCornerShape(4.dp)) {
                        Text(
                            text = "PROPOSED",
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Grid of Metrics
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                MetricBox("Match Rate", "${result.matchRatePercent}%")
                MetricBox("Avg Detour", "${result.avgDetourKm} km")
                MetricBox("Avg Wait", "${result.avgWaitMinutes} min")
                MetricBox("Acceptance", "${result.acceptanceRatePercent}%")
            }

            Spacer(modifier = Modifier.height(8.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                MetricBox("Avg Fare", "₹${result.avgFareINR}")
                MetricBox("CO2 Saved", "${result.co2SavedKg} kg")
                MetricBox("Compute Latency", "${result.computationMs} ms")
            }
        }
    }
}

@Composable
private fun MetricBox(label: String, value: String) {
    Column {
        Text(label, fontSize = 9.sp, color = Color(0xFF64748B), fontWeight = FontWeight.Medium)
        Text(value, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = NavyDark)
    }
}

@Composable
private fun ScenarioTab(
    key: String,
    label: String,
    selectedKey: String,
    onClick: () -> Unit
) {
    val isSel = key == selectedKey
    Surface(
        color = if (isSel) ElectricBlue else Color(0xFFF1F5F9),
        shape = RoundedCornerShape(8.dp),
        modifier = Modifier.clickable { onClick() }
    ) {
        Text(
            text = label,
            fontSize = 11.sp,
            fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium,
            color = if (isSel) Color.White else Color(0xFF475569),
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
        )
    }
}
