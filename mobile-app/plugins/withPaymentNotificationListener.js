const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withMainApplication,
  withDangerousMod,
} = require('@expo/config-plugins');

const PACKAGE_NAME = 'com.itfosters.points';

const PAYMENT_NOTIFICATION_SERVICE_KT = `package ${PACKAGE_NAME}

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.regex.Pattern

class PaymentNotificationService : NotificationListenerService() {

  companion object {
    @Volatile
    var isServiceConnected: Boolean = false

    const val PREFS_NAME = "pp_upi_listener_prefs"
    const val KEY_PENDING = "pending_payments"
    const val KEY_CONSUMED = "consumed_dedupe_keys"
    const val KEY_DEBUG_LOGS = "debug_notification_logs"

    const val DEDUPE_WINDOW_MS = 90_000L          // 90 seconds
    const val CAPTURE_TTL_MS = 18L * 60 * 60 * 1000 // 18 hours

    private val SUPPORTED_PACKAGES = mapOf(
      "com.phonepe.app" to "PhonePe",
      "com.phonepe.app.merchant" to "PhonePe Business",
      "com.phonepe.app.business" to "PhonePe Business",
      "com.phonepe.business" to "PhonePe Business",
      "com.google.android.apps.nbu.paisa.user" to "Google Pay",
      "com.google.android.apps.nbu.paisa.merchant" to "GPay Business",
      "net.one97.paytm" to "Paytm",
      "com.paytm.merchants" to "Paytm Business",
      "com.bharatpe.app" to "BharatPe",
      "com.bharatpe.merchant" to "BharatPe",
      "in.org.npci.upiapp" to "BHIM",
      "in.amazon.mShop.android.shopping" to "Amazon Pay",
      "com.dreamplug.androidapp" to "CRED",
      "com.naviapp" to "Navi",
      "com.whatsapp" to "WhatsApp Pay",
      "com.whatsapp.w4b" to "WhatsApp Business",
      "com.google.android.apps.messaging" to "Bank SMS",
      "com.samsung.android.messaging" to "Bank SMS",
      "com.android.mms" to "Bank SMS",
      "com.xiaomi.mms" to "Bank SMS",
      "com.oneplus.mms" to "Bank SMS",
      "com.oplus.mms" to "Bank SMS",
      "com.coloros.mms" to "Bank SMS"
    )

    private val SMS_PACKAGES = setOf(
      "com.google.android.apps.messaging",
      "com.samsung.android.messaging",
      "com.android.mms",
      "com.xiaomi.mms",
      "com.oneplus.mms",
      "com.oplus.mms",
      "com.coloros.mms"
    )

    // Blocklist checked BEFORE amount/received parsing
    private val BLOCKLIST_KEYWORDS = listOf(
      "refund", "refunded", "reversed", "reversal",
      "failed", "failure", "declined", "unsuccessful",
      "returned", "cancelled", "canceled",
      "debited", "paid to", "sent to", "spent"
    )

    private val RECEIVED_KEYWORDS = listOf(
      "received", "paid you", "credited", "sent you",
      "got ₹", "got rs", "paid ₹", "paid rs",
      "payment of", "money received", "upi credit", "cr."
    )
    private val AMOUNT_PATTERN = Pattern.compile("(?:₹|Rs\\\\.?|INR)[\\\\s\\\\u00A0]*([0-9,]+(?:\\\\.[0-9]{1,2})?)", Pattern.CASE_INSENSITIVE)
    private val SUFFIX_AMOUNT_PATTERN = Pattern.compile("([0-9,]+(?:\\\\.[0-9]{1,2})?)[\\\\s\\\\u00A0]*(?:₹|Rs\\\\.?|INR|/-)", Pattern.CASE_INSENSITIVE)
    private val FALLBACK_AMOUNT_PATTERN = Pattern.compile("(?:received|credited|paid you)[\\\\s\\\\u00A0]+([0-9,]+(?:\\\\.[0-9]{1,2})?)", Pattern.CASE_INSENSITIVE)
    private val SENDER_PATTERN = Pattern.compile("(?:from|by)[\\\\s\\\\u00A0]+([A-Za-z0-9 ._-]{2,40})", Pattern.CASE_INSENSITIVE)
    private val MOBILE_VPA_PATTERN = Pattern.compile("(?<![0-9])([6-9][0-9]{9})(?=@)")

    fun makeDedupeKey(app: String, amount: String, payerName: String): String {
      val normPayer = payerName.trim().lowercase().replace(Regex("\\\\s+"), " ")
      return "\${app.lowercase()}|\${amount}|\${normPayer}"
    }

    fun pruneExpired(arr: JSONArray, now: Long): JSONArray {
      val out = JSONArray()
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        val capturedAt = obj.optLong("capturedAt", 0L)
        if (now - capturedAt <= CAPTURE_TTL_MS) {
          out.put(obj)
        }
      }
      return out
    }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    return START_STICKY
  }

  override fun onListenerConnected() {
    super.onListenerConnected()
    isServiceConnected = true
    saveDebugLog(applicationContext, "SERVICE: Listener connected & ready")
  }

  override fun onListenerDisconnected() {
    super.onListenerDisconnected()
    isServiceConnected = false
    saveDebugLog(applicationContext, "SERVICE: Listener disconnected, requesting rebind")
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      try {
        requestRebind(ComponentName(this, PaymentNotificationService::class.java))
      } catch (_: Exception) {}
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    if (sbn.packageName == applicationContext.packageName) return

    val notif = sbn.notification ?: return
    // Ignore ongoing service notifications (e.g. PhonePe Business soundbox/foreground) & group summaries
    if ((notif.flags and Notification.FLAG_ONGOING_EVENT) != 0) return
    if ((notif.flags and Notification.FLAG_GROUP_SUMMARY) != 0) {
      if (SUPPORTED_PACKAGES.containsKey(sbn.packageName)) {
        val sumTitle = notif.extras?.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim() ?: ""
        val sumText = notif.extras?.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim() ?: ""
        val sumCombined = "\$sumTitle \$sumText".trim()
        if (sumCombined.isNotEmpty()) {
          saveDebugLog(applicationContext, "IGNORED_SUMMARY (\${sbn.packageName}): \${sumCombined.take(120)}")
        }
      }
      return
    }

    val extras = notif.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim() ?: ""
    val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim() ?: ""
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim() ?: ""
    val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim() ?: ""
    val textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
      ?.mapNotNull { it?.toString()?.trim() }
      ?.filter { it.isNotEmpty() }
      ?.joinToString(" ") ?: ""

    val combined = listOf(title, text, bigText, subText, textLines)
      .filter { it.isNotEmpty() }
      .distinct()
      .joinToString(" ")
    val lower = combined.lowercase()

    val appLabel = SUPPORTED_PACKAGES[sbn.packageName]
    if (appLabel == null) {
      if (lower.contains("₹") || lower.contains("rs.") || lower.contains("inr") ||
          (lower.contains("upi") && (lower.contains("received") || lower.contains("credited")))) {
        saveDebugLog(applicationContext, "UNSUPPORTED_PKG (\${sbn.packageName}): \${combined.take(120)}")
      }
      return
    }
    val now = System.currentTimeMillis()
    val isSmsApp = SMS_PACKAGES.contains(sbn.packageName)

    saveDebugLog(applicationContext, "\${sbn.packageName}: \${combined.take(160)}")

    // 1. Blocklist check BEFORE parsing amount/credit
    if (BLOCKLIST_KEYWORDS.any { lower.contains(it) }) {
      // Ignore normal outgoing/debit SMS notifications to reduce noise
      if (isSmsApp) return
      val amountMatcher = AMOUNT_PATTERN.matcher(combined)
      val amt = if (amountMatcher.find()) {
        amountMatcher.group(1)?.replace(",", "") ?: ""
      } else ""
      val reviewRecord = JSONObject().apply {
        put("id", UUID.randomUUID().toString())
        put("status", "NEEDS_REVIEW")
        put("app", appLabel)
        put("amount", amt)
        put("payerName", "")
        put("rawText", combined.take(240))
        put("capturedAt", now)
      }
      savePendingPayment(applicationContext, reviewRecord, now)
      UpiListenerModule.emitPaymentCaptured(reviewRecord)
      return
    }

    // 2. Try parsing ₹ amount (or suffix ₹/Rs/INR or fallback amount after received/credited keyword)
    val amountMatcher = AMOUNT_PATTERN.matcher(combined)
    val suffixMatcher = SUFFIX_AMOUNT_PATTERN.matcher(combined)
    val fallbackMatcher = FALLBACK_AMOUNT_PATTERN.matcher(combined)
    val hasReceivedKeyword = RECEIVED_KEYWORDS.any { lower.contains(it) }

    val matchedAmountStr = when {
      amountMatcher.find() -> amountMatcher.group(1)
      suffixMatcher.find() -> suffixMatcher.group(1)
      fallbackMatcher.find() -> fallbackMatcher.group(1)
      else -> null
    }

    if (matchedAmountStr == null) {
      // For SMS apps, do not surface non-payment chat messages
      if (isSmsApp) return
      // Silent parse failure guard: surface only if received-keyword or hidden content (deduped 90s)
      if (combined.isEmpty() || hasReceivedKeyword || lower.contains("hidden")) {
        val unclearKey = makeDedupeKey(appLabel, "UNCLEAR", "")
        if (isDuplicateWithinWindow(applicationContext, unclearKey, now)) return
        val unclearRecord = JSONObject().apply {
          put("id", UUID.randomUUID().toString())
          put("status", "UNCLEAR_AMOUNT")
          put("dedupeKey", unclearKey)
          put("app", appLabel)
          put("amount", "")
          put("payerName", "")
          put("rawText", if (combined.isEmpty()) "Notification details hidden" else combined.take(240))
          put("capturedAt", now)
        }
        savePendingPayment(applicationContext, unclearRecord, now)
        UpiListenerModule.emitPaymentCaptured(unclearRecord)
      }
      return
    }

    // For SMS apps, require a received/credit keyword; for dedicated UPI apps, any ₹ amount not on blocklist is captured
    if (isSmsApp && !hasReceivedKeyword) return

    val rawAmount = matchedAmountStr.replace(",", "")
    val amountVal = rawAmount.toDoubleOrNull() ?: return
    if (amountVal <= 0.0) return

    val formattedAmount = String.format("%.2f", amountVal)
    var payerName = ""
    val senderMatcher = SENDER_PATTERN.matcher(combined)
    if (senderMatcher.find()) {
      payerName = senderMatcher.group(1)?.trim() ?: ""
    }

    var payerMobile = ""
    val mobileMatcher = MOBILE_VPA_PATTERN.matcher(combined)
    if (mobileMatcher.find()) {
      payerMobile = mobileMatcher.group(1) ?: ""
    }

    // 3. Dedupe on (app, amount, payerName) within 90s against pending & already-consumed captures
    val dedupeKey = makeDedupeKey(appLabel, formattedAmount, payerName)
    if (isDuplicateWithinWindow(applicationContext, dedupeKey, now)) {
      return
    }

    val record = JSONObject().apply {
      put("id", UUID.randomUUID().toString())
      put("status", "READY")
      put("dedupeKey", dedupeKey)
      put("app", appLabel)
      put("amount", formattedAmount)
      put("payerName", payerName)
      put("payerMobile", payerMobile)
      put("rawText", combined.take(240))
      put("capturedAt", now)
    }

    savePendingPayment(applicationContext, record, now)
    UpiListenerModule.emitPaymentCaptured(record)
  }

  private fun isDuplicateWithinWindow(context: Context, dedupeKey: String, now: Long): Boolean {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    // Check active pending items
    val pendingRaw = prefs.getString(KEY_PENDING, "[]") ?: "[]"
    val pendingArr = try { JSONArray(pendingRaw) } catch (_: Exception) { JSONArray() }
    for (i in 0 until pendingArr.length()) {
      val obj = pendingArr.optJSONObject(i) ?: continue
      if (obj.optString("dedupeKey") == dedupeKey && (now - obj.optLong("capturedAt", 0L)) <= DEDUPE_WINDOW_MS) {
        return true
      }
    }

    // Check recently consumed items
    val consumedRaw = prefs.getString(KEY_CONSUMED, "{}") ?: "{}"
    val consumedObj = try { JSONObject(consumedRaw) } catch (_: Exception) { JSONObject() }
    val consumedAt = consumedObj.optLong(dedupeKey, 0L)
    return consumedAt > 0L && (now - consumedAt) <= DEDUPE_WINDOW_MS
  }

  private fun savePendingPayment(context: Context, record: JSONObject, now: Long) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val existingRaw = prefs.getString(KEY_PENDING, "[]") ?: "[]"
    val rawArr = try { JSONArray(existingRaw) } catch (_: Exception) { JSONArray() }
    val arr = pruneExpired(rawArr, now)

    val updated = JSONArray()
    updated.put(record)
    val limit = minOf(arr.length(), 24)
    for (i in 0 until limit) {
      updated.put(arr.getJSONObject(i))
    }
    prefs.edit().putString(KEY_PENDING, updated.toString()).apply()
  }

  private fun saveDebugLog(context: Context, entry: String) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val raw = prefs.getString(KEY_DEBUG_LOGS, "[]") ?: "[]"
    val arr = try { JSONArray(raw) } catch (_: Exception) { JSONArray() }
    val updated = JSONArray()
    updated.put(entry)
    for (i in 0 until minOf(arr.length(), 4)) {
      updated.put(arr.getString(i))
    }
    prefs.edit().putString(KEY_DEBUG_LOGS, updated.toString()).apply()
  }
}
`;

