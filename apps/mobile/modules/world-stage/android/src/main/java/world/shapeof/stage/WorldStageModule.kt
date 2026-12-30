package world.shapeof.stage

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.SystemClock
import android.util.Log
import android.view.WindowManager
import android.webkit.WebSettings
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

class WorldStageModule : Module() {
  private val context: Context get() = requireNotNull(appContext.reactContext)
  private val store by lazy { context.getSharedPreferences("shape_of_the_world", Context.MODE_PRIVATE) }
  private var stage: WeakReference<WorldStageView>? = null

  override fun definition() = ModuleDefinition {
    Name("WorldStage")

    OnCreate { haptics = Haptics(context) }
    OnActivityEntersBackground { stage?.get()?.setRunning(false) }
    OnActivityEntersForeground { stage?.get()?.setRunning(true) }

    Constants(
      // Where React Native's own pictures find the same files the page uses.
      "files" to "asset:///${PageFiles.FOLDER}",
    )

    Function("device") { mapOf("tier" to tier(), "engine" to engine()) }

    Function("read") { key: String -> store.getString(key, null) }
    Function("write") { key: String, value: String -> store.edit().putString(key, value).apply() }
    Function("previousApp") { previousApp() }

    Function("note") { text: String -> if (Log.isLoggable("SowInspect", Log.DEBUG)) Log.d("SowInspect", text) }

    AsyncFunction("setHaptics") { enabled: Boolean -> haptics?.enabled = enabled }
    AsyncFunction("haptic") { kind: String, strength: Double -> haptics?.play(kind, strength.toFloat()) }

    Function("sinceTouch") {
      val last = stage?.get()?.lastTouch ?: 0L
      if (last == 0L) -1.0 else (SystemClock.uptimeMillis() - last).toDouble()
    }

    /**
     * Full screen while a world is open. In this mode Android hands every edge to the page: a swipe from the side
     * first only shows the system bars, so a finger turning a model never leaves the world.
     */
    AsyncFunction("setImmersive") { on: Boolean ->
      val window = appContext.currentActivity?.window ?: return@AsyncFunction
      val bars = WindowCompat.getInsetsController(window, window.decorView)
      if (on) {
        if (Build.VERSION.SDK_INT >= 28) window.attributes = window.attributes.apply {
          layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
        bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        bars.hide(WindowInsetsCompat.Type.systemBars())
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      } else {
        bars.show(WindowInsetsCompat.Type.systemBars())
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      }
    }.runOnQueue(Queues.MAIN)

    View(WorldStageView::class) {
      Events("onMessage", "onGone")
      OnViewDidUpdateProps { view: WorldStageView -> stage = WeakReference(view) }
      OnViewDestroys { view: WorldStageView -> view.discard() }
      AsyncFunction("send") { view: WorldStageView, json: String -> view.send(json) }.runOnQueue(Queues.MAIN)
      AsyncFunction("reload") { view: WorldStageView -> view.reload() }.runOnQueue(Queues.MAIN)
    }
  }

  private fun tier(): String {
    val manager = context.getSystemService(ActivityManager::class.java)
    val memory = ActivityManager.MemoryInfo().also(manager::getMemoryInfo).totalMem / 1_073_741_824.0
    return when {
      manager.isLowRamDevice || memory < 3.3 -> "low"
      memory < 6.6 -> "mid"
      else -> "high"
    }
  }

  /** The Chromium version behind WebView, or 0 when the phone has none. */
  private fun engine(): Int = try {
    Regex("Chrome/(\\d+)").find(WebSettings.getDefaultUserAgent(context))?.groupValues?.get(1)?.toInt() ?: 0
  } catch (_: Exception) {
    0
  }

  /** What someone had set in the Flutter app this one replaces. Its own file is left as it was. */
  private fun previousApp(): Map<String, Any?> {
    val old = context.getSharedPreferences("FlutterSharedPreferences", Context.MODE_PRIVATE).all
    return mapOf("locale" to old["flutter.locale"] as? String, "muted" to old["flutter.muted"] as? Boolean, "haptics" to old["flutter.haptics"] as? Boolean)
  }

  companion object {
    @Volatile internal var haptics: Haptics? = null
  }
}
