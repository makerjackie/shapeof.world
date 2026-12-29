import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { knock } from './knock'
import { landings } from './model'

export class WoodSound {
	private ctx?: AudioContext
	private bank = new Map<number, AudioBuffer>()
	private muted = true
	private last = -1

	mute(off: boolean) {
		this.muted = off
		if (off) this.close()
	}
	wake() {
		if (this.muted || isWorldAudioMuted() || isWorldPaused() || !window.AudioContext) return
		// Reaching an audio-context limit must not stop the pointer gesture.
		try {
			this.ctx ??= new AudioContext({ latencyHint: 'interactive' })
		} catch {
			return
		}
		if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
	}
	seat(before: number, after: number) {
		const ctx = this.ctx
		if (!ctx || this.muted || ctx.state !== 'running' || isWorldAudioMuted() || isWorldPaused() || document.hidden)
			return
		const hits = landings(before, after)
		if (!hits.length || (ctx.currentTime - this.last < 0.023 && after > 0)) return
		this.last = ctx.currentTime
		const level = hits.at(-1)!
		if (!this.bank.has(level)) {
			const hit = knock(level, ctx.sampleRate)
			const sound = ctx.createBuffer(1, hit.length, ctx.sampleRate)
			sound.getChannelData(0).set(hit)
			this.bank.set(level, sound)
		}
		const src = ctx.createBufferSource()
		src.buffer = this.bank.get(level)!
		src.playbackRate.value = 0.974 + Math.random() * 0.052
		src.connect(ctx.destination)
		src.onended = () => src.disconnect()
		src.start()
	}
	close() {
		void this.ctx?.close().catch(() => {})
		this.ctx = undefined
		this.bank.clear()
		this.last = -1
	}
}