const UPI_LISTENER_MODULE_KT = `package ${PACKAGE_NAME}

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.service.notification.NotificationListenerService
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONArray
import org.json.JSONObject

class UpiListenerModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  companion object {
    @Volatile
    private var activeContext: ReactApplicationContext? = null

    fun emitPaymentCaptured(record: JSONObject) {
      val ctx = activeContext ?: return
      if (!ctx.hasActiveReactInstance()) return
      val map = Arguments.createMap().apply {
        putString("id", record.optString("id"))
        putString("status", record.optString("status", "READY"))
        putString("app", record.optString("app"))
        putString("amount", record.optString("amount"))
        putString("payerName", record.optString("payerName"))
        putString("payerMobile", record.optString("payerMobile"))
        putString("rawText", record.optString("rawText"))
        putDouble("capturedAt", record.optDouble("capturedAt"))
      }
      ctx
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("onUpiPaymentCaptured", map)
    }
  }

  init {
    activeContext = reactContext
  }

  override fun getName(): String = "UpiListenerModule"

  @ReactMethod
  fun isPermissionGranted(promise: Promise) {
    try {
      val enabledPackages = NotificationManagerCompat.getEnabledListenerPackages(reactContext)
      val granted = enabledPackages.contains(reactContext.packageName)
      if (granted && android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N) {
        try {
          android.service.notification.NotificationListenerService.requestRebind(
            android.content.ComponentName(reactContext, PaymentNotificationService::class.java)
          )
        } catch (_: Exception) {}
      }
      promise.resolve(granted)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun runDiagnosticsAndFix(promise: Promise) {
    try {
      val enabledPackages = NotificationManagerCompat.getEnabledListenerPackages(reactContext)
      val permissionGranted = enabledPackages.contains(reactContext.packageName)
      val initiallyConnected = PaymentNotificationService.isServiceConnected
      val pm = reactContext.getSystemService(Context.POWER_SERVICE) as PowerManager
      val batteryIgnored = pm.isIgnoringBatteryOptimizations(reactContext.packageName)

      val prefs = reactContext.getSharedPreferences(
        PaymentNotificationService.PREFS_NAME,
        Context.MODE_PRIVATE
      )
      val pendingRaw = prefs.getString(PaymentNotificationService.KEY_PENDING, "[]") ?: "[]"
      val pendingCount = try { JSONArray(pendingRaw).length() } catch (_: Exception) { 0 }

      fun buildReport(connected: Boolean, rebindAttempted: Boolean, rebindSucceeded: Boolean) {
        val logsRaw = prefs.getString(PaymentNotificationService.KEY_DEBUG_LOGS, "[]") ?: "[]"
        val logsArr = try { JSONArray(logsRaw) } catch (_: Exception) { JSONArray() }
        val logsList = Arguments.createArray()
        for (i in 0 until logsArr.length()) {
          logsList.pushString(logsArr.optString(i))
        }
        val map = Arguments.createMap().apply {
          putBoolean("permissionGranted", permissionGranted)
          putBoolean("serviceConnected", connected)
          putBoolean("rebindAttempted", rebindAttempted)
          putBoolean("rebindSucceeded", rebindSucceeded)
          putBoolean("batteryIgnored", batteryIgnored)
          putString("manufacturer", Build.MANUFACTURER ?: "Android")
          putInt("sdkInt", Build.VERSION.SDK_INT)
          putInt("pendingCount", pendingCount)
          putArray("debugLogs", logsList)
        }
        promise.resolve(map)
      }

      if (permissionGranted && !initiallyConnected && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        try {
          NotificationListenerService.requestRebind(
            ComponentName(reactContext, PaymentNotificationService::class.java)
          )
        } catch (_: Exception) {}
        Handler(Looper.getMainLooper()).postDelayed({
          val nowConnected = PaymentNotificationService.isServiceConnected
          buildReport(nowConnected, true, nowConnected)
        }, 650L)
      } else {
        buildReport(initiallyConnected, false, initiallyConnected)
      }
    } catch (e: Exception) {
      promise.reject("DIAGNOSTICS_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun getDebugLogs(promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences(
        PaymentNotificationService.PREFS_NAME,
        Context.MODE_PRIVATE
      )
      val raw = prefs.getString(PaymentNotificationService.KEY_DEBUG_LOGS, "[]") ?: "[]"
      val arr = JSONArray(raw)
      val list = Arguments.createArray()
      for (i in 0 until arr.length()) {
        list.pushString(arr.getString(i))
      }
      promise.resolve(list)
    } catch (e: Exception) {
      promise.resolve(Arguments.createArray())
    }
  }

  @ReactMethod
  fun isBatteryOptimizationIgnored(promise: Promise) {
    try {
      val pm = reactContext.getSystemService(Context.POWER_SERVICE) as PowerManager
      promise.resolve(pm.isIgnoringBatteryOptimizations(reactContext.packageName))
    } catch (e: Exception) {
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun requestIgnoreBatteryOptimizations() {
    try {
      val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
        data = Uri.parse("package:\${reactContext.packageName}")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
    } catch (_: Exception) {
      val fallback = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(fallback)
    }
  }

  @ReactMethod
  fun getDeviceManufacturer(promise: Promise) {
    promise.resolve(Build.MANUFACTURER ?: "Android")
  }

  @ReactMethod
  fun openNotificationAccessSettings() {
    val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    reactContext.startActivity(intent)
  }

  @ReactMethod
  fun getPendingPayments(promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences(
        PaymentNotificationService.PREFS_NAME,
        Context.MODE_PRIVATE
      )
      val raw = prefs.getString(PaymentNotificationService.KEY_PENDING, "[]") ?: "[]"
      val now = System.currentTimeMillis()
      val arr = PaymentNotificationService.pruneExpired(JSONArray(raw), now)
      // Persist pruned list so expired items never accumulate
      prefs.edit().putString(PaymentNotificationService.KEY_PENDING, arr.toString()).apply()

      val result = Arguments.createArray()
      for (i in 0 until arr.length()) {
        val obj = arr.getJSONObject(i)
        val map = Arguments.createMap().apply {
          putString("id", obj.optString("id"))
          putString("status", obj.optString("status", "READY"))
          putString("app", obj.optString("app"))
          putString("amount", obj.optString("amount"))
          putString("payerName", obj.optString("payerName"))
          putString("payerMobile", obj.optString("payerMobile"))
          putString("rawText", obj.optString("rawText"))
          putDouble("capturedAt", obj.optDouble("capturedAt"))
        }
        result.pushMap(map)
      }
      promise.resolve(result)
    } catch (e: Exception) {
      promise.resolve(Arguments.createArray())
    }
  }

  @ReactMethod
  fun clearPendingPayment(id: String, promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences(
        PaymentNotificationService.PREFS_NAME,
        Context.MODE_PRIVATE
      )
      val raw = prefs.getString(PaymentNotificationService.KEY_PENDING, "[]") ?: "[]"
      val arr = JSONArray(raw)
      val updated = JSONArray()
      var consumedDedupeKey = ""

      for (i in 0 until arr.length()) {
        val obj = arr.getJSONObject(i)
        if (obj.optString("id") == id) {
          consumedDedupeKey = obj.optString("dedupeKey", "")
        } else {
          updated.put(obj)
        }
      }

      val editor = prefs.edit().putString(PaymentNotificationService.KEY_PENDING, updated.toString())

      if (consumedDedupeKey.isNotEmpty()) {
        val now = System.currentTimeMillis()
        val consumedRaw = prefs.getString(PaymentNotificationService.KEY_CONSUMED, "{}") ?: "{}"
        val consumedObj = try { JSONObject(consumedRaw) } catch (_: Exception) { JSONObject() }
        // Prune stale consumed keys
        val cleaned = JSONObject()
        val keys = consumedObj.keys()
        while (keys.hasNext()) {
          val k = keys.next()
          val ts = consumedObj.optLong(k, 0L)
          if (now - ts <= PaymentNotificationService.DEDUPE_WINDOW_MS) {
            cleaned.put(k, ts)
          }
        }
        cleaned.put(consumedDedupeKey, now)
        editor.putString(PaymentNotificationService.KEY_CONSUMED, cleaned.toString())
      }

      editor.apply()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun simulateTestPayment(promise: Promise) {
    try {
      val now = System.currentTimeMillis()
      val record = JSONObject().apply {
        put("id", java.util.UUID.randomUUID().toString())
        put("status", "READY")
        put("dedupeKey", "test|\${now}")
        put("app", "PhonePe Business")
        put("amount", "250.00")
        put("payerName", "Test Customer")
        put("rawText", "Received ₹250.00 from Test Customer")
        put("capturedAt", now)
      }
      val prefs = reactContext.getSharedPreferences(
        PaymentNotificationService.PREFS_NAME,
        Context.MODE_PRIVATE
      )
      val raw = prefs.getString(PaymentNotificationService.KEY_PENDING, "[]") ?: "[]"
      val arr = try { JSONArray(raw) } catch (_: Exception) { JSONArray() }
      val updated = JSONArray()
      updated.put(record)
      for (i in 0 until minOf(arr.length(), 24)) {
        updated.put(arr.getJSONObject(i))
      }
      prefs.edit().putString(PaymentNotificationService.KEY_PENDING, updated.toString()).apply()
      emitPaymentCaptured(record)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }
}
`;

