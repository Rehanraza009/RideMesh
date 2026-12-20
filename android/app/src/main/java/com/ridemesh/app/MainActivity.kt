package com.ridemesh.app

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.getcapacitor.BridgeActivity
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "UpiLauncher")
class UpiLauncherPlugin : Plugin() {
    @Suppress("DEPRECATION")
    private fun queryUpiHandlers(pm: PackageManager, intent: Intent): List<ResolveInfo> {
        val defaultMatches = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.queryIntentActivities(
                intent,
                PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_DEFAULT_ONLY.toLong())
            )
        } else {
            pm.queryIntentActivities(intent, PackageManager.MATCH_DEFAULT_ONLY)
        }
        if (defaultMatches.isNotEmpty()) return defaultMatches

        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0L))
        } else {
            pm.queryIntentActivities(intent, 0)
        }
    }

    private fun buildUpiViewIntent(uri: Uri, targetPackage: String? = null): Intent {
        return Intent(Intent.ACTION_VIEW, uri).apply {
            addCategory(Intent.CATEGORY_DEFAULT)
            if (!targetPackage.isNullOrEmpty()) {
                setPackage(targetPackage)
            }
        }
    }

    @PluginMethod
    fun getInstalledUpiApps(call: PluginCall) {
        val pm = context.packageManager
        val probeUri = Uri.parse("upi://pay?pa=probe@upi&pn=RideMesh&cu=INR")
        val handlers = queryUpiHandlers(pm, buildUpiViewIntent(probeUri))
        val packages = JSArray()
        val seen = HashSet<String>()
        for (info in handlers) {
            val pkg = info.activityInfo?.packageName
            if (!pkg.isNullOrEmpty() && seen.add(pkg)) {
                packages.put(pkg)
            }
        }
        val out = JSObject()
        out.put("availableCount", seen.size)
        out.put("packages", packages)
        call.resolve(out)
    }

    @PluginMethod
    fun launchUpiIntent(call: PluginCall) {
        val rawUri = call.getString("uri")?.trim().orEmpty()
        if (!rawUri.startsWith("upi://pay", ignoreCase = true)) {
            call.reject("Invalid UPI payment URI.")
            return
        }

        val uri = try {
            Uri.parse(rawUri)
        } catch (e: Exception) {
            call.reject("Malformed UPI payment URI.")
            return
        }

        val preferredPackage = call.getString("preferredPackage")?.trim().orEmpty()
        val pm = context.packageManager

        var fallbackUsed = false
        var unavailablePreferredPackage = ""
        var resolvedPackage = ""
        var launchIntent = buildUpiViewIntent(uri)

        if (preferredPackage.isNotEmpty()) {
            val pkgIntent = buildUpiViewIntent(uri, preferredPackage)
            val pkgHandlers = queryUpiHandlers(pm, pkgIntent)
            if (pkgHandlers.isNotEmpty() || pkgIntent.resolveActivity(pm) != null) {
                launchIntent = pkgIntent
                resolvedPackage = preferredPackage
            } else {
                fallbackUsed = true
                unavailablePreferredPackage = preferredPackage
                Log.w("RideMeshUPI", "Preferred UPI package not found: $preferredPackage; checking generic UPI apps")
            }
        }

        val handlers = queryUpiHandlers(pm, launchIntent)
        val canResolve = handlers.isNotEmpty() || launchIntent.resolveActivity(pm) != null
        if (!canResolve) {
            Log.w("RideMeshUPI", "No compatible UPI app found for scheme upi://pay")
            val out = JSObject()
            out.put("launched", false)
            out.put("reason", "NO_UPI_APP")
            out.put("appCount", 0)
            call.resolve(out)
            return
        }

        try {
            if (resolvedPackage.isNotEmpty()) {
                activity.startActivity(launchIntent)
            } else {
                val chooser = Intent.createChooser(launchIntent, "Pay with UPI app")
                activity.startActivity(chooser)
            }
            val out = JSObject()
            out.put("launched", true)
            out.put("appCount", handlers.size)
            out.put("fallbackUsed", fallbackUsed)
            if (resolvedPackage.isNotEmpty()) out.put("resolvedPackage", resolvedPackage)
            if (unavailablePreferredPackage.isNotEmpty()) {
                out.put("unavailablePreferredPackage", unavailablePreferredPackage)
            }
            call.resolve(out)
        } catch (e: ActivityNotFoundException) {
            Log.w("RideMeshUPI", "ActivityNotFoundException launching UPI intent", e)
            val out = JSObject()
            out.put("launched", false)
            out.put("reason", "NO_UPI_APP")
            out.put("appCount", 0)
            call.resolve(out)
        } catch (e: Exception) {
            Log.e("RideMeshUPI", "Unexpected UPI launch failure", e)
            call.reject("Unable to open UPI application: ${e.message}")
        }
    }
}

/**
 * Main Android entry point running Capacitor BridgeActivity.
 * Loads the built React + Vite + Bootstrap + i18next web bundle from assets/public/
 * while preserving native permissions for GPS, voice recognition, and UPI app intents.
 */
class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(UpiLauncherPlugin::class.java)
        super.onCreate(savedInstanceState)
        val requiredPermissions = listOf(
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.RECORD_AUDIO
        ).filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (requiredPermissions.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, requiredPermissions.toTypedArray(), 1001)
        }
    }
}
