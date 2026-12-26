import type { SuspensionState } from './suspension-model'
import { usePartText } from './localized-parts'

/** The first two seconds of physical motion stay on screen after the
 * suspension settles. Keep the scale fixed across all damping choices. */
export function SpringTrace({ state }: { state: SuspensionState }) {
	const txt = usePartText()
	const n = Math.min(state.history.length, 121)
	const path = (key: 'road' | 'wheel' | 'body') => {
		let d = ''
		for (let i = 0; i < n; i++) {
			const p = state.history[i]
			d += (i === 0 ? 'M' : 'L') + (p.time * 120 + 2).toFixed(1) + ' ' + (68 - p[key] * 340).toFixed(2)
		}
		return d
	}
	const time = Math.min(2, state.time)
	return (
		<svg
			className="ct-trace"
			viewBox="0 0 248 112"
			role="img"
			aria-label={txt({
				zh: '过坎前后两秒的位移。蓝线为车轮，橙线为车身，虚线为路面。',
				en: 'Two seconds of vertical travel. The wheel is blue, the body is amber and the road is dashed.',
			})}
		>
			<path d="M2 68H242M2 34H242M2 1V88M122 1V88M242 1V88" stroke="currentColor" strokeOpacity=".18" fill="none" />
			<path d={path('road')} stroke="#f4f5f8" strokeOpacity=".68" strokeWidth="1.3" fill="none" strokeDasharray="3 3" />
			<path d={path('wheel')} stroke="#89cff7" strokeWidth="1.95" fill="none" />
			<path d={path('body')} stroke="#ffb56b" strokeWidth="1.95" fill="none" />
			{time < 2 && <line x1={time * 120 + 2} y1="0" x2={time * 120 + 2} y2="88" stroke="#e8e8ee" strokeOpacity=".4" />}
			<g fill="currentColor" fontSize="11">
				<text x="2" y="105">
					0
				</text>
				<text x="122" y="105" textAnchor="middle">
					1
				</text>
				<text x="242" y="105" textAnchor="end">
					2 s
				</text>
				<text x="238" y="28" textAnchor="end">
					100 mm
				</text>
			</g>
		</svg>
	)
}
