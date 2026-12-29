package com.ridemesh.app

import android.Manifest
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.webkit.WebSettings
import android.content.pm.ResolveInfo
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.Base64
import android.util.Log
import android.view.View
import androidx.activity.result.ActivityResult
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.graphics.Insets
import androidx.core.location.LocationManagerCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.getcapacitor.BridgeActivity
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.io.File
import java.io.FileOutputStream
import java.util.UUID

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

@CapacitorPlugin(name = "ReceiptExport")
class ReceiptExportPlugin : Plugin() {
    private var pendingSaveBytes: ByteArray? = null
    private var pendingSaveFilename: String = "RideMesh-Receipt.pdf"
    private var shareTargetChosen: Boolean = false
    private var shareChosenReceiver: BroadcastReceiver? = null
    private var pendingShareFilename: String = ""

    private fun sanitizeFilename(raw: String?): String {
        val cleaned = raw.orEmpty()
            .trim()
            .replace(Regex("[\\\\/:*?\"<>|\\s]+"), "-")
            .replace(Regex("[^a-zA-Z0-9._-]"), "")
            .trim('.', '-')
        val base = if (cleaned.isEmpty()) "RideMesh-Receipt" else cleaned
        return if (base.lowercase().endsWith(".pdf")) base else "$base.pdf"
    }

    private fun decodeNonEmptyPdfBytes(base64Raw: String?): ByteArray? {
        val trimmed = base64Raw.orEmpty().trim()
        if (trimmed.isEmpty()) return null
        return try {
            val cleaned = trimmed.substringAfter("base64,", trimmed)
            val decoded = Base64.decode(cleaned, Base64.DEFAULT)
            if (decoded.size < 5) return null
            val header = String(decoded, 0, 5, Charsets.US_ASCII)
            if (!header.startsWith("%PDF-")) return null
            decoded
        } catch (_: Exception) {
            null
        }
    }

