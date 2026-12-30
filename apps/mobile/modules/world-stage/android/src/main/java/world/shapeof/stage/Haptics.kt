package world.shapeof.stage

import android.content.Context
import android.media.AudioAttributes
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

/** Turns the page's four kinds of touch into this phone's motor. Phones that only know "on" get a short buzz. */
internal class Haptics(context: Context) {
  @Volatile var enabled = true

  private val vibrator: Vibrator? = when {
    Build.VERSION.SDK_INT >= 31 -> context.getSystemService(VibratorManager::class.java)?.defaultVibrator
    else -> @Suppress("DEPRECATION") (context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator)
  }?.takeIf { it.hasVibrator() }

  fun play(kind: String, strength: Float) {
    val motor = vibrator ?: return
    if (!enabled || strength <= 0f) return
    val level = strength.coerceAtMost(1f)
    val (millis, force) = when (kind) {
      "tick" -> 9L to 0.35f
      "tap" -> 16L to 0.6f
      "thud" -> 34L to 1f
      "rumble" -> 100L to 0.5f
      else -> return
    }
    if (Build.VERSION.SDK_INT < 26) {
      @Suppress("DEPRECATION")
      motor.vibrate((millis * (0.5f + level / 2)).toLong())
      return
    }
    val effect = composed(motor, kind, level)
      ?: VibrationEffect.createOneShot(millis, (255 * force * (0.35f + 0.65f * level)).toInt().coerceIn(1, 255))
    // Marked as touch feedback, so a phone set to silent touch stays silent.
    if (Build.VERSION.SDK_INT >= 33) motor.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH))
    else @Suppress("DEPRECATION") motor.vibrate(effect, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).build())
  }

  private fun composed(motor: Vibrator, kind: String, level: Float): VibrationEffect? {
    if (Build.VERSION.SDK_INT < 31) return null
    val primitive = when (kind) {
      "tick" -> VibrationEffect.Composition.PRIMITIVE_TICK
      "tap" -> VibrationEffect.Composition.PRIMITIVE_CLICK
      "thud" -> VibrationEffect.Composition.PRIMITIVE_THUD
      else -> return null
    }
    if (!motor.areAllPrimitivesSupported(primitive)) return null
    return VibrationEffect.startComposition().addPrimitive(primitive, 0.3f + 0.7f * level).compose()
  }
}
