import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { haptic } from '~/lib/app-bridge'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { landings } from './model'
import type { Chapter } from './story'

type Impact = number | 'clapper' | 'last'
export class WoodSound {
	private room = new SoundBank(recordings)
	private ctx?: AudioContext
	private rang = -1
	private muted = true
	private initialized = false
	private paused = false
	private enabled = false
	private last = -1
	private lastHit = -1
	private chapter: Chapter = 'turn'

	mute(off: boolean) {
		this.muted = off
		if (off) this.close()
		else if (this.enabled || (this.initialized && navigator.userActivation?.isActive)) this.wake()
		this.initialized = true
	}
	pause(on: boolean) {
		this.paused = on
		if (on) {
			this.room.stop()
			void this.ctx?.suspend().catch(() => {})
		}
		else if (this.enabled) this.wake()
	}
	enter(chapter: Chapter) {
		this.chapter = chapter
		this.room.bed('room', chapter === 'reach' ? .81 : 1)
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
			this.room.open(this.ctx)
			this.enter(this.chapter)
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
		else haptic('tick', .5)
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
		if (level !== 'clapper') {
			// Several layers can settle in a single fast drag.
			const near = ctx.currentTime - this.lastHit < .085
			this.lastHit = ctx.currentTime
			this.room.play('seat', volume * (near ? .57 : .95), level === 'last' ? .86 : 1, 0, level === 'last' ? 'event' : 'action')
			return
		}
		if (ctx.currentTime - this.rang < .6) return
		this.rang = ctx.currentTime
		this.room.play('bell', volume * .91)
	}
	close() {
		void this.ctx?.close().catch(() => {})
		this.room.close()
		this.ctx = undefined
		this.last = this.rang = this.lastHit = -1
	}
}
