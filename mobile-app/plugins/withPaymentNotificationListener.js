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
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.regex.Pattern

class PaymentNotificationService : NotificationListenerService() {

  companion object {
    const val PREFS_NAME = "pp_upi_listener_prefs"
    const val KEY_PENDING = "pending_payments"

    private val SUPPORTED_PACKAGES = mapOf(
      "com.phonepe.app" to "PhonePe",
      "com.phonepe.app.business" to "PhonePe Business",
      "com.google.android.apps.nbu.paisa.user" to "Google Pay",
      "com.google.android.apps.nbu.paisa.merchant" to "GPay Business",
      "net.one97.paytm" to "Paytm",
      "com.paytm.merchants" to "Paytm Business",
      "com.bharatpe.app" to "BharatPe",
      "in.org.npci.upiapp" to "BHIM",
      "in.amazon.mShop.android.shopping" to "Amazon Pay"
    )

    private val RECEIVED_KEYWORDS = listOf("received", "paid you", "credited", "sent you")
    private val AMOUNT_PATTERN = Pattern.compile("(?:₹|Rs\\\\.?|INR)\\\\s*([0-9,]+(?:\\\\.[0-9]{1,2})?)", Pattern.CASE_INSENSITIVE)
    private val SENDER_PATTERN = Pattern.compile("(?:from|by)\\\\s+([A-Za-z0-9 ._-]{2,40})", Pattern.CASE_INSENSITIVE)
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    val appLabel = SUPPORTED_PACKAGES[sbn.packageName] ?: return

    val extras = sbn.notification?.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim() ?: ""
    val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim() ?: ""
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim() ?: ""

    val combined = listOf(title, text, bigText).filter { it.isNotEmpty() }.joinToString(" ")
    if (combined.isEmpty()) return

    val lower = combined.lowercase()
    if (RECEIVED_KEYWORDS.none { lower.contains(it) }) return

    val amountMatcher = AMOUNT_PATTERN.matcher(combined)
    if (!amountMatcher.find()) return
    val rawAmount = amountMatcher.group(1)?.replace(",", "") ?: return
    val amountVal = rawAmount.toDoubleOrNull() ?: return
    if (amountVal <= 0.0) return

    var payerName = ""
    val senderMatcher = SENDER_PATTERN.matcher(combined)
    if (senderMatcher.find()) {
      payerName = senderMatcher.group(1)?.trim() ?: ""
    }

    val record = JSONObject().apply {
      put("id", UUID.randomUUID().toString())
      put("app", appLabel)
      put("amount", String.format("%.2f", amountVal))
      put("payerName", payerName)
      put("rawText", combined.take(240))
      put("capturedAt", System.currentTimeMillis())
    }

    savePendingPayment(applicationContext, record)
    UpiListenerModule.emitPaymentCaptured(record)
  }

  private fun savePendingPayment(context: Context, record: JSONObject) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val existingRaw = prefs.getString(KEY_PENDING, "[]") ?: "[]"
    val arr = try { JSONArray(existingRaw) } catch (_: Exception) { JSONArray() }

    val updated = JSONArray()
    updated.put(record)
    // Keep most recent 25 captured payments
    val limit = minOf(arr.length(), 24)
    for (i in 0 until limit) {
      updated.put(arr.getJSONObject(i))
    }
    prefs.edit().putString(KEY_PENDING, updated.toString()).apply()
  }
}
`;

const UPI_LISTENER_MODULE_KT = `package ${PACKAGE_NAME}

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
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
        putString("app", record.optString("app"))
        putString("amount", record.optString("amount"))
        putString("payerName", record.optString("payerName"))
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
      val flat = Settings.Secure.getString(
        reactContext.contentResolver,
        "enabled_notification_listeners"
      ) ?: ""
      val cn = ComponentName(reactContext, PaymentNotificationService::class.java).flattenToString()
      promise.resolve(flat.contains(cn))
    } catch (e: Exception) {
      promise.resolve(false)
    }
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
      val arr = JSONArray(raw)
      val result = Arguments.createArray()
      for (i in 0 until arr.length()) {
        val obj = arr.getJSONObject(i)
        val map = Arguments.createMap().apply {
          putString("id", obj.optString("id"))
          putString("app", obj.optString("app"))
          putString("amount", obj.optString("amount"))
          putString("payerName", obj.optString("payerName"))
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
      for (i in 0 until arr.length()) {
        val obj = arr.getJSONObject(i)
        if (obj.optString("id") != id) {
          updated.put(obj)
        }
      }
      prefs.edit().putString(PaymentNotificationService.KEY_PENDING, updated.toString()).apply()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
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
  // 1. Register NotificationListenerService in AndroidManifest.xml
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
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
      return cfg;
    },
  ]);

  return config;
}

module.exports = withPaymentNotificationListener;
