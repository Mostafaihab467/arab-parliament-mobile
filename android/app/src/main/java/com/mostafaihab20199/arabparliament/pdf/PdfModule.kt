package com.mostafaihab20199.arabparliament.pdf

import android.content.ContentValues
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.concurrent.Executors
import kotlin.math.max

class PdfModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  private val worker = Executors.newSingleThreadExecutor()

  override fun getName() = NAME

  @ReactMethod
  fun inspect(uriOrPath: String, promise: Promise) {
    worker.execute {
      try {
        val file = resolvePdf(uriOrPath)
        ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
          PdfRenderer(fd).use { renderer ->
            val pages = Arguments.createArray()
            for (index in 0 until renderer.pageCount) {
              renderer.openPage(index).use { page ->
                val item = Arguments.createMap()
                item.putInt("index", index)
                item.putInt("width", max(1, page.width))
                item.putInt("height", max(1, page.height))
                pages.pushMap(item)
              }
            }
            val result = Arguments.createMap()
            result.putInt("pageCount", renderer.pageCount)
            result.putArray("pages", pages)
            promise.resolve(result)
          }
        }
      } catch (caught: Exception) {
        promise.reject("PDF_INSPECT", caught.message ?: "تعذر قراءة ملف PDF", caught)
      }
    }
  }

  @ReactMethod
  fun renderPage(uriOrPath: String, pageIndex: Int, targetWidth: Int, promise: Promise) {
    worker.execute {
      try {
        val file = resolvePdf(uriOrPath)
        val clampedWidth = targetWidth.coerceIn(360, 2200)
        val cacheDir = File(reactApplicationContext.cacheDir, "pdf-pages").apply { mkdirs() }
        val key = "${file.absolutePath}:${file.lastModified()}:${file.length()}:$pageIndex:$clampedWidth".hashCode().toUInt().toString(16)
        val out = File(cacheDir, "page_${pageIndex}_$key.jpg")
        if (out.exists() && out.length() > 0) {
          promise.resolve(Uri.fromFile(out).toString())
          return@execute
        }

        ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
          PdfRenderer(fd).use { renderer ->
            if (pageIndex < 0 || pageIndex >= renderer.pageCount) {
              throw IllegalArgumentException("رقم الصفحة غير صالح")
            }
            renderer.openPage(pageIndex).use { page ->
              val ratio = page.height.toDouble() / max(1, page.width).toDouble()
              val height = max(1, (clampedWidth * ratio).toInt())
              val bitmap = Bitmap.createBitmap(clampedWidth, height, Bitmap.Config.ARGB_8888)
              try {
                Canvas(bitmap).drawColor(Color.WHITE)
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                val tmp = File(cacheDir, "${out.name}.tmp")
                FileOutputStream(tmp).use { stream ->
                  bitmap.compress(Bitmap.CompressFormat.JPEG, 88, stream)
                }
                if (out.exists()) out.delete()
                tmp.renameTo(out)
              } finally {
                bitmap.recycle()
              }
            }
          }
        }
        promise.resolve(Uri.fromFile(out).toString())
      } catch (caught: Exception) {
        promise.reject("PDF_RENDER", caught.message ?: "تعذر عرض الصفحة", caught)
      }
    }
  }

  @ReactMethod
  fun saveToDownloads(uriOrPath: String, rawName: String, promise: Promise) {
    worker.execute {
      try {
        val source = resolvePdf(uriOrPath)
        val clean = rawName
          .trim()
          .replace(Regex("[/\\\\:*?\"<>|]+"), "_")
          .ifBlank { "document" }
        val fileName = if (clean.lowercase().endsWith(".pdf")) clean else "$clean.pdf"

        if (Build.VERSION.SDK_INT >= 29) {
          val resolver = reactApplicationContext.contentResolver
          val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, fileName)
            put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
            put(MediaStore.Downloads.IS_PENDING, 1)
          }
          val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            ?: throw IllegalStateException("تعذر إنشاء الملف في مجلد التنزيلات")
          try {
            resolver.openOutputStream(uri)?.use { output ->
              FileInputStream(source).use { input -> input.copyTo(output) }
            } ?: throw IllegalStateException("تعذر الكتابة في مجلد التنزيلات")
            val done = ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }
            resolver.update(uri, done, null, null)
          } catch (caught: Exception) {
            resolver.delete(uri, null, null)
            throw caught
          }
          promise.resolve(fileName)
        } else {
          @Suppress("DEPRECATION")
          val downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
          downloads.mkdirs()
          var dest = File(downloads, fileName)
          var counter = 1
          val base = fileName.removeSuffix(".pdf")
          while (dest.exists()) {
            dest = File(downloads, "${base}_$counter.pdf")
            counter++
          }
          FileInputStream(source).use { input ->
            FileOutputStream(dest).use { output -> input.copyTo(output) }
          }
          promise.resolve(dest.name)
        }
      } catch (caught: Exception) {
        promise.reject("PDF_SAVE", caught.message ?: "تعذر تنزيل الملف", caught)
      }
    }
  }

  private fun resolvePdf(uriOrPath: String): File {
    val path = if (uriOrPath.startsWith("file://")) {
      Uri.parse(uriOrPath).path ?: uriOrPath.removePrefix("file://")
    } else {
      uriOrPath
    }
    val file = File(path)
    if (!file.exists() || file.length() < 5) {
      throw IllegalStateException("ملف PDF غير متاح على الجهاز")
    }
    val header = ByteArray(5)
    FileInputStream(file).use { it.read(header) }
    val magic = String(header, Charsets.US_ASCII)
    if (!magic.startsWith("%PDF")) {
      throw IllegalStateException("الملف الذي تم تنزيله ليس PDF صالحاً")
    }
    return file
  }

  companion object {
    const val NAME = "PdfViewer"
  }
}

class PdfPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == PdfModule.NAME) PdfModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      PdfModule.NAME to ReactModuleInfo(
        PdfModule.NAME,
        PdfModule::class.java.name,
        false,
        false,
        false,
        false,
      ),
    )
  }
}
