package app.harbor

import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import org.json.JSONArray
import org.json.JSONObject

/**
 * Backups in the device's own Downloads folder. Android lets an app read there only what it
 * saved itself, so a file that came another way has to be restored from a phone.
 */
object HarborFiles {
  private const val ENDING = ".harbx"

  /** Before Android 10 this would need a permission nobody gives on a television. */
  fun can(): Boolean = Build.VERSION.SDK_INT >= 29

  /** The newest first. */
  fun list(context: Context): JSONArray {
    val out = JSONArray()
    if (Build.VERSION.SDK_INT < 29) return out
    runCatching {
      context.contentResolver.query(
        MediaStore.Downloads.EXTERNAL_CONTENT_URI,
        arrayOf(MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME),
        "${MediaStore.MediaColumns.DISPLAY_NAME} LIKE ?",
        arrayOf("%$ENDING"),
        "${MediaStore.MediaColumns.DATE_ADDED} DESC",
      )?.use { rows ->
        while (rows.moveToNext() && out.length() < 8) {
          out.put(
            JSONObject().put("id", rows.getLong(0).toString()).put("name", rows.getString(1) ?: ""),
          )
        }
      }
    }
    return out
  }

  fun save(context: Context, name: String, text: String): Boolean =
    Build.VERSION.SDK_INT >= 29 && name.endsWith(ENDING) && write(context, name, text)

  fun read(context: Context, id: Long): String? {
    if (Build.VERSION.SDK_INT < 29) return null
    val uri = ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id)
    return runCatching {
      context.contentResolver.openInputStream(uri)?.use { it.readBytes().toString(Charsets.UTF_8) }
    }.getOrNull()
  }

  @RequiresApi(29)
  private fun write(context: Context, name: String, text: String): Boolean {
    val files = context.contentResolver
    val uri = runCatching {
      files.insert(
        MediaStore.Downloads.EXTERNAL_CONTENT_URI,
        ContentValues().apply {
          put(MediaStore.MediaColumns.DISPLAY_NAME, name)
          put(MediaStore.MediaColumns.MIME_TYPE, "application/octet-stream")
          put(MediaStore.MediaColumns.IS_PENDING, 1)
        },
      )
    }.getOrNull() ?: return false
    val written = runCatching {
      val out = files.openOutputStream(uri) ?: error("no file")
      out.use { it.write(text.toByteArray(Charsets.UTF_8)) }
      files.update(
        uri,
        ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) },
        null,
        null,
      )
    }.isSuccess
    // A half written backup is worse than none.
    if (!written) runCatching { files.delete(uri, null, null) }
    return written
  }
}
