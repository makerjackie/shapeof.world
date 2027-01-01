import { SoundBank } from '~/lib/sound-bank'
import { haptic } from '~/lib/app-bridge'
import { recordings } from '../recordings'
import { kind, type Piece } from './layout'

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
		soft: impact([72, 104, 205, 319], .053, .078),
	})
	return {
		listen: () => bank.listen(),
		pick(id: Piece) {
			haptic('tick', .34)
			if (kind(id) === 'nuts') {
				for (let j = 0; j < 5; j++) bank.play('clip', .52, 1.27 - .077 * j, j * .043)
			} else bank.play('clip', .65, .88)
		},
		hold() { haptic('tap', .26); bank.play('clip', .39, .64) },
		click(id: Piece) {
			haptic('tap', .39)
			bank.play(kind(id) === 'door' ? 'latch' : 'gear', .73, .94)
		},
		drop(id: Piece, k = 1) {
			const surface = kind(id)
			if (surface === 'nuts') {
				for (let i = 0; i < 5; i++) bank.play('nut', k * .52 / (1 + i * .32), .84 + i * .081, .033 * i)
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
