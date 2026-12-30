package world.shapeof.stage

import android.content.res.AssetManager
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.FileNotFoundException
import java.io.InputStream

/**
 * The page's whole internet: files from this app's own package, read-only. Every other address gets a refusal,
 * so a world can neither load nor report anything outside the phone.
 *
 * The host is the one Android sets aside for this (WebViewAssetLoader uses it too). It never resolves on a real
 * network, and being https it gives the page modules, wasm and storage.
 */
internal class PageFiles(private val assets: AssetManager) {
  fun answer(request: WebResourceRequest): WebResourceResponse {
    val path = pathOf(request.url)
    if (path == null || request.method != "GET") return refuse(403, "Forbidden")
    val stream = try {
      // See packPage in build.gradle.
      assets.open("$FOLDER/$path" + if (path.endsWith(".gz")) ".bin" else "", AssetManager.ACCESS_RANDOM)
    } catch (_: FileNotFoundException) {
      return refuse(404, "Not Found")
    }
    val type = TYPES[path.substringAfterLast('.', "")] ?: "application/octet-stream"
    val headers = mutableMapOf(
      "Cache-Control" to "no-cache",
      "Accept-Ranges" to "bytes",
      "X-Content-Type-Options" to "nosniff",
    )
    val range = request.requestHeaders.entries.firstOrNull { it.key.equals("Range", true) }?.value
    val size = stream.available()
    val part = range?.let { partOf(it, size) }
    if (part != null) {
      headers["Content-Range"] = "bytes ${part.first}-${part.last}/$size"
      // WebView itself skips to the first byte asked for and stops after the last, so it is given the whole file.
      return WebResourceResponse(type, null, 206, "Partial Content", headers, stream)
    }
    return WebResourceResponse(type, charsetOf(type), 200, "OK", headers, stream)
  }

  private fun refuse(status: Int, reason: String) =
    WebResourceResponse("text/plain", "utf-8", status, reason, emptyMap(), ByteArrayInputStream(ByteArray(0)) as InputStream)

  companion object {
    const val HOST = "appassets.androidplatform.net"
    const val ENTRY = "https://$HOST/index.html"
    const val FOLDER = "www"

    /** The file an address stands for, or null when it is not one of ours. */
    fun pathOf(url: Uri): String? {
      if (url.scheme != "https" || url.host != HOST || url.port != -1) return null
      val path = url.path.orEmpty().trimStart('/').ifEmpty { "index.html" }
      return path.takeUnless { it.contains('\\') || it.split('/').any { step -> step.isEmpty() || step == "." || step == ".." } }
    }

    /** "bytes=0-99", "bytes=100-" and "bytes=-100"; anything else is answered with the whole file. */
    fun partOf(range: String, size: Int): IntRange? {
      val (from, to) = Regex("bytes=(\\d*)-(\\d*)").matchEntire(range.trim())?.destructured ?: return null
      val first = if (from.isEmpty()) (size - (to.toIntOrNull() ?: return null)).coerceAtLeast(0) else from.toIntOrNull() ?: return null
      val last = if (from.isEmpty() || to.isEmpty()) size - 1 else (to.toIntOrNull() ?: return null).coerceAtMost(size - 1)
      return if (first <= last) first..last else null
    }

    private fun charsetOf(type: String) = if (type.startsWith("text/") || type.endsWith("json")) "utf-8" else null

    private val TYPES = mapOf(
      "html" to "text/html", "js" to "text/javascript", "mjs" to "text/javascript", "css" to "text/css",
      "json" to "application/json", "wasm" to "application/wasm", "txt" to "text/plain",
      "webp" to "image/webp", "png" to "image/png", "jpg" to "image/jpeg", "jpeg" to "image/jpeg", "avif" to "image/avif", "svg" to "image/svg+xml",
      "woff2" to "font/woff2", "glb" to "model/gltf-binary",
      "mp3" to "audio/mpeg", "m4a" to "audio/mp4", "ogg" to "audio/ogg", "wav" to "audio/wav", "mp4" to "video/mp4", "webm" to "video/webm",
    )
  }
}
