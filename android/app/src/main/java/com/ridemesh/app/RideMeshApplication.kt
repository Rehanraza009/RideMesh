package com.ridemesh.app

import android.app.Application
import android.util.Log
import org.maplibre.android.MapLibre

/**
 * RideMesh Application entry point.
 * Initializes Firebase, MapLibre OpenStreetMap engine, and dependency singletons.
 */
class RideMeshApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        instance = this

        // Initialize MapLibre Native Android OpenStreetMap SDK safely
        try {
            MapLibre.getInstance(this)
            Log.i("RideMesh", "MapLibre Native Android SDK successfully initialized.")
        } catch (t: Throwable) {
            Log.w("RideMesh", "MapLibre initialization warning: ${t.message}")
        }

        // Global uncaught exception logger
        val defaultHandler = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
            Log.e("RideMeshCrash", "Fatal crash in thread ${thread.name}:", throwable)
            defaultHandler?.uncaughtException(thread, throwable)
        }
    }

    companion object {
        lateinit var instance: RideMeshApplication
            private set
    }
}
