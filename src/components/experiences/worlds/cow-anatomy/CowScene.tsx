import { useEffect, useMemo, useRef } from 'react';
import { useI18n } from '~/i18n/index';
import { useExperienceI18n } from '~/i18n/experience';
import { CELL_SIZE, GROUND, PHOTO, cowCells } from './cow-cells';
import { copy } from './copy';
import { assignFates, type Fate } from './yield-model';

type Pile = Exclude<Fate, 'meat'>;
/** On a wide stage the two piles stand either side of the animal; on an upright one, underneath. */
const WIDE = { x: -345, y: -18, w: 1590, h: 588, bins: { offal: -330, trim: 905 }, floor: 505, cols: 20 };
const TALL = { x: 36, y: -18, w: 828, h: 895, bins: { offal: 78, trim: 462 }, floor: 770, cols: 21 };
const KNIFE_START = 62;
const KNIFE_END = 760;
const FATE_STAGE: Record<Fate, number> = { offal: 1, trim: 2, meat: 3 };
const FLY_MS = 700;
const SWEEP_MS = 450;
const COLORS = { offal: '#7d5140', trim: '#efdfc0', meat: '#cf4b40', ink: '#f4eadb', muted: '#b9a895' };
/** The offscreen copies of the animal are painted at this many pixels per scene unit. */
const DENSITY = 2;

type Props = {
	stage: number;
	knifeActive: boolean;
	showMeat: boolean;
	onCut: () => void;
	onInteract: () => void;
};

/** Every grid square touching the photo belongs to its nearest block, so hooves and hair leave with it. */
function ownedSquares() {
	const squares: Array<Array<{ x: number; y: number }>> = cowCells.map(() => []);
	const first = cowCells[0];
	const left = first.x - Math.ceil((first.x - PHOTO.x) / CELL_SIZE) * CELL_SIZE;
	const top = first.y - Math.ceil((first.y - PHOTO.y) / CELL_SIZE) * CELL_SIZE;
	for (let x = left; x < PHOTO.x + PHOTO.w + CELL_SIZE; x += CELL_SIZE) {
		for (let y = top; y < PHOTO.y + PHOTO.h + CELL_SIZE; y += CELL_SIZE) {
			let best = 0;
			let near = Infinity;
			cowCells.forEach((c, i) => {
				const d = (c.x - x) ** 2 + (c.y - y) ** 2;
				if (d < near) [near, best] = [d, i];
			});
			squares[best].push({ x, y });
		}
	}
	return squares;
}

function layer() {
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(PHOTO.w * DENSITY);
	canvas.height = Math.round(PHOTO.h * DENSITY);
	const ctx = canvas.getContext('2d')!;
	ctx.setTransform(DENSITY, 0, 0, DENSITY, -PHOTO.x * DENSITY, -PHOTO.y * DENSITY);
	return { canvas, ctx };
}

