/** The optional village score sits under the shared track. Stop quickly
 * enough to catch both dry notes and the reverb return on the master. */
export function setScoreGain(master: AudioParam, now: number, volume: number, ramp = 0.3) {
  master.cancelScheduledValues(now)
  master.setTargetAtTime(volume, now, volume > 0 ? ramp : 0.002)
}
