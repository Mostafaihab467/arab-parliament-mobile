package com.mostafaihab20199.arabparliament

import android.app.Application
import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.FileObserver
import java.io.File

import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.ReactPackage
import com.facebook.react.ReactHost
import com.facebook.react.common.ReleaseLevel
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint

import com.mostafaihab20199.arabparliament.alerts.AlertPackage
import com.mostafaihab20199.arabparliament.alerts.AlertService
import com.mostafaihab20199.arabparliament.audio.SpeechAudioPackage
import com.mostafaihab20199.arabparliament.pdf.PdfPackage
import expo.modules.ApplicationLifecycleDispatcher
import expo.modules.ExpoReactHostFactory

class MainApplication : Application(), ReactApplication {
  private var alertWatch: FileObserver? = null

  override val reactHost: ReactHost by lazy {
    ExpoReactHostFactory.getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          add(AlertPackage())
          add(PdfPackage())
          add(SpeechAudioPackage())
        }
    )
  }

  override fun onCreate() {
    super.onCreate()
    if (processName().endsWith(":alerts")) return
    DefaultNewArchitectureEntryPoint.releaseLevel = try {
      ReleaseLevel.valueOf(BuildConfig.REACT_NATIVE_RELEASE_LEVEL.uppercase())
    } catch (e: IllegalArgumentException) {
      ReleaseLevel.STABLE
    }
    loadReactNative(this)
    ApplicationLifecycleDispatcher.onApplicationCreate(this)
    watchAlerts()
    AlertService.ensure(this)
  }

  private fun watchAlerts() {
    alertWatch = object : FileObserver(filesDir.absolutePath) {
      override fun onEvent(event: Int, path: String?) {
        if (path != "session-alerts.json") return
        if (event and (DELETE or DELETE_SELF or MOVED_FROM) != 0) {
          stopService(Intent(this@MainApplication, AlertService::class.java))
        } else {
          AlertService.ensure(this@MainApplication)
        }
      }
    }.also { it.startWatching() }
  }

  private fun processName(): String {
    if (Build.VERSION.SDK_INT >= 28) return Application.getProcessName()
    return try {
      File("/proc/self/cmdline").readBytes().toString(Charsets.UTF_8).trim { it <= ' ' }
    } catch (_: Exception) {
      ""
    }
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    if (processName().endsWith(":alerts")) return
    ApplicationLifecycleDispatcher.onConfigurationChanged(this, newConfig)
  }
}