export function CowScene({ stage, knifeActive, showMeat, onCut, onInteract }: Props) {
	const tx = useExperienceI18n();
	const { locale } = useI18n();
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const fates = useMemo(() => assignFates(cowCells), []);
	const live = useRef({ stage, knifeActive, showMeat, onCut, onInteract, locale, tx });
	live.current = { stage, knifeActive, showMeat, onCut, onInteract, locale, tx };
	const motion = useRef({
		starts: new Float64Array(cowCells.length).fill(Number.NaN),
		knife: KNIFE_START,
		/** When a button made the first cut, the hide is drawn back in a sweep from this moment. */
		sweptAt: Number.NaN,
		drag: null as null | { px: number; knife: number },
		touched: false,
	});

	// A stage reached without the knife (button or keyboard) sends the rest of that pile in a sweep.
	useEffect(() => {
		const now = performance.now();
		const m = motion.current;
		cowCells.forEach((c, i) => {
			if (FATE_STAGE[fates[i]] <= stage && Number.isNaN(m.starts[i])) m.starts[i] = now + ((c.x - KNIFE_START) / (KNIFE_END - KNIFE_START)) * SWEEP_MS;
		});
		if (stage === 0) m.starts.fill(Number.NaN);
		m.sweptAt = stage === 1 && m.knife < KNIFE_END ? now : Number.NaN;
		m.knife = KNIFE_START;
	}, [stage, fates]);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const owned = ownedSquares();
		// The hide is the photo; the flesh is the same shape in blocks. Blocks that have left are rubbed out of both.
		const hide = layer();
		const flesh = layer();
		const gone = new Uint8Array(cowCells.length);
		let ready = false;
		const photo = new Image();
		const paint = () => {
			gone.fill(0);
			for (const l of [hide, flesh]) l.ctx.clearRect(PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h);
			hide.ctx.drawImage(photo, PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h);
			const g = flesh.ctx;
			cowCells.forEach((_, i) => {
				g.fillStyle = COLORS[fates[i]];
				for (const q of owned[i]) g.fillRect(q.x - CELL_SIZE / 2, q.y - CELL_SIZE / 2, CELL_SIZE, CELL_SIZE);
			});
			g.globalCompositeOperation = 'soft-light';
			g.drawImage(photo, PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h);
			g.globalCompositeOperation = 'destination-in';
			g.drawImage(photo, PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h);
			g.globalCompositeOperation = 'destination-out';
			g.fillStyle = 'rgba(0, 0, 0, 0.72)';
			const { x, y } = cowCells[0];
			for (let k = -60; k < 60; k++) {
				g.fillRect(x + (k + 0.5) * CELL_SIZE - 0.8, PHOTO.y, 1.6, PHOTO.h);
				g.fillRect(PHOTO.x, y + (k + 0.5) * CELL_SIZE - 0.8, PHOTO.w, 1.6);
			}
			g.globalCompositeOperation = 'source-over';
			ready = true;
		};
		photo.onload = paint;
		photo.src = PHOTO.src;

		let frame = 0;
		let scale = 1;
		let ox = 0;
		let oy = 0;
		let dpr = 1;
		let height = 0;
		let view: typeof WIDE = WIDE;
		let targets: Array<{ x: number; y: number } | null> = [];
		/** On an upright stage the animal waits in the middle and moves up when the piles need room. */
		let raised = 0;
		const resize = () => {
			const rect = canvas.getBoundingClientRect();
			dpr = Math.min(window.devicePixelRatio || 1, 2);
			canvas.width = Math.round(rect.width * dpr);
			canvas.height = Math.round(rect.height * dpr);
			view = rect.width / Math.max(1, rect.height) > 1.7 ? WIDE : TALL;
			scale = Math.min(rect.width / view.w, rect.height / view.h);
			height = rect.height;
			ox = (rect.width - view.w * scale) / 2 - view.x * scale;
			oy = (rect.height - view.h * scale) / 2 - view.y * scale;
			const counters: Record<Pile, number> = { offal: 0, trim: 0 };
			targets = cowCells.map((_, i) => {
				const fate = fates[i];
				if (fate === 'meat') return null;
				const k = counters[fate]++;
				return { x: view.bins[fate] + ((k % view.cols) + 0.5) * CELL_SIZE, y: view.floor - (Math.floor(k / view.cols) + 0.5) * CELL_SIZE };
			});
		};
		const observer = new ResizeObserver(resize);
		observer.observe(canvas);
		resize();
		const toScene = (clientX: number) => (clientX - canvas.getBoundingClientRect().left - ox) / scale;

		const sweep = (knife: number, now: number) => {
			const m = motion.current;
			const next = live.current.stage + 1;
			cowCells.forEach((c, i) => {
				if (FATE_STAGE[fates[i]] === next && Number.isNaN(m.starts[i]) && c.x <= knife) m.starts[i] = now + (i % 7) * 18;
			});
		};
		const advance = (knife: number) => {
			const m = motion.current;
			m.knife = Math.max(KNIFE_START, Math.min(KNIFE_END, knife));
			sweep(m.knife, performance.now());
			if (m.knife >= KNIFE_END) {
				m.drag = null;
				sweep(Infinity, performance.now());
				live.current.onCut();
			}
		};
		const down = (e: PointerEvent) => {
			if (!live.current.knifeActive) return;
			live.current.onInteract();
			motion.current.touched = true;
			motion.current.drag = { px: toScene(e.clientX), knife: motion.current.knife };
			canvas.setPointerCapture(e.pointerId);
		};
		const move = (e: PointerEvent) => {
			const drag = motion.current.drag;
			if (drag && live.current.knifeActive) advance(drag.knife + toScene(e.clientX) - drag.px);
		};
		const up = () => (motion.current.drag = null);
		const key = (e: KeyboardEvent) => {
			if (!live.current.knifeActive || e.key !== 'ArrowRight') return;
			e.preventDefault();
			live.current.onInteract();
			motion.current.touched = true;
			advance(motion.current.knife + 90);
		};
		canvas.addEventListener('pointerdown', down);
		canvas.addEventListener('pointermove', move);
		canvas.addEventListener('pointerup', up);
		canvas.addEventListener('pointercancel', up);
		canvas.addEventListener('keydown', key);

		// Sizes are in scene units, but never smaller than `minPx` on screen.
		const label = (text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', minPx = 12) => {
			ctx.font = `600 ${Math.max(size, minPx / scale)}px system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif`;
			ctx.textAlign = align;
			ctx.fillStyle = color;
			ctx.fillText(text, x, y);
		};
		const pileLabel = (which: Pile, l: 'zh' | 'en') => {
			const [name, weight] = copy.pile(l, which).split(' · ');
			const x = view.bins[which];
			const line = view.floor + Math.max(22, 15 / scale);
			label(name, x, line, 17, COLORS.muted, 'left');
			label(weight, x, line + Math.max(23, 18 / scale), 20, COLORS.ink, 'left', 14);
		};
		const drawLayer = (l: ReturnType<typeof layer>, from: number, to: number) => {
			const a = Math.max(PHOTO.x, from);
			const b = Math.min(PHOTO.x + PHOTO.w, to);
			if (b > a) ctx.drawImage(l.canvas, (a - PHOTO.x) * DENSITY, 0, (b - a) * DENSITY, l.canvas.height, a, PHOTO.y, b - a, PHOTO.h);
		};

		const draw = (now: number) => {
			frame = requestAnimationFrame(draw);
			if (!ready) return;
			const { stage: s, knifeActive: active, showMeat: meatLabel, locale: l } = live.current;
			const m = motion.current;
			const t = now / 1000;
			const want = s > 0 || m.touched ? 1 : 0;
			raised = reduced ? want : raised + (want - raised) * 0.09;
			const room = view === TALL ? Math.max(0, height / 2 - 270 * scale - oy) * (1 - raised) : 0;
			ctx.setTransform(1, 0, 0, 1, 0, 0);
			ctx.clearRect(0, 0, canvas.width, canvas.height);
			ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * (oy + room));

			// A block that came back (cut another one) means both layers start whole again.
			if (cowCells.some((_, i) => gone[i] && !(now >= m.starts[i]))) paint();
			cowCells.forEach((_, i) => {
				if (gone[i] || !(now >= m.starts[i])) return;
				gone[i] = 1;
				for (const q of owned[i]) {
					for (const o of [hide, flesh]) o.ctx.clearRect(q.x - CELL_SIZE / 2, q.y - CELL_SIZE / 2, CELL_SIZE, CELL_SIZE);
				}
			});

			const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
			shadow.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
			shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
			ctx.save();
			ctx.translate(470, GROUND - 14);
			ctx.scale(380, 30);
			ctx.fillStyle = shadow;
			ctx.fillRect(-1, -1, 2, 2);
			ctx.restore();

			// The whole animal stays as a faint shape, so what is gone remains visible.
			ctx.globalAlpha = 0.16;
			ctx.drawImage(photo, PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h);
			ctx.globalAlpha = 1;

			// You, beside it: 1.7 m next to an animal drawn 1.4 m high at the shoulder.
			ctx.save();
			ctx.translate(812, GROUND);
			ctx.scale(1.3, 1.3);
			ctx.fillStyle = 'rgba(244, 234, 219, 0.2)';
			ctx.beginPath();
			ctx.arc(0, -358, 24, 0, Math.PI * 2);
			ctx.roundRect(-27, -328, 54, 170, 22);
			ctx.roundRect(-25, -166, 22, 166, 10);
			ctx.roundRect(3, -166, 22, 166, 10);
			ctx.fill();
			ctx.restore();
			if (view === TALL) label(copy.youLabel(l), 860, 8, 17, COLORS.muted, 'right');
			else label(copy.youLabel(l), 812, 8, 17, COLORS.muted);

			// The hide comes off behind the knife.
			const swept = Number.isNaN(m.sweptAt) ? 1 : Math.min(1, (now - m.sweptAt) / SWEEP_MS);
			const edge = s === 0 ? m.knife : KNIFE_START + (KNIFE_END - KNIFE_START) * swept;
			drawLayer(flesh, -Infinity, edge);
			drawLayer(hide, edge, Infinity);

			const size = CELL_SIZE * 0.86;
			cowCells.forEach((c, i) => {
				const start = m.starts[i];
				const target = targets[i];
				if (!target || !(now >= start)) return;
				const k = reduced ? 1 : Math.min(1, (now - start) / FLY_MS);
				const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
				const x = c.x + (target.x - c.x) * e;
				const y = c.y + (target.y - c.y) * e - Math.sin(Math.PI * e) * 70;
				ctx.fillStyle = COLORS[fates[i]];
				ctx.fillRect(x - size / 2, y - size / 2, size, size);
				if (fates[i] === 'offal') {
					const px = photo.naturalWidth / PHOTO.w;
					ctx.drawImage(photo, (c.x - size / 2 - PHOTO.x) * px, (c.y - size / 2 - PHOTO.y) * px, size * px, size * px, x - size / 2, y - size / 2, size, size);
				}
			});

			if (s === 0) label(copy.cowLabel(l), 500, 112, 26, COLORS.ink, 'center', 15);
			if (meatLabel) label(copy.pile(l, 'meat'), 500, 112, 28, '#ff8a7c', 'center', 17);
			if (s >= 1) pileLabel('offal', l);
			if (s >= 2) pileLabel('trim', l);

			if (active) {
				const hint = !m.touched && !m.drag && !reduced;
				const kx = m.knife + (hint ? Math.max(0, Math.sin(t * 3)) * 16 : 0);
				ctx.setLineDash([4, 7]);
				ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
				ctx.lineWidth = 2;
				ctx.beginPath();
				ctx.moveTo(kx, 66);
				ctx.lineTo(kx, GROUND + 8);
				ctx.stroke();
				ctx.setLineDash([]);
				ctx.fillStyle = '#e9e4da';
				ctx.beginPath();
				ctx.roundRect(kx - 22, 22, 44, 42, 4);
				ctx.fill();
				ctx.fillStyle = '#8a5a3f';
				ctx.beginPath();
				ctx.roundRect(kx - 7, -14, 14, 38, 5);
				ctx.fill();
				if (m.knife === KNIFE_START) label(tx('向右拖刀 →'), kx + 34, 50, 22, '#ffd166', 'left', 14);
			}
		};
		frame = requestAnimationFrame(draw);
		return () => {
			cancelAnimationFrame(frame);
			photo.onload = null;
			observer.disconnect();
			canvas.removeEventListener('pointerdown', down);
			canvas.removeEventListener('pointermove', move);
			canvas.removeEventListener('pointerup', up);
			canvas.removeEventListener('pointercancel', up);
			canvas.removeEventListener('keydown', key);
		};
	}, [fates]);

	return (
		<canvas
			ref={canvasRef}
			className={`ca-scene ${knifeActive ? 'ca-scene-active' : ''}`}
			tabIndex={knifeActive ? 0 : -1}
			aria-label={tx('一头 600 公斤的牛的照片，分成 600 块，每块 1 公斤。向右拖刀，把它分开。')}
		/>
	);
}