    @Suppress("DEPRECATION")
    private fun queryShareHandlers(pm: PackageManager, intent: Intent): List<ResolveInfo> {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.queryIntentActivities(
                intent,
                PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_DEFAULT_ONLY.toLong())
            )
        } else {
            pm.queryIntentActivities(intent, PackageManager.MATCH_DEFAULT_ONLY)
        }
    }

    private fun cleanupExpiredTempReceipts(receiptsDir: File, keepName: String = "") {
        val cutoff = System.currentTimeMillis() - (10L * 60L * 1000L)
        receiptsDir.listFiles()?.forEach { file ->
            if (file.isFile && file.name != keepName && file.lastModified() < cutoff) {
                try {
                    file.delete()
                } catch (_: Exception) {
                }
            }
        }
    }

    private fun unregisterShareReceiver() {
        val receiver = shareChosenReceiver ?: return
        shareChosenReceiver = null
        try {
            context.unregisterReceiver(receiver)
        } catch (_: Exception) {
        }
    }

    @PluginMethod
    fun savePdfWithPicker(call: PluginCall) {
        if (pendingSaveBytes != null) {
            call.reject("A receipt export dialog is already open.")
            return
        }

        val pdfBytes = decodeNonEmptyPdfBytes(call.getString("base64"))
        if (pdfBytes == null) {
            call.reject("Generated PDF receipt is empty or invalid.")
            return
        }

        val filename = sanitizeFilename(call.getString("filename"))
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "application/pdf"
            putExtra(Intent.EXTRA_TITLE, filename)
        }

        pendingSaveBytes = pdfBytes
        pendingSaveFilename = filename
        try {
            startActivityForResult(call, intent, "handleCreateDocumentResult")
        } catch (e: ActivityNotFoundException) {
            pendingSaveBytes = null
            Log.w("RideMeshPDF", "No file chooser available for ACTION_CREATE_DOCUMENT", e)
            call.reject("No Android file chooser available to save the PDF receipt.")
        } catch (e: Exception) {
            pendingSaveBytes = null
            Log.e("RideMeshPDF", "Failed to launch ACTION_CREATE_DOCUMENT", e)
            call.reject("Unable to open Android file export chooser.")
        }
    }

    @ActivityCallback
    private fun handleCreateDocumentResult(call: PluginCall?, result: ActivityResult) {
        val bytes = pendingSaveBytes
        val filename = pendingSaveFilename
        pendingSaveBytes = null
        pendingSaveFilename = "RideMesh-Receipt.pdf"

        if (call == null) return

        val uri = result.data?.data
        if (result.resultCode == Activity.RESULT_CANCELED || uri == null) {
            val out = JSObject().apply {
                put("saved", false)
                put("cancelled", true)
                put("filename", filename)
            }
            call.resolve(out)
            return
        }

        if (bytes == null || bytes.isEmpty()) {
            call.reject("Receipt PDF data was lost before saving. Please try again.")
            return
        }

        try {
            val stream = context.contentResolver.openOutputStream(uri, "w")
                ?: context.contentResolver.openOutputStream(uri)
                ?: throw IllegalStateException("ContentResolver returned a null output stream.")

            stream.use { os ->
                os.write(bytes)
                os.flush()
            }

            val out = JSObject().apply {
                put("saved", true)
                put("cancelled", false)
                put("uri", uri.toString())
                put("filename", filename)
                put("byteCount", bytes.size)
            }
            call.resolve(out)
        } catch (e: SecurityException) {
            Log.e("RideMeshPDF", "Permission denied writing SAF document", e)
            call.reject("Permission denied writing to the selected location. Please pick another folder.")
        } catch (e: Exception) {
            Log.e("RideMeshPDF", "Failed writing PDF receipt via SAF", e)
            call.reject("Unable to save PDF receipt to the selected location.")
        }
    }

    @PluginMethod
    fun sharePdfFile(call: PluginCall) {
        val pdfBytes = decodeNonEmptyPdfBytes(call.getString("base64"))
        if (pdfBytes == null) {
            call.reject("Generated PDF receipt is empty or invalid.")
            return
        }

        val filename = sanitizeFilename(call.getString("filename"))
        val title = call.getString("title")?.trim().orEmpty()
        val text = call.getString("text")?.trim().orEmpty()
        val dialogTitle = call.getString("dialogTitle")?.trim().orEmpty().ifEmpty { "Share RideMesh Receipt" }

        val receiptsDir = File(context.cacheDir, "receipts")
        if (!receiptsDir.exists() && !receiptsDir.mkdirs()) {
            call.reject("Unable to prepare temporary cache directory for receipt sharing.")
            return
        }

        cleanupExpiredTempReceipts(receiptsDir, filename)

        val outFile = File(receiptsDir, filename)
        try {
            FileOutputStream(outFile, false).use { fos ->
                fos.write(pdfBytes)
                fos.flush()
            }
            if (!outFile.exists() || outFile.length() <= 0L) {
                call.reject("Failed to generate a non-empty receipt PDF file.")
                return
            }
        } catch (e: Exception) {
            Log.e("RideMeshPDF", "Error writing cache receipt PDF", e)
            call.reject("Unable to prepare PDF file for sharing.")
            return
        }

        val contentUri = try {
            FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", outFile)
        } catch (e: Exception) {
            Log.e("RideMeshPDF", "FileProvider failed to create content URI", e)
            call.reject("Android FileProvider is not configured properly for sharing.")
            return
        }

        val sendIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, contentUri)
            if (title.isNotEmpty()) putExtra(Intent.EXTRA_SUBJECT, title)
            if (text.isNotEmpty()) putExtra(Intent.EXTRA_TEXT, text)
            clipData = ClipData.newUri(context.contentResolver, filename, contentUri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }

        val handlers = queryShareHandlers(context.packageManager, sendIntent)
        if (handlers.isEmpty() && sendIntent.resolveActivity(context.packageManager) == null) {
            val out = JSObject().apply {
                put("shared", false)
                put("cancelled", false)
                put("noApp", true)
                put("filename", filename)
            }
            call.resolve(out)
            return
        }

        for (info in handlers) {
            val pkg = info.activityInfo?.packageName ?: continue
            try {
                context.grantUriPermission(pkg, contentUri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            } catch (_: Exception) {
            }
        }

        unregisterShareReceiver()
        shareTargetChosen = false
        pendingShareFilename = filename

        val chooserIntent: Intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
            val nonce = UUID.randomUUID().toString()
            val action = "${context.packageName}.RECEIPT_SHARE_CHOSEN.$nonce"
            val receiver = object : BroadcastReceiver() {
                override fun onReceive(ctx: Context?, intent: Intent?) {
                    shareTargetChosen = true
                }
            }
            shareChosenReceiver = receiver
            ContextCompat.registerReceiver(
                context,
                receiver,
                IntentFilter(action),
                ContextCompat.RECEIVER_NOT_EXPORTED
            )

            val callbackIntent = Intent(action).apply {
                setPackage(context.packageName)
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
            val pendingIntent = PendingIntent.getBroadcast(context, nonce.hashCode(), callbackIntent, flags)
            Intent.createChooser(sendIntent, dialogTitle, pendingIntent.intentSender)
        } else {
            Intent.createChooser(sendIntent, dialogTitle)
        }
        chooserIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)

        try {
            startActivityForResult(call, chooserIntent, "handleShareResult")
        } catch (e: ActivityNotFoundException) {
            unregisterShareReceiver()
            val out = JSObject().apply {
                put("shared", false)
                put("cancelled", false)
                put("noApp", true)
                put("filename", filename)
            }
            call.resolve(out)
        } catch (e: Exception) {
            unregisterShareReceiver()
            Log.e("RideMeshPDF", "Failed to open share chooser", e)
            call.reject("Unable to open Android share sheet for PDF receipt.")
        }
    }

    @ActivityCallback
    private fun handleShareResult(call: PluginCall?, result: ActivityResult) {
        val targetChosen = shareTargetChosen
        val filename = pendingShareFilename
        shareTargetChosen = false
        pendingShareFilename = ""
        unregisterShareReceiver()

        if (call == null) return

        val wasCancelled = (result.resultCode == Activity.RESULT_CANCELED) && !targetChosen
        val out = JSObject().apply {
            put("shared", !wasCancelled)
            put("cancelled", wasCancelled)
            put("filename", filename)
        }
        call.resolve(out)
    }

    override fun handleOnDestroy() {
        unregisterShareReceiver()
        pendingSaveBytes = null
        super.handleOnDestroy()
    }
}

