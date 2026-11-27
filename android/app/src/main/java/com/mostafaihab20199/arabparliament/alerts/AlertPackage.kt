package com.mostafaihab20199.arabparliament.alerts

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class AlertModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  override fun getName() = NAME

  @ReactMethod
  fun start() {
    AlertService.ensure(reactApplicationContext)
  }

  @ReactMethod
  fun stop() {
    reactApplicationContext.stopService(android.content.Intent(reactApplicationContext, AlertService::class.java))
  }

  @ReactMethod
  fun running(promise: com.facebook.react.bridge.Promise) {
    promise.resolve(true)
  }

  companion object {
    const val NAME = "SessionAlerts"
  }
}

class AlertPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == AlertModule.NAME) AlertModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      AlertModule.NAME to ReactModuleInfo(
        AlertModule.NAME,
        AlertModule::class.java.name,
        false,
        false,
        false,
        false,
      ),
    )
  }
}
