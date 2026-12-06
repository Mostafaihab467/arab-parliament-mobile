package com.mostafaihab20199.arabparliament.alerts

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.mostafaihab20199.arabparliament.BuildConfig
import com.mostafaihab20199.arabparliament.MainActivity
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets

/**
 * Keeps session alerts arriving after the member leaves or closes the app.
 * Android cannot wake a killed app without Firebase, so this process polls the inbox.
 */
class AlertService : Service() {
  private var worker: Thread? = null
  @Volatile private var stopped = false

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val posted = runCatching {
      if (Build.VERSION.SDK_INT >= 34) {
        startForeground(ONGOING_ID, ongoing(), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
      } else {
        startForeground(ONGOING_ID, ongoing())
      }
    }.isSuccess
    if (!posted || !configFile(this).exists()) {
      stopSelf()
      return START_NOT_STICKY
    }
    if (worker?.isAlive != true) {
      stopped = false
      worker = Thread({ loop() }, "session-alerts").also { it.start() }
    }
    return START_STICKY
  }

  override fun onDestroy() {
    stopped = true
    worker?.interrupt()
    super.onDestroy()
  }

  private fun loop() {
    val seenFile = File(filesDir, SEEN_FILE)
    val seen = if (seenFile.exists()) seenFile.readLines().filter { it.isNotBlank() }.toMutableSet() else mutableSetOf()
    var primed = seenFile.exists()
    while (!stopped) {
      try {
        // Foreground app uses SignalR; only prime once while open, then skip HTTP polling until closed.
        if (primed && appIsOpen()) {
          sleep()
          continue
        }
        val config = readConfig()
        if (config == null) {
          stopSelf()
          return
        }
        val items = load(config)
        if (items == null) {
          sleep()
          continue
        }
        var changed = false
        for (item in items) {
          if (!seen.add(item.id)) continue
          changed = true
          if (primed && item.unread && !appIsOpen()) show(item)
        }
        primed = true
        if (changed || !seenFile.exists()) {
          seenFile.writeText(seen.toList().takeLast(200).joinToString("\n"))
        }
      } catch (_: InterruptedException) {
        return
      } catch (_: Exception) {
        // The next pass retries. A dead network must not kill the listener.
      }
      sleep()
    }
  }

  private fun sleep() {
    try {
      Thread.sleep(5_000L)
    } catch (_: InterruptedException) {
      stopped = true
    }
  }

  private fun readConfig(): JSONObject? {
    val file = configFile(this)
    if (!file.exists()) return null
    return runCatching { JSONObject(file.readText()) }.getOrNull()
  }

  private fun load(config: JSONObject): List<Notice>? {
    var access = config.optString("access")
    val refresh = config.optString("refresh")
    val base = config.optString("base").trimEnd('/')
    if (access.isBlank() || base.isBlank()) return null
    var response = get("$base/notifications", access)
    if (response.code == 401 && refresh.isNotBlank()) {
      val renewed = renew(base, refresh) ?: return null
      access = renewed
      config.put("access", renewed)
      configFile(this).writeText(config.toString())
      response = get("$base/notifications", access)
    }
    if (response.code !in 200..299 || response.body.isBlank()) return null
    val trimmed = response.body.trim()
    val array = if (trimmed.startsWith("{")) {
      JSONObject(trimmed).optJSONArray("items") ?: return null
    } else {
      org.json.JSONArray(trimmed)
    }
    val items = ArrayList<Notice>(array.length())
    for (index in 0 until array.length()) {
      val row = array.optJSONObject(index) ?: continue
      val id = row.optString("id")
      if (id.isBlank()) continue
      val title = titleOf(row.opt("title"))
      val sessionId = row.optString("refId")
      val unread = row.isNull("readAt")
      items.add(Notice(id, title, sessionId, unread))
    }
    return items
  }

