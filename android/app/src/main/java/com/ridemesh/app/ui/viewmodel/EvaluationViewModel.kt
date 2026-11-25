package com.ridemesh.app.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.ridemesh.app.domain.evaluation.ResearchEvaluationEngine
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * Research Evaluation ViewModel (Layer 5)
 * Manages empirical benchmark runs and CSV export for evaluator demonstration.
 */
class EvaluationViewModel : ViewModel() {

    private val _selectedScenario = MutableStateFlow("balanced")
    val selectedScenario: StateFlow<String> = _selectedScenario.asStateFlow()

    private val _benchmarkRun = MutableStateFlow<ResearchEvaluationEngine.BenchmarkRun?>(null)
    val benchmarkRun: StateFlow<ResearchEvaluationEngine.BenchmarkRun?> = _benchmarkRun.asStateFlow()

    private val _isRunning = MutableStateFlow(false)
    val isRunning: StateFlow<Boolean> = _isRunning.asStateFlow()

    private val _statusMessage = MutableStateFlow<String?>(null)
    val statusMessage: StateFlow<String?> = _statusMessage.asStateFlow()

    fun setScenario(scenarioKey: String) {
        _selectedScenario.value = scenarioKey
        runBenchmark(scenarioKey)
    }

    fun runBenchmark(scenarioKey: String = _selectedScenario.value) {
        viewModelScope.launch {
            _isRunning.value = true
            _statusMessage.value = "Executing 4-strategy simulation matrix..."
            delay(350) // Simulation calculation window

            val run = ResearchEvaluationEngine.runBenchmark(scenarioKey)
            _benchmarkRun.value = run
            _isRunning.value = false
            _statusMessage.value = "Benchmark completed: ${run.results.size} strategies evaluated across ${run.totalRequests} requests."
        }
    }

    fun getCsvData(): String {
        return _benchmarkRun.value?.csvReport ?: ""
    }
}
