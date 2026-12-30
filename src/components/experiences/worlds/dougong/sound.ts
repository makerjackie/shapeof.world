import { haptic } from '~/lib/app-bridge'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { knock, lastJoint } from './knock'
import { landings } from './model'
import { background, bell, sampleRate, spaceFor, type Space } from './atmosphere'
import type { Chapter } from './story'

type Impact = number | 'clapper' | 'last'
export class WoodSound {
	private ctx?: AudioContext
	private bank = new Map<Impact, AudioBuffer>()
	private rang = -1
	private loops = new Map<Space, AudioBuffer>()
	private rendering?: Worker
	private building?: Space
	private local = false
	private bed?: { source: AudioBufferSourceNode; gain: GainNode; id: string }
	private muted = true
	private initialized = false
	private paused = false
	private enabled = false
	private last = -1
	private chapter: Chapter = 'turn'

	mute(off: boolean) {
		this.muted = off
		if (off) this.close()
		else if (this.enabled || (this.initialized && navigator.userActivation?.isActive)) this.wake()
		this.initialized = true
	}
	pause(on: boolean) {
		this.paused = on
		if (on) void this.ctx?.suspend().catch(() => {})
		else if (this.enabled) this.wake()
	}
	enter(chapter: Chapter) {
		this.chapter = chapter
		if (this.ctx) this.ambience(this.ctx)
	}
	private prepare(ctx: AudioContext, id: Space) {
		if (this.building === id) return
		// Ignore a late reply if a new chapter or the mute switch won.
		this.building = id
		const ready = (samples: Float32Array) => {
			if (this.ctx !== ctx || this.building !== id) return
			this.building = undefined
			const buffer = ctx.createBuffer(1, samples.length, sampleRate)
			buffer.getChannelData(0).set(samples)
			this.loops.set(id, buffer)
			if (this.loops.size === 3) {
				this.rendering?.terminate()
				this.rendering = undefined
			}
			if (!this.paused && id === spaceFor(this.chapter)) this.ambience(ctx)
		}
		const fallback = () => {
			this.local = true
			this.rendering?.terminate()
			this.rendering = undefined
			if (this.ctx === ctx && this.building === id) ready(background(id))
		}
		if (!this.local) {
			try {
				const worker = (this.rendering ??= new Worker(new URL('./atmosphere.worker.ts', import.meta.url), {
					type: 'module',
				}))
				worker.onmessage = ({ data }: MessageEvent<{ space: Space; samples: Float32Array }>) => {
					if (data.space === id) ready(data.samples)
				}
				worker.onerror = (e) => {
					e.preventDefault()
					fallback()
				}
				worker.postMessage(id)
				return
			} catch {
				// Embedded browsers may disallow creating workers.
			}
		}
		fallback()
	}
	private ambience(ctx: AudioContext) {
		const id = spaceFor(this.chapter)
		if (this.bed?.id === id) return
		if (!this.loops.has(id)) {
			this.prepare(ctx, id)
			return
		}
		if (this.bed) {
			const { source, gain } = this.bed
			gain.gain.cancelScheduledValues(ctx.currentTime)
			gain.gain.setTargetAtTime(0, ctx.currentTime, 0.119)
			source.stop(ctx.currentTime + 0.78)
			source.onended = () => {
				source.disconnect()
				gain.disconnect()
			}
		}
		const source = ctx.createBufferSource(),
			gain = ctx.createGain()
		source.buffer = this.loops.get(id)!
		source.loop = true
		gain.gain.value = 0
		gain.gain.setTargetAtTime(0.9, ctx.currentTime, 0.24)
		source.connect(gain).connect(ctx.destination)
		source.start()
		this.bed = { source, gain, id }
	}
	wake() {
		this.enabled = true
		if (
			this.muted ||
			this.paused ||
			document.hidden ||
			isWorldAudioMuted() ||
			isWorldPaused() ||
			!window.AudioContext
		)
			return
		try {
			this.ctx ??= new AudioContext({ latencyHint: 'interactive' })
			if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
			this.ambience(this.ctx)
		} catch {
			// Audio limits on a device must not block the joinery.
		}
	}
	seat(before: number, after: number) {
		const hits = landings(before, after)
		if (!hits.length) return
		const now = this.ctx?.currentTime ?? Infinity
		if (now - this.last < 0.023 && after > 0) return
		if (this.ctx) this.last = now
		this.hit(hits.at(-1)!)
	}
	hit(level: Impact, volume = 1) {
		if (level !== 'clapper') haptic(level === 'last' ? 'thud' : 'tap', volume)
		const ctx = this.ctx
		if (
			!ctx ||
			this.muted ||
			this.paused ||
			ctx.state !== 'running' ||
			isWorldAudioMuted() ||
			isWorldPaused() ||
			document.hidden
		)
			return
		if (level === 'clapper') {
			if (ctx.currentTime - this.rang < 0.6) return
			this.rang = ctx.currentTime
		}
		if (!this.bank.has(level)) {
			const hit =
				level === 'last'
					? lastJoint(ctx.sampleRate)
					: level === 'clapper'
						? bell(ctx.sampleRate)
						: knock(level, ctx.sampleRate)
			const sound = ctx.createBuffer(1, hit.length, ctx.sampleRate)
			sound.getChannelData(0).set(hit)
			this.bank.set(level, sound)
		}
		const src = ctx.createBufferSource()
		src.buffer = this.bank.get(level)!
		src.playbackRate.value = 0.974 + Math.random() * 0.052
		const gain = ctx.createGain()
		gain.gain.value = volume
		src.connect(gain).connect(ctx.destination)
		src.onended = () => {
			src.disconnect()
			gain.disconnect()
		}
		src.start()
	}
	close() {
		void this.ctx?.close().catch(() => {})
		this.rendering?.terminate()
		this.rendering = undefined
		this.building = undefined
		this.ctx = undefined
		this.bed = undefined
		this.loops.clear()
		this.bank.clear()
		this.last = this.rang = -1
	}
}
