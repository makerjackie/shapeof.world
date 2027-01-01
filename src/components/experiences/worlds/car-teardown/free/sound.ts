import { SoundBank } from '~/lib/sound-bank'
import { haptic } from '~/lib/app-bridge'
import { recordings } from '../recordings'
import { taps } from './hardware'
import { heavy, kind, type Piece } from './layout'

// A short broadband strike excites several inharmonic modes. Rubber has
// almost no tail. A loose sheet has two contacts and rings considerably longer.
function impact(modes: number[], decay: number, noise: number) {
	return (ctx: AudioContext) => {
		const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * decay * 6), ctx.sampleRate)
		const samples = buf.getChannelData(0)
		let seed = 1625, air = 0
		for (let i = 0; i < samples.length; i++) {
			const t = i / ctx.sampleRate
			seed = (1664525 * seed + 1013904223) >>> 0
			air += (seed / 2147483648 - 1 - air) * noise
			let sum = air * Math.exp(-t * 160) * .8
			for (let j = 0; j < modes.length; j++) {
				const phase = modes[j] * t + .09 * (1 - Math.exp(-t * 150))
				sum += .36 * Math.sin(phase * Math.PI * 2) * Math.exp(-t * (1 + j * .65) / decay) / (j + 1)
			}
			samples[i] = sum * (1 - Math.exp(-t * 6900))
		}
		return buf
	}
}

export function workshopSounds() {
	const bank = new SoundBank({
		...recordings,
		nut: impact([2671, 4968, 6192, 8248], .066, .85),
		panel: impact([137, 205, 363, 587, 843, 1982], .109, .55),
		chink: impact([1485, 2781, 4412, 6965], .061, .17),
		soft: impact([72, 104, 205, 319], .053, .078),
	})
	return {
		listen: () => bank.listen(),
		pick(id: Piece) {
			if (kind(id) === 'nuts') {
				haptic('tick', .57)
				for (let j = 0; j < 5; j++) bank.play('clip', .52, 1.27 - .077 * j, j * .043)
			} else {
				haptic('tick', .34)
				bank.play('clip', .56, heavy(id) ? .59 : .88)
			}
		},
		hold() { haptic('tap', .26); bank.play('clip', .39, .64) },
		click(id: Piece) {
			if (kind(id) === 'door') {
				haptic('tap', .67)
				bank.play('latch', .81, .87)
				bank.play('soft', .64, .89)
			} else {
				haptic('tap', .39)
				bank.play(kind(id) === 'glass' ? 'pane' : 'gear', .6, .94)
			}
		},
		drop(id: Piece, k = 1) {
			const surface = kind(id)
			if (heavy(id)) {
				if (id === 'engine') haptic('thud', .89)
				else haptic('thud', .62)
				bank.play('mass', (id === 'engine' ? 1 : .76) * k, id === 'engine' ? .89 : id === 'gearbox' ? 1.09 : 1.22)
				return
			}
			if (surface === 'nuts') {
				for (const [i, delay] of taps.entries()) {
					bank.play('nut', k * (.54 - .66 * delay), .82 + i * .087, (delay - .02) * .82)
				}
			} else if (surface === 'glass') {
				bank.play('pane', .82 * k, 1.05)
				bank.play('chink', .35 * k, id.startsWith('quarter') ? 1.22 : .86)
			} else if (surface === 'loom') {
				bank.play('soft', .45 * k, 1.12)
				bank.play('soft', .29 * k, 1.44, .086)
			} else if (surface === 'hood' || surface === 'door') {
				bank.play('panel', .79 * k, surface === 'hood' ? 1.05 : .72)
				bank.play('soft', .75 * k, 1.09, .031)
			} else {
				bank.play('soft', .92 * k, surface === 'wheel' ? .88 : 1.3)
				if (surface !== 'wheel') bank.play('clip', k * .32, .68, .015)
			}
			haptic('tick', k * .27)
		},
	}
}
