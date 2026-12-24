import { useI18n } from '~/i18n/index';
import { useExperienceI18n } from '~/i18n/experience';
import { PHOTO } from './cow-cells';

// Culinary regions, deliberately not individual muscle boundaries. Left-facing lateral view.
export const regions = [
	{ id: 'tongue', d: 'M85 167 Q102 160 122 167 L125 179 Q106 189 89 182Z', x: 106, y: 176 },
	{ id: 'neck', d: 'M230 101 Q276 97 319 122 L306 205 L276 262 L212 268 L181 212Z', x: 250, y: 180 },
	{ id: 'chuck-flap', d: 'M319 122 Q350 133 380 142 L388 215 Q360 232 330 234 L306 205Z', x: 348, y: 182 },
	{ id: 'chuck-tender', d: 'M306 205 L330 234 Q360 232 388 215 L398 300 Q374 330 340 338 L300 305 L276 262Z', x: 338, y: 280 },
	{ id: 'brisket', d: 'M212 268 L276 262 L300 305 L340 338 L330 380 L294 390 Q252 372 238 340 Q233 316 212 268Z', x: 276, y: 338 },
	{ id: 'front-shank', d: 'M330 380 L340 338 L374 326 L370 372 L355 420 L347 472 L326 474 L318 430Z', x: 344, y: 410 },
	{ id: 'loin', d: 'M380 142 Q450 164 540 165 L690 167 L668 222 Q520 226 388 215Z', x: 530, y: 194 },
	{ id: 'flank', d: 'M398 300 Q520 318 650 296 L640 350 L612 362 Q540 384 470 377 L386 362 L374 326 Q390 314 398 300Z', x: 500, y: 344 },
	{ id: 'tender', d: 'M690 167 Q714 165 724 188 Q740 230 735 290 L729 366 Q700 372 672 352 L650 296 L668 222Z', x: 696, y: 270 },
	{ id: 'hind-shank', d: 'M672 352 Q700 372 729 366 L724 420 L721 488 L702 490 L698 440 L684 400Z', x: 706, y: 420 },
	{ id: 'tripe', d: 'M470 262 Q475 236 540 236 Q598 238 600 268 Q596 290 540 291 Q474 290 470 262Z', x: 535, y: 264 },
] as const;
export const shortNames: Record<string, string> = {
	tongue: '牛舌',
	neck: '脖仁',
	'chuck-flap': '匙仁',
	'chuck-tender': '匙柄',
	brisket: '胸口朥',
	'front-shank': '三花趾',
	loin: '吊龙',
	flank: '肥胼',
	tender: '嫩肉',
	'hind-shank': '五花趾',
	tripe: '牛百叶',
};
/** Regions too narrow for their name carry it beside the animal. */
const outsideLabels: Record<string, { x: number; y: number }> = {
	tongue: { x: 118, y: 262 },
	'front-shank': { x: 440, y: 452 },
	'hind-shank': { x: 600, y: 452 },
};
export function CowMap({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
	const tx = useExperienceI18n();
	const { locale } = useI18n();
	return (
		<svg className="ca-cow-map" viewBox="64 56 690 486" role="group" aria-label={tx('点选牛身上的部位')}>
			<image href={PHOTO.src} x={PHOTO.x} y={PHOTO.y} width={PHOTO.w} height={PHOTO.h} />
			{regions.map((r, i) => (
				<g
					key={r.id}
					role="button"
					tabIndex={0}
					aria-label={tx(shortNames[r.id])}
					aria-pressed={selected === r.id}
					className={`ca-region ${selected === r.id ? 'selected' : ''}`}
					onClick={() => onSelect(r.id)}
					onKeyDown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							onSelect(r.id);
						}
					}}
				>
					<path
						d={r.d}
						className="ca-region-fill"
						fill={r.id === 'brisket' ? '#cdb58c' : r.id === 'tripe' || r.id === 'tongue' ? '#a5806a' : ['#b8473e', '#c55247', '#ad4038', '#bf4c42'][i % 4]}
					/>
				</g>
			))}
			{regions.map((r, i) => {
				const outside = outsideLabels[r.id];
				const { x, y } = outside ?? r;
				return (
					<g
						key={`label-${r.id}`}
						className={`ca-map-label ${outside ? 'ca-map-label-outside' : ''} ${selected === r.id ? 'selected' : ''}`}
						pointerEvents="none"
						aria-hidden="true"
					>
						{outside && <path d={`M${r.x} ${r.y} L${x} ${y - 24}`} fill="none" stroke="#cdb8a4" strokeWidth="1.2" />}
						<text className="ca-region-number" x={x} y={y - 9} textAnchor="middle">
							{String(i + 1).padStart(2, '0')}
						</text>
						<text className="ca-region-name" x={x} y={y + 12} textAnchor="middle" data-locale={locale}>
							{tx(shortNames[r.id])}
						</text>
					</g>
				);
			})}
		</svg>
	);
}
