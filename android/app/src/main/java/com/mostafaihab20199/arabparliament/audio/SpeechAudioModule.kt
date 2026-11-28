package com.mostafaihab20199.arabparliament.audio

import android.media.AudioAttributes
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.media.MediaPlayer
import android.net.Uri
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.MessageDigest
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

class SpeechAudioModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  private val worker = Executors.newSingleThreadExecutor()
  private val lock = Any()
  private var player: MediaPlayer? = null
  private var currentKey: String? = null
  private var durationMs: Int = 0

  override fun getName() = NAME

  override fun invalidate() {
    synchronized(lock) {
      releasePlayerLocked()
    }
    super.invalidate()
  }

  private fun releasePlayerLocked() {
    try {
      player?.stop()
    } catch (_: Exception) {
    }
    try {
      player?.release()
    } catch (_: Exception) {
    }
    player = null
    currentKey = null
    durationMs = 0
  }

  private fun resolveLocalFile(uriOrPath: String): File? {
    val clean = if (uriOrPath.startsWith("file://")) Uri.parse(uriOrPath).path ?: uriOrPath.removePrefix("file://") else uriOrPath
    val file = File(clean)
    return if (file.exists() && file.length() > 0) file else null
  }

  private data class WavSpec(val sampleRate: Int, val channels: Int, val pcm: ByteArray)

  private fun readWavPcm(file: File): WavSpec? {
    val bytes = file.readBytes()
    if (bytes.size < 44) return null
    val isRiff = bytes[0] == 'R'.code.toByte() && bytes[1] == 'I'.code.toByte() &&
      bytes[2] == 'F'.code.toByte() && bytes[3] == 'F'.code.toByte()
    if (!isRiff) {
      return WavSpec(16000, 1, bytes)
    }
    val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
    var sampleRate = 16000
    var channels = 1
    var offset = 12
    var dataOffset = 44
    var dataSize = bytes.size - 44
    while (offset + 8 <= bytes.size) {
      val id = String(bytes, offset, 4, Charsets.US_ASCII)
      val size = buf.getInt(offset + 4)
      val chunkStart = offset + 8
      if (id == "fmt " && chunkStart + 16 <= bytes.size) {
        channels = max(1, buf.getShort(chunkStart + 2).toInt() and 0xFFFF)
        sampleRate = max(8000, buf.getInt(chunkStart + 4))
      } else if (id == "data") {
        dataOffset = chunkStart
        dataSize = if (size > 0 && chunkStart + size <= bytes.size) size else bytes.size - chunkStart
        break
      }
      val step = if (size < 0) bytes.size else size + (size and 1)
      offset = chunkStart + step
    }
    if (dataSize <= 0 || dataOffset >= bytes.size) return null
    val end = min(bytes.size, dataOffset + dataSize)
    return WavSpec(sampleRate, channels, bytes.copyOfRange(dataOffset, end))
  }

  @ReactMethod
  fun compressToM4a(uris: ReadableArray, outName: String, promise: Promise) {
    val list = mutableListOf<String>()
    for (i in 0 until uris.size()) {
      uris.getString(i)?.takeIf { it.isNotBlank() }?.let { list.add(it) }
    }
    worker.execute {
      try {
        if (list.isEmpty()) {
          promise.reject("AUDIO_EMPTY", "لا يوجد تسجيل صوتي")
          return@execute
        }
        val outDir = File(ctx.cacheDir, "speech-audio").apply { mkdirs() }
        val safeName = outName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "speech" }
        val outFile = File(outDir, if (safeName.endsWith(".m4a")) safeName else "$safeName.m4a")
        if (outFile.exists()) outFile.delete()

        val pcmOut = ByteArrayOutputStream()
        var sampleRate = 16000
        var channels = 1
        var first = true

        for (uri in list) {
          val f = resolveLocalFile(uri) ?: continue
          if (f.name.endsWith(".m4a", ignoreCase = true) && list.size == 1) {
            f.copyTo(outFile, overwrite = true)
            val map = Arguments.createMap()
            map.putString("uri", Uri.fromFile(outFile).toString())
            map.putInt("bytes", outFile.length().toInt())
            map.putInt("durationSeconds", 0)
            map.putString("mime", "audio/mp4")
            promise.resolve(map)
            return@execute
          }
          val spec = readWavPcm(f) ?: continue
          if (first) {
            sampleRate = spec.sampleRate
            channels = spec.channels
            first = false
          }
          pcmOut.write(spec.pcm)
        }

        val pcm = pcmOut.toByteArray()
        if (pcm.size < 320) {
          promise.reject("AUDIO_SHORT", "التسجيل الصوتي قصير جداً")
          return@execute
        }

        val bytesPerSec = max(1, sampleRate * channels * 2)
        val durationSec = max(1, (pcm.size.toDouble() / bytesPerSec).roundToInt())

        encodePcmToM4a(pcm, sampleRate, channels, outFile)

        val result = Arguments.createMap()
        result.putString("uri", Uri.fromFile(outFile).toString())
        result.putInt("bytes", outFile.length().toInt())
        result.putInt("durationSeconds", durationSec)
        result.putString("mime", "audio/mp4")
        promise.resolve(result)
      } catch (caught: Exception) {
        promise.reject("AUDIO_ENCODE", caught.message ?: "تعذر ضغط التسجيل الصوتي", caught)
      }
    }
  }

  private fun encodePcmToM4a(pcm: ByteArray, sampleRate: Int, channels: Int, outFile: File) {
    val bitRate = 24_000 // 24 kbps AAC-LC mono: ~3 KB/sec, crisp speech & minimal bandwidth
    val format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, sampleRate, channels).apply {
      setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
      setInteger(MediaFormat.KEY_BIT_RATE, bitRate)
      setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384)
    }

    val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
    val muxer = MediaMuxer(outFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
    var muxerStarted = false
    var trackIndex = -1

    try {
      codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
      codec.start()

      val bufferInfo = MediaCodec.BufferInfo()
      var inputOffset = 0
      var totalSamplesRead = 0L
      var inputDone = false
      var outputDone = false
      val bytesPerFrame = max(2, channels * 2)

      while (!outputDone) {
        if (!inputDone) {
          val inIndex = codec.dequeueInputBuffer(10_000)
          if (inIndex >= 0) {
            val inBuf = codec.getInputBuffer(inIndex)!!
            inBuf.clear()
            if (inputOffset >= pcm.size) {
              val ptsUs = (totalSamplesRead * 1_000_000L) / sampleRate
              codec.queueInputBuffer(inIndex, 0, 0, ptsUs, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              val chunk = min(inBuf.remaining(), pcm.size - inputOffset)
              val aligned = (chunk / bytesPerFrame) * bytesPerFrame
              val toWrite = if (aligned > 0) aligned else chunk
              inBuf.put(pcm, inputOffset, toWrite)
              val ptsUs = (totalSamplesRead * 1_000_000L) / sampleRate
              codec.queueInputBuffer(inIndex, 0, toWrite, ptsUs, 0)
              inputOffset += toWrite
              totalSamplesRead += (toWrite / bytesPerFrame)
            }
          }
        }

        val outIndex = codec.dequeueOutputBuffer(bufferInfo, 10_000)
        when {
          outIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
            if (!muxerStarted) {
              trackIndex = muxer.addTrack(codec.outputFormat)
              muxer.start()
              muxerStarted = true
            }
          }
          outIndex >= 0 -> {
            val outBuf = codec.getOutputBuffer(outIndex)!!
            if ((bufferInfo.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) {
              bufferInfo.size = 0
            }
            if (bufferInfo.size > 0 && muxerStarted) {
              outBuf.position(bufferInfo.offset)
              outBuf.limit(bufferInfo.offset + bufferInfo.size)
              muxer.writeSampleData(trackIndex, outBuf, bufferInfo)
            }
            codec.releaseOutputBuffer(outIndex, false)
            if ((bufferInfo.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
              outputDone = true
            }
          }
        }
      }
    } finally {
      try {
        codec.stop()
      } catch (_: Exception) {
      }
      try {
        codec.release()
      } catch (_: Exception) {
      }
      try {
        if (muxerStarted) muxer.stop()
      } catch (_: Exception) {
      }
      try {
        muxer.release()
      } catch (_: Exception) {
      }
    }
  }

  private fun cacheRemote(urlStr: String, token: String?): File {
    val dir = File(ctx.cacheDir, "speech-audio").apply { mkdirs() }
    val digest = MessageDigest.getInstance("SHA-256").digest(urlStr.toByteArray())
      .joinToString("") { "%02x".format(it) }.take(24)
    val cached = File(dir, "play-$digest.m4a")
    if (cached.exists() && cached.length() > 128) return cached

    val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
      connectTimeout = 10_000
      readTimeout = 20_000
      requestMethod = "GET"
      if (!token.isNullOrBlank()) setRequestProperty("Authorization", "Bearer $token")
    }
    try {
      val code = conn.responseCode
      if (code !in 200..299) throw IllegalStateException("HTTP $code")
      val tmp = File(dir, "play-$digest.tmp")
      conn.inputStream.use { input ->
        FileOutputStream(tmp).use { output ->
          input.copyTo(output)
        }
      }
      if (cached.exists()) cached.delete()
      tmp.renameTo(cached)
      return cached
    } finally {
      conn.disconnect()
    }
  }

  @ReactMethod
  fun play(uriOrUrl: String, token: String?, promise: Promise) {
    worker.execute {
      try {
        val local = if (uriOrUrl.startsWith("http://") || uriOrUrl.startsWith("https://")) {
          cacheRemote(uriOrUrl, token)
        } else {
          resolveLocalFile(uriOrUrl) ?: throw IllegalStateException("الملف الصوتي غير موجود")
        }
        synchronized(lock) {
          releasePlayerLocked()
          val mp = MediaPlayer().apply {
            setAudioAttributes(
              AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build()
            )
            FileInputStream(local).use { fis ->
              setDataSource(fis.fd)
            }
            prepare()
            setOnCompletionListener {
              synchronized(lock) {
                try {
                  it.seekTo(0)
                } catch (_: Exception) {
                }
              }
            }
            start()
          }
          player = mp
          currentKey = uriOrUrl
          durationMs = max(0, mp.duration)
        }
        val map = Arguments.createMap()
        map.putInt("durationMs", durationMs)
        promise.resolve(map)
      } catch (caught: Exception) {
        promise.reject("AUDIO_PLAY", caught.message ?: "تعذر تشغيل التسجيل الصوتي", caught)
      }
    }
  }

  @ReactMethod
  fun pause(promise: Promise) {
    synchronized(lock) {
      try {
        player?.takeIf { it.isPlaying }?.pause()
      } catch (_: Exception) {
      }
    }
    promise.resolve(true)
  }

  @ReactMethod
  fun resume(promise: Promise) {
    synchronized(lock) {
      try {
        player?.takeIf { !it.isPlaying }?.start()
      } catch (_: Exception) {
      }
    }
    promise.resolve(true)
  }

  @ReactMethod
  fun stop(promise: Promise) {
    synchronized(lock) {
      releasePlayerLocked()
    }
    promise.resolve(true)
  }

  @ReactMethod
  fun seekTo(positionMs: Int, promise: Promise) {
    synchronized(lock) {
      try {
        player?.seekTo(max(0, positionMs))
      } catch (_: Exception) {
      }
    }
    promise.resolve(true)
  }

  @ReactMethod
  fun status(promise: Promise) {
    synchronized(lock) {
      val mp = player
      val map = Arguments.createMap()
      map.putBoolean("playing", try { mp?.isPlaying == true } catch (_: Exception) { false })
      map.putInt("positionMs", try { mp?.currentPosition ?: 0 } catch (_: Exception) { 0 })
      map.putInt("durationMs", durationMs)
      map.putString("uri", currentKey)
      promise.resolve(map)
    }
  }

  companion object {
    const val NAME = "SpeechAudio"
  }
}

class SpeechAudioPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? {
    return if (name == SpeechAudioModule.NAME) SpeechAudioModule(reactContext) else null
  }

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    mapOf(
      SpeechAudioModule.NAME to ReactModuleInfo(
        SpeechAudioModule.NAME,
        SpeechAudioModule::class.java.name,
        false,
        false,
        false,
        false,
      )
    )
  }
}
