import { freshTrial, scoreTrial, type Trial } from './model'

/** An early press invalidates that cue. Start the clock in the frame that
 * first paints the shadow. Neither random delay nor landing affects the score. */
export class Reaction {
	state = freshTrial()
	private timer = 0
	private pending = false
	private started = 0
	private paused = false
	constructor(
		private readonly publish: (trial: Trial) => void,
		private readonly draw: () => void,
		private readonly dodge: () => void,
	) {}
	private send(state: Trial) {
		this.state = state
		this.publish(state)
		this.draw()
	}
	private wait(early = false) {
		window.clearTimeout(this.timer)
		this.pending = false
		this.send({ phase: early ? 'early' : 'wait', scores: this.state.scores })
		this.timer = window.setTimeout(
			() => {
				this.pending = true
				this.draw()
			},
			1100 + Math.random() * 1450,
		)
	}
	nextFrame() {
		if (!this.pending || this.paused) return false
		this.pending = false
		this.started = performance.now()
		this.send({ phase: 'cue', scores: this.state.scores })
		return true
	}
	press(at: number) {
		if (this.paused || this.state.phase === 'hit') return
		if (this.state.phase === 'done' || this.state.phase === 'start') {
			this.state = freshTrial()
			this.wait()
			return
		}
		if (this.state.phase !== 'cue' || at <= this.started) {
			this.wait(true)
			return
		}
		const score = scoreTrial(this.state.scores, this.started, at)
		this.send(score)
		this.dodge()
		if (score.phase === 'hit') this.timer = window.setTimeout(() => this.wait(), 990)
	}
	pause() {
		this.paused = true
		window.clearTimeout(this.timer)
		this.pending = false
	}
	resume() {
		if (!this.paused) return
		this.paused = false
		if (!['start', 'done'].includes(this.state.phase)) this.wait()
	}
	reset() {
		this.pause()
		this.paused = false
		this.state = freshTrial()
	}
}
