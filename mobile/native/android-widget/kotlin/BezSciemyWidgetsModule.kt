// Moduł React Native: zapis migawki do SharedPreferences i odświeżenie wszystkich widżetów Glance.
package app.bezsciemy.android.widget

import android.content.Context
import androidx.glance.appwidget.updateAll
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class BezSciemyWidgetsModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    override fun getName() = "BezSciemyWidgets"

    @ReactMethod
    fun setSnapshot(json: String, promise: Promise) {
        ctx.getSharedPreferences(WidgetData.PREFS, Context.MODE_PRIVATE).edit().putString(WidgetData.KEY, json).apply()
        promise.resolve(null)
    }

    @ReactMethod
    fun setImage(name: String, base64: String, promise: Promise) {
        // tylko znane nazwy obrazów zwierzaka — bez ścieżek z zewnątrz
        if (name !in WidgetImages.NAMES) { promise.reject("bad_image", "unknown image"); return }
        runCatching { WidgetImages.file(ctx, name).writeBytes(android.util.Base64.decode(base64, android.util.Base64.DEFAULT)) }
            .onSuccess { promise.resolve(null) }.onFailure { promise.reject("write", it) }
    }

    @ReactMethod
    fun reload(promise: Promise) {
        CoroutineScope(Dispatchers.Default).launch {
            Kind.values().forEach { k -> runCatching { BzWidget(k).updateAll(ctx) } }
            promise.resolve(null)
        }
    }
}

class BezSciemyWidgetsPackage : ReactPackage {
    override fun createNativeModules(ctx: ReactApplicationContext): List<NativeModule> = listOf(BezSciemyWidgetsModule(ctx))
    override fun createViewManagers(ctx: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
