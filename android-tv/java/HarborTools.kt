package app.harbor

import android.app.PictureInPictureParams
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.storage.StorageManager
import android.view.View
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import kotlin.concurrent.thread

/**
 * What the page cannot ask Android itself (src/lib/android-tv/tools.ts is the other
 * half): where videos can be saved, staying alive while one is, and the small
 * picture over other apps.
 */
class HarborTools(
  private val activity: MainActivity,
  private val web: WebView,
  private val player: HarborPlayer,
) {
  private val app = activity.applicationContext
  private val main = Handler(Looper.getMainLooper())
  private var page: JavaScriptReplyProxy? = null
  private var onHome = false

  private val storage = object : BroadcastReceiver() {
    // The app's own folder on a stick that was just plugged in takes a moment.
    override fun onReceive(context: Context, intent: Intent) {
      main.postDelayed({ send(volumes()) }, 1_500)
    }
  }

  init {
    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
      WebViewCompat.addWebMessageListener(
        web,
        "HarborTools",
        setOf("http://tauri.localhost", "https://tauri.localhost"),
      ) { _, message, _, isMainFrame, reply ->
        val text = message.data
        if (isMainFrame && text != null) {
          page = reply
          runCatching { handle(JSONObject(text)) }
        }
      }
    }
    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_MEDIA_MOUNTED)
      addAction(Intent.ACTION_MEDIA_UNMOUNTED)
      addAction(Intent.ACTION_MEDIA_REMOVED)
      addAction(Intent.ACTION_MEDIA_BAD_REMOVAL)
      addDataScheme("file")
    }
    app.registerReceiver(storage, filter)
  }

  private fun handle(m: JSONObject) {
    when (m.getString("c")) {
      "volumes" -> send(volumes())
      "keep" -> HarborKeep.hold(activity, m.optString("text"))
      "letgo" -> HarborKeep.release(activity)
      "pip" -> send(JSONObject().put("t", "pip").put("can", canShrink()))
      "pip-enter" -> shrink()
      "pip-home" -> onHome = m.getBoolean("on")
      "files" -> aside { files() }
      "file-save" -> aside {
        val ok = HarborFiles.save(app, m.getString("name"), m.getString("text"))
        JSONObject().put("t", "file-saved").put("ok", ok)
      }
      "file-read" -> aside {
        val text = HarborFiles.read(app, m.getString("id").toLong())
        JSONObject().put("t", "file-read").put("text", text ?: "")
      }
    }
  }

  /** Files are slow on a stick, so they are never touched on the thread that draws. */
  private fun aside(work: () -> JSONObject) {
    thread {
      val answer = runCatching(work).getOrNull() ?: return@thread
      main.post { send(answer) }
    }
  }

  private fun files(): JSONObject =
    JSONObject()
      .put("t", "files")
      .put("can", HarborFiles.can())
      .put("list", HarborFiles.list(app))

  private fun volumes(): JSONObject {
    val manager = activity.getSystemService(StorageManager::class.java)
    val list = JSONArray()
    // The first one is the device itself.
    activity.getExternalFilesDirs(null).filterNotNull().forEach { dir ->
      val state = runCatching { Environment.getExternalStorageState(dir) }.getOrNull()
      if (state != Environment.MEDIA_MOUNTED) return@forEach
      val removable = runCatching { Environment.isExternalStorageRemovable(dir) }.getOrDefault(false)
      val name = runCatching { manager.getStorageVolume(dir)?.getDescription(activity) }.getOrNull()
      list.put(
        JSONObject().put("path", dir.path).put("removable", removable).put("name", name ?: ""),
      )
    }
    return JSONObject().put("t", "volumes").put("list", list)
  }

  private fun canShrink(): Boolean =
    Build.VERSION.SDK_INT >= 26 &&
      activity.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)

  private fun shrink(): Boolean {
    if (!canShrink() || Build.VERSION.SDK_INT < 26) return false
    val shape = player.shape() ?: return false
    val entered = runCatching {
      activity.enterPictureInPictureMode(
        PictureInPictureParams.Builder().setAspectRatio(shape).build(),
      )
    }.getOrDefault(false)
    if (!entered) send(JSONObject().put("t", "pip-failed"))
    return entered
  }

  /** Home was pressed. */
  fun leaving() {
    if (onHome && player.isPlaying()) shrink()
  }

  /** The page is laid out for a whole television, so only the video stays in the small picture. */
  fun shrunk(small: Boolean) {
    web.visibility = if (small) View.INVISIBLE else View.VISIBLE
    if (small) web.onResume() else web.requestFocus()
    send(JSONObject().put("t", "pip-now").put("on", small))
  }

  fun stop() {
    runCatching { app.unregisterReceiver(storage) }
    HarborKeep.release(activity)
  }

  private fun send(m: JSONObject) {
    val to = page ?: return
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
    runCatching { to.postMessage(m.toString()) }
  }
}