const PACKAGE_REPLACED_RECEIVER_KT = `package ${PACKAGE_NAME}

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.notification.NotificationListenerService
import androidx.core.app.NotificationManagerCompat

class PackageReplacedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    if (intent?.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    try {
      val enabled = NotificationManagerCompat.getEnabledListenerPackages(context)
      if (enabled.contains(context.packageName) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        NotificationListenerService.requestRebind(
          ComponentName(context, PaymentNotificationService::class.java)
        )
      }
    } catch (_: Exception) {}
  }
}
`;

const UPI_LISTENER_PACKAGE_KT = `package ${PACKAGE_NAME}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class UpiListenerPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(UpiListenerModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;

function withPaymentNotificationListener(config) {
  // 1. Register NotificationListenerService + REQUEST_IGNORE_BATTERY_OPTIMIZATIONS in AndroidManifest.xml
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const batteryPerm = 'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS';
    if (!manifest['uses-permission'].some((p) => p.$?.['android:name'] === batteryPerm)) {
      manifest['uses-permission'].push({ $: { 'android:name': batteryPerm } });
    }

    const app = manifest.application?.[0];
    if (!app) return cfg;

    app.service = app.service || [];
    const serviceName = `${PACKAGE_NAME}.PaymentNotificationService`;
    const exists = app.service.some((s) => s.$?.['android:name'] === serviceName);

    if (!exists) {
      app.service.push({
        $: {
          'android:name': serviceName,
          'android:label': 'Prince Points Payment Reader',
          'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
          'android:exported': 'true',
          'android:stopWithTask': 'false',
        },
        'intent-filter': [
          {
            action: [
              {
                $: {
                  'android:name': 'android.service.notification.NotificationListenerService',
                },
              },
            ],
          },
        ],
      });
    }

    app.receiver = app.receiver || [];
    const receiverName = `${PACKAGE_NAME}.PackageReplacedReceiver`;
    if (!app.receiver.some((r) => r.$?.['android:name'] === receiverName)) {
      app.receiver.push({
        $: {
          'android:name': receiverName,
          'android:exported': 'false',
        },
        'intent-filter': [
          {
            action: [
              {
                $: {
                  'android:name': 'android.intent.action.MY_PACKAGE_REPLACED',
                },
              },
            ],
          },
        ],
      });
    }
    return cfg;
  });

  // 2. Register UpiListenerPackage in MainApplication.kt
  config = withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes('UpiListenerPackage()')) {
      contents = contents.replace(
        'PackageList(this).packages.apply {',
        'PackageList(this).packages.apply {\n              add(UpiListenerPackage())'
      );
      cfg.modResults.contents = contents;
    }
    return cfg;
  });

  // 3. Write Kotlin source files into android/app/src/main/java/com/itfosters/points/
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const targetDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app/src/main/java',
        ...PACKAGE_NAME.split('.')
      );
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(
        path.join(targetDir, 'PaymentNotificationService.kt'),
        PAYMENT_NOTIFICATION_SERVICE_KT
      );
      fs.writeFileSync(path.join(targetDir, 'UpiListenerModule.kt'), UPI_LISTENER_MODULE_KT);
      fs.writeFileSync(path.join(targetDir, 'UpiListenerPackage.kt'), UPI_LISTENER_PACKAGE_KT);
      fs.writeFileSync(
        path.join(targetDir, 'PackageReplacedReceiver.kt'),
        PACKAGE_REPLACED_RECEIVER_KT
      );
      return cfg;
    },
  ]);

  return config;
}

module.exports = withPaymentNotificationListener;