@CapacitorPlugin(
    name = "DeviceLocation",
    permissions = [
        Permission(
            strings = [
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            ],
            alias = "location"
        )
    ]
)
class DeviceLocationPlugin : Plugin() {
    private val prefsName = "ridemesh_location_prefs"
    private val requestedKey = "location_requested_once"

    private fun buildStatusObject(): JSObject {
        val fineGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        val prefs = context.getSharedPreferences(prefsName, Context.MODE_PRIVATE)
        val requestedBefore = prefs.getBoolean(requestedKey, false)
        val act = activity
        val showFineRationale = act != null && ActivityCompat.shouldShowRequestPermissionRationale(
            act,
            Manifest.permission.ACCESS_FINE_LOCATION
        )
        val showCoarseRationale = act != null && ActivityCompat.shouldShowRequestPermissionRationale(
            act,
            Manifest.permission.ACCESS_COARSE_LOCATION
        )

        val anyGranted = fineGranted || coarseGranted
        val permanentlyDenied = !anyGranted && requestedBefore && !showFineRationale && !showCoarseRationale

        val permissionState = when {
            fineGranted -> "granted"
            coarseGranted -> "approximate"
            permanentlyDenied -> "permanently_denied"
            requestedBefore -> "denied"
            else -> "prompt"
        }

        val accuracyTier = when {
            fineGranted -> "precise"
            coarseGranted -> "approximate"
            else -> "none"
        }

        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        val locationServicesEnabled = if (lm != null) {
            try {
                LocationManagerCompat.isLocationEnabled(lm)
            } catch (_: Exception) {
                false
            }
        } else {
            false
        }
        val gpsProviderEnabled = try {
            lm?.isProviderEnabled(LocationManager.GPS_PROVIDER) ?: false
        } catch (_: Exception) {
            false
        }
        val networkProviderEnabled = try {
            lm?.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ?: false
        } catch (_: Exception) {
            false
        }

        return JSObject().apply {
            put("permissionState", permissionState)
            put("accuracyTier", accuracyTier)
            put("fineGranted", fineGranted)
            put("coarseGranted", coarseGranted)
            put("permanentlyDenied", permanentlyDenied)
            put("locationServicesEnabled", locationServicesEnabled)
            put("gpsProviderEnabled", gpsProviderEnabled)
            put("networkProviderEnabled", networkProviderEnabled)
            put("platform", "android")
        }
    }