  private fun renew(base: String, refresh: String): String? {
    val connection = (URL("$base/auth/refresh").openConnection() as HttpURLConnection).apply {
      requestMethod = "POST"
      connectTimeout = 12_000
      readTimeout = 12_000
      doOutput = true
      setRequestProperty("Content-Type", "application/json")
      setRequestProperty("x-platform", "android")
      setRequestProperty("x-app-channel", CHANNEL_HEADER)
    }
    connection.outputStream.use { it.write("""{"refreshToken":${JSONObject.quote(refresh)}}""".toByteArray(StandardCharsets.UTF_8)) }
    val code = connection.responseCode
    val text = (if (code in 200..299) connection.inputStream else connection.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
    connection.disconnect()
    if (code !in 200..299) return null
    return runCatching { JSONObject(text).optString("accessToken").ifBlank { null } }.getOrNull()
  }

  private fun get(url: String, access: String): HttpResult {
    val connection = (URL(url).openConnection() as HttpURLConnection).apply {
      requestMethod = "GET"
      connectTimeout = 12_000
      readTimeout = 12_000
      setRequestProperty("Authorization", "Bearer $access")
      setRequestProperty("x-platform", "android")
      setRequestProperty("x-app-channel", CHANNEL_HEADER)
    }
    val code = connection.responseCode
    val text = (if (code in 200..299) connection.inputStream else connection.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
    connection.disconnect()
    return HttpResult(code, text)
  }

  private fun titleOf(value: Any?): String {
    if (value is String && value.isNotBlank()) return value
    if (value is JSONObject) {
      val arabic = value.optString("ar")
      if (arabic.isNotBlank()) return arabic
      val english = value.optString("en")
      if (english.isNotBlank()) return english
    }
    return "تنبيه من البرلمان العربي"
  }

  private fun appIsOpen(): Boolean {
    val beat = File(filesDir, BEAT_FILE)
    return beat.exists() && System.currentTimeMillis() - beat.lastModified() < 15_000
  }

  private fun show(item: Notice) {
    val launch = Intent(this, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
      putExtra("sessionId", item.sessionId)
    }
    val pending = PendingIntent.getActivity(
      this,
      item.id.hashCode(),
      launch,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val notification = NotificationCompat.Builder(this, ALERTS)
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("البرلمان العربي")
      .setContentText(item.title)
      .setStyle(NotificationCompat.BigTextStyle().bigText(item.title))
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setAutoCancel(true)
      .setContentIntent(pending)
      .build()
    manager().notify(item.id.hashCode(), notification)
  }

  private fun ongoing(): Notification {
    val manager = manager()
    if (Build.VERSION.SDK_INT >= 26) {
      if (manager.getNotificationChannel(LINK) == null) {
        manager.createNotificationChannel(NotificationChannel(LINK, "اتصال التنبيهات", NotificationManager.IMPORTANCE_MIN).apply {
          setSound(null, null)
          enableVibration(false)
          setShowBadge(false)
        })
      }
      if (manager.getNotificationChannel(ALERTS) == null) {
        manager.createNotificationChannel(NotificationChannel(ALERTS, "جلسات البرلمان", NotificationManager.IMPORTANCE_HIGH).apply {
          setLockscreenVisibility(Notification.VISIBILITY_PUBLIC)
          enableVibration(true)
        })
      }
    }
    val open = PendingIntent.getActivity(
      this,
      0,
      Intent(this, MainActivity::class.java),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    return NotificationCompat.Builder(this, LINK)
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("البرلمان العربي")
      .setContentText("التنبيهات تعمل حتى بعد إغلاق التطبيق")
      .setOngoing(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_MIN)
      .setContentIntent(open)
      .build()
  }

  private fun manager() = getSystemService(NotificationManager::class.java)

  private data class Notice(val id: String, val title: String, val sessionId: String, val unread: Boolean)
  private data class HttpResult(val code: Int, val body: String)

  companion object {
    const val ONGOING_ID = 41001
    private const val LINK = "parliament-link"
    private const val ALERTS = "parliament"
    private const val CONFIG_FILE = "session-alerts.json"
    private const val SEEN_FILE = "session-alerts-seen.txt"
    private val CHANNEL_HEADER = if (BuildConfig.DEBUG) "dev" else "release"
    const val BEAT_FILE = "session-alerts-beat"

    fun configFile(context: Context) = File(context.filesDir, CONFIG_FILE)

    fun ensure(context: Context) {
      if (!configFile(context).exists()) return
      if (Build.VERSION.SDK_INT >= 33 &&
        context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
      ) return
      val intent = Intent(context, AlertService::class.java)
      try {
        if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent) else context.startService(intent)
      } catch (_: Exception) {
        // Android refuses a foreground start from the background until the member opens the app.
      }
    }
  }
}

class AlertBoot : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    AlertService.ensure(context.applicationContext)
  }
}
