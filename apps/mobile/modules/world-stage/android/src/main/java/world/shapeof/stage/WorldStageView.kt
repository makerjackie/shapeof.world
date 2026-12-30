package world.shapeof.stage

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.os.SystemClock
import android.util.Log
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import org.json.JSONException
import org.json.JSONObject

/** The one page every world is shown in. It is made once and kept; see docs/RUNTIME.md. */
@SuppressLint("ViewConstructor")
class WorldStageView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true

  private val onMessage by EventDispatcher()
  private val onGone by EventDispatcher()
  private val files = PageFiles(context.applicationContext.assets)
  private var page: WebView? = null

  /** When a finger last lifted off the page. A swipe the system took over for "back" does not count. */
  @Volatile var lastTouch = 0L
    private set

  init {
    setBackgroundColor(GROUND)
    build()
  }

  @SuppressLint("SetJavaScriptEnabled")
  private fun build() {
    // Readable from a computer only after `adb shell setprop log.tag.SowInspect DEBUG`; docs/RUNTIME.md.
    WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG || Log.isLoggable("SowInspect", Log.DEBUG))
    val web = WebView(context)
    web.setBackgroundColor(GROUND)
    web.overScrollMode = View.OVER_SCROLL_NEVER
    web.isVerticalScrollBarEnabled = false
    web.isHorizontalScrollBarEnabled = false
    web.isHapticFeedbackEnabled = false
    web.setOnLongClickListener { true }
    web.settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      mediaPlaybackRequiresUserGesture = false
      allowFileAccess = false
      allowContentAccess = false
      setGeolocationEnabled(false)
      setSupportZoom(false)
      textZoom = 100
    }
    web.webViewClient = object : WebViewClient() {
      override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = files.answer(request)

      override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) =
        request.url.toString() != PageFiles.ENTRY

      override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
        if (view === page) {
          discard()
          build()
          onGone(mapOf("crashed" to (android.os.Build.VERSION.SDK_INT >= 26 && detail.didCrash())))
        }
        return true
      }
    }
    web.webChromeClient = object : WebChromeClient() {
      override fun onConsoleMessage(message: ConsoleMessage): Boolean {
        if (message.messageLevel() == ConsoleMessage.MessageLevel.ERROR) Log.w("WorldStage", "${message.message()} (${message.sourceId()}:${message.lineNumber()})")
        return true
      }
    }
    web.addJavascriptInterface(Port(), "ShapeOfWorldApp")
    addView(web, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    page = web
    web.loadUrl(PageFiles.ENTRY)
  }

  private inner class Port {
    /** Arrives on WebView's own thread. */
    @JavascriptInterface
    fun postMessage(json: String) {
      if (json.length > MESSAGE_LIMIT) return
      val message = try { JSONObject(json) } catch (_: JSONException) { return }
      if (message.optString("type") == "haptic") {
        val touch = message.optJSONObject("payload") ?: return
        WorldStageModule.haptics?.play(touch.optString("kind"), touch.optDouble("strength", 1.0).toFloat())
      } else post { onMessage(mapOf("json" to json)) }
    }
  }

  fun send(json: String) {
    page?.evaluateJavascript("window.ShapeOfWorldRuntime && window.ShapeOfWorldRuntime.command($json)", null)
  }

  /** A fresh page for the next world: everything the last one held is given back at once. */
  fun reload() {
    page?.loadUrl(PageFiles.ENTRY)
  }

  fun setRunning(running: Boolean) {
    send("""{"version":3,"type":"${if (running) "resume" else "pause"}"}""")
    if (running) page?.onResume() else page?.onPause()
  }

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    if (event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_POINTER_UP) lastTouch = SystemClock.uptimeMillis()
    return super.dispatchTouchEvent(event)
  }

  fun discard() {
    val web = page ?: return
    page = null
    (web.parent as? ViewGroup)?.removeView(web)
    web.destroy()
  }

  private companion object {
    val GROUND = Color.rgb(7, 9, 11)
    const val MESSAGE_LIMIT = 16_384
  }
}