    @PluginMethod
    fun checkStatus(call: PluginCall) {
        call.resolve(buildStatusObject())
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) {
        val current = buildStatusObject()
        if (current.optBoolean("fineGranted", false)) {
            call.resolve(current)
            return
        }
        context.getSharedPreferences(prefsName, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(requestedKey, true)
            .apply()
        requestPermissionForAlias("location", call, "handleLocationPermissionResult")
    }

    @PermissionCallback
    private fun handleLocationPermissionResult(call: PluginCall) {
        call.resolve(buildStatusObject())
    }

    @PluginMethod
    fun openAppSettings(call: PluginCall) {
        try {
            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.fromParts("package", context.packageName, null)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            call.resolve(JSObject().put("opened", true))
        } catch (e: Exception) {
            call.reject("Unable to open app settings: ${e.message}")
        }
    }

    @PluginMethod
    fun openLocationSettings(call: PluginCall) {
        try {
            val intent = Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            call.resolve(JSObject().put("opened", true))
        } catch (e: Exception) {
            call.reject("Unable to open device location settings: ${e.message}")
        }
    }
}

@CapacitorPlugin(
    name = "PushPermissionHelper",
    permissions = [
        Permission(
            strings = [Manifest.permission.POST_NOTIFICATIONS],
            alias = "notifications"
        )
    ]
)
class PushPermissionHelperPlugin : Plugin() {
    private val prefsName = "ridemesh_push_prefs"
    private val requestedKey = "has_requested_post_notifications"

    private fun buildNotificationStatusObject(): JSObject {
        val systemEnabled = NotificationManagerCompat.from(context).areNotificationsEnabled()
        val hasRequestedBefore = context.getSharedPreferences(prefsName, Context.MODE_PRIVATE)
            .getBoolean(requestedKey, false)
        val sdkInt = Build.VERSION.SDK_INT

        var permissionState = "granted"
        var canRequestPrompt = false
        var shouldOpenSettings = false

        if (sdkInt >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (granted) {
                if (!systemEnabled) {
                    permissionState = "denied"
                    shouldOpenSettings = true
                } else {
                    permissionState = "granted"
                }
            } else {
                val showRationale = activity?.let {
                    ActivityCompat.shouldShowRequestPermissionRationale(
                        it,
                        Manifest.permission.POST_NOTIFICATIONS
                    )
                } ?: false

                if (hasRequestedBefore && !showRationale) {
                    permissionState = "permanently_denied"
                    shouldOpenSettings = true
                } else if (hasRequestedBefore) {
                    permissionState = "denied"
                    canRequestPrompt = true
                    shouldOpenSettings = true
                } else {
                    permissionState = "prompt"
                    canRequestPrompt = true
                }
            }
        } else if (!systemEnabled) {
            permissionState = "denied"
            shouldOpenSettings = true
        }

        return JSObject().apply {
            put("permissionState", permissionState)
            put("systemNotificationsEnabled", systemEnabled)
            put("canRequestPrompt", canRequestPrompt)
            put("shouldOpenSettings", shouldOpenSettings)
            put("osVersion", sdkInt)
            put("platform", "android")
        }
    }

