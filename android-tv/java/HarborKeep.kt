package app.harbor

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log

/**
 * Keeps Pier alive while a video is being saved or a channel recorded, also when
 * another app is open or the screen is off. The work itself is done in Rust.
 */
class HarborKeep : Service() {
  private var awake: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val shown = runCatching {
      val note = notification(intent?.getStringExtra("text").orEmpty())
      if (Build.VERSION.SDK_INT >= 29) {
        startForeground(1, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
      } else {
        startForeground(1, note)
      }
    }
    if (shown.isFailure) {
      Log.w("HarborKeep", "not kept", shown.exceptionOrNull())
      stopSelf()
      return START_NOT_STICKY
    }
    if (awake == null) {
      awake = getSystemService(PowerManager::class.java)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pier:saving")
        .apply { setReferenceCounted(false); acquire(6 * 60 * 60 * 1000L) }
    }
    return START_NOT_STICKY
  }

  // Android lets this kind of work run six hours a day.
  override fun onTimeout(startId: Int, fgsType: Int) {
    stopSelf()
  }

  override fun onDestroy() {
    awake?.let { if (it.isHeld) it.release() }
    awake = null
    super.onDestroy()
  }

  private fun notification(text: String): Notification {
    val manager = getSystemService(NotificationManager::class.java)
    val builder = if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL, "Pier", NotificationManager.IMPORTANCE_LOW),
      )
      Notification.Builder(this, CHANNEL)
    } else {
      @Suppress("DEPRECATION") Notification.Builder(this)
    }
    val open = PendingIntent.getActivity(
      this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE,
    )
    return builder
      .setSmallIcon(android.R.drawable.stat_sys_download)
      .setContentTitle("Pier")
      .setContentText(text)
      .setContentIntent(open)
      .setOngoing(true)
      .build()
  }

  companion object {
    private const val CHANNEL = "saving"

    fun hold(context: Context, text: String) {
      val start = Intent(context, HarborKeep::class.java).putExtra("text", text)
      // Refused when Pier is not in front; the work then goes on for as long as Android lets it.
      runCatching {
        if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(start)
        else context.startService(start)
      }.onFailure { Log.w("HarborKeep", "not started", it) }
    }

    fun release(context: Context) {
      context.stopService(Intent(context, HarborKeep::class.java))
    }
  }
}