    @PluginMethod
    fun checkStatus(call: PluginCall) {
        call.resolve(buildNotificationStatusObject())
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve(buildNotificationStatusObject())
            return
        }
        val current = buildNotificationStatusObject()
        val currentState = current.optString("permissionState", "prompt")
        if (currentState == "granted" || currentState == "permanently_denied") {
            call.resolve(current)
            return
        }
        context.getSharedPreferences(prefsName, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(requestedKey, true)
            .apply()
        requestPermissionForAlias("notifications", call, "handleNotificationPermissionResult")
    }

    @PermissionCallback
    private fun handleNotificationPermissionResult(call: PluginCall) {
        call.resolve(buildNotificationStatusObject())
    }

    @PluginMethod
    fun openNotificationSettings(call: PluginCall) {
        try {
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                    putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            } else {
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.fromParts("package", context.packageName, null)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            }
            context.startActivity(intent)
            call.resolve(JSObject().put("opened", true))
        } catch (e: Exception) {
            call.reject("Unable to open notification settings: ${e.message}")
        }
    }
}

/**
 * Main Android entry point running Capacitor BridgeActivity.
 * Loads the built React + Vite + Bootstrap + i18next web bundle from assets/public/
 * while preserving native permissions for GPS, voice recognition, UPI app intents, and SAF PDF export.
 */
class MainActivity : BridgeActivity() {
    private fun createRideMeshNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val audioAttrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        val urgentChannel = NotificationChannel(
            "ridemesh_rides_urgent",
            "Ride Updates & Arrival Alerts",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Booking requests, Captain arrival updates, OTP start, and ride cancellations."
            enableVibration(true)
            vibrationPattern = longArrayOf(0L, 220L, 120L, 220L)
            setShowBadge(true)
            setSound(soundUri, audioAttrs)
        }

        val paymentsChannel = NotificationChannel(
            "ridemesh_payments",
            "Payments & Receipts",
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = "Payment confirmation and settlement updates."
            enableVibration(true)
            vibrationPattern = longArrayOf(0L, 150L)
            setShowBadge(true)
            setSound(soundUri, audioAttrs)
        }

        val remindersChannel = NotificationChannel(
            "ridemesh_reminders",
            "Scheduled Ride Reminders",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Upcoming scheduled ride reminders before departure."
            enableVibration(true)
            vibrationPattern = longArrayOf(0L, 200L, 100L, 200L)
            setShowBadge(true)
            setSound(soundUri, audioAttrs)
        }

        nm.createNotificationChannels(listOf(urgentChannel, paymentsChannel, remindersChannel))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(UpiLauncherPlugin::class.java)
        registerPlugin(ReceiptExportPlugin::class.java)
        registerPlugin(DeviceLocationPlugin::class.java)
        registerPlugin(PushPermissionHelperPlugin::class.java)
        super.onCreate(savedInstanceState)
        createRideMeshNotificationChannels()

        // Allow ADB-reverse loopback HTTP in debug builds ONLY (never enabled in release builds).
        val isDebugBuild = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        if (isDebugBuild) {
            bridge?.webView?.settings?.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        }

        // Ensure Android gesture/3-button system navigation bars and IME never overlap bottom WebView controls
        // on targetSdk 36 edge-to-edge while keeping top status bar inset forwarded to AndroidStatusBar.jsx.
        val contentView = findViewById<View>(android.R.id.content)
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView) { view, windowInsets ->
                val systemBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars())
                val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
                val bottomInset = maxOf(systemBars.bottom, ime.bottom)
                view.setPadding(view.paddingLeft, view.paddingTop, view.paddingRight, bottomInset)

                WindowInsetsCompat.Builder(windowInsets)
                    .setInsets(
                        WindowInsetsCompat.Type.systemBars(),
                        Insets.of(systemBars.left, systemBars.top, systemBars.right, 0)
                    )
                    .setInsets(
                        WindowInsetsCompat.Type.ime(),
                        Insets.of(ime.left, ime.top, ime.right, 0)
                    )
                    .build()
            }
            ViewCompat.requestApplyInsets(contentView)
        }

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
