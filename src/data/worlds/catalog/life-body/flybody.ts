import type { WorldExperience } from '../../types'

export default {
	id: 'flybody',
	publication: 'making',
	title: '一只果蝇的脑子',
	poster: '/assets/posters/flybody.webp',
	posterMobile: '/assets/posters/mobile/flybody.webp',
	posterDesktop: '/assets/posters/desktop/flybody.webp',
	posterTitle: '一只果蝇的脑子',
	posterHook: '为什么总是拍不着它？',
	posterSource: '世界的形状 · flybody',
	posterPosition: '61% 49%',
	question: '为什么总是拍不着它？',
	hook: '一只果蝇停在桃子上。试着拍它，再把它起跳的那一瞬放慢。',
	payoff: '影子还没落下，果蝇已经在调整脚的位置和身体的重心。',
	topicLabel: '果蝇的逃生反应',
	translations: {
		en: {
			title: 'Inside a Fruit Fly’s Brain',
			posterTitle: 'Inside a Fruit Fly’s Brain',
			posterHook: 'Why does it always get away?',
			posterSource: 'Shape of the World · flybody',
			question: 'Why does it always get away?',
			hook: 'A fruit fly lands on a peach. Try to swat it, then slow down the instant it jumps.',
			payoff: 'Before your hand lands, the fly is already shifting its feet and its weight.',
			topicLabel: 'How fruit flies escape',
		},
	},
	primaryCategoryId: 'life-body',
	experiencePolicy: { entryMode: 'direct', shellMode: 'minimal' },
	audioPolicy: 'world-owned-with-site-mute',
	runtime: 'scene-3d',
	difficulty: 'intro',
	lane: 'structure',
	renderer: 'flybody',
	duration: 45,
	evidence: 'modeled',
	accent: '#ffaf64',
	related: [],
	sources: [
		{ label: '果蝇如何选择起跳方向', labelEn: 'How a fly plans its escape', url: 'https://doi.org/10.1016/j.cub.2008.07.094' },
		{
			label: '高速摄影下的蹬地与展翅',
			labelEn: 'Takeoff kinematics on high-speed film',
			url: 'https://doi.org/10.1242/jeb.012682',
		},
		{ label: '快速逃生与巨纤维', labelEn: 'Short escapes and the giant fibres', url: 'https://doi.org/10.1038/nn.3741' },
		{
			label: '自由悬停时的翅膀运动',
			labelEn: 'Wing motion in free hovering flight',
			url: 'https://authors.library.caltech.edu/records/1t77q-80135',
		},
		{
			label: 'FlyWire 雌果蝇全脑连接图论文',
			labelEn: 'FlyWire study of the female fly brain',
			url: 'https://www.nature.com/articles/s41586-024-07558-y',
		},
		{
			label: '雄果蝇神经元骨架与数据许可',
			labelEn: 'MaleCNS skeletons and terms of use',
			url: 'https://male-cns.janelia.org/download/',
		},
		{
			label: 'flybody 身体模型与许可',
			labelEn: 'flybody anatomy and licence',
			url: 'https://github.com/TuragaLab/flybody/tree/d015e9bfe441bd90ae431bac24c55cb74bdbce26',
		},
	],
	fieldNotes: [
		{
			label: '从什么时候开始计时？',
			labelEn: 'When does the clock start?',
			body: '一次实验里，从圆盘开始逼近到中足离地，平均过了 215 毫秒。果蝇究竟在哪一刻察觉圆盘，实验没有测到。短促逃生只用几毫秒完成最后的动作。',
			bodyEn:
				'In one experiment, an average of 215 milliseconds passed between the disc starting to approach and the middle feet leaving the ground. The instant of detection was unknown. The final movements of a short escape take only a few milliseconds.',
		},
		{
			label: '慢镜头怎么做的？',
			labelEn: 'How we made the slow motion',
			body: '身体位移和转角取自高速摄影曲线。中足蹬地约 3.33 毫秒。调整重心、落脚点和翅膀展开幅度是示意。这里每次都往手影的反方向跳，真实的果蝇也会跳偏。',
			bodyEn:
				'Displacement and body angles follow high-speed film curves. Leg extension takes about 3.33 milliseconds in this example. Weight shifts, foot placement and wing deployment are illustrative. Here the fly jumps directly away. Real jumps vary.',
		},
		{
			label: '身体模型',
			labelEn: 'Anatomy',
			body: 'HHMI Janelia 与 Google DeepMind 的 flybody 雌果蝇模型，Apache 2.0 许可。本站简化并重新摆放网格，增加表面细节、材质与关节动画。',
			bodyEn:
				'Female flybody anatomy from HHMI Janelia and Google DeepMind, licensed under Apache 2.0. We simplified and posed the meshes, adding surface detail, materials and joint animation.',
		},
		{
			label: '脑图里的线',
			labelEn: 'The threads in the brain',
			body: '全脑计数来自 FlyWire 的雌果蝇研究。这里展示另一只雄果蝇的 1,200 个神经元，取自 MaleCNS v1.0。骨架经过筛选、裁切、简化和着色。放入头内的位置是示意，颜色不代表放电。',
			bodyEn:
				'The whole-brain count comes from the female FlyWire study. The image shows 1,200 neurons from a different fly, a male. We selected, cropped, simplified and coloured MaleCNS v1.0 skeletons. Head alignment is illustrative. Colour does not indicate firing.',
		},
		{
			label: '神经数据署名',
			labelEn: 'Neural data credits',
			body: 'FlyEM Project Team, HHMI Janelia Research Campus · University of Cambridge Department of Zoology · MRC Laboratory of Molecular Biology · Google Research · CC BY 4.0',
			bodyEn:
				'FlyEM Project Team, HHMI Janelia Research Campus · University of Cambridge Department of Zoology · MRC Laboratory of Molecular Biology · Google Research · CC BY 4.0',
		},
	],
	provenance: {
		origin: 'open-source-adaptation',
		sourceProject: 'TuragaLab/flybody',
		sourceUrl: 'https://github.com/TuragaLab/flybody',
		adaptationModel: 'gpt-6',
	},
	presentation: 'full-bleed',
	transferBudgetMb: 4,
	fallback: 'poster',
} satisfies WorldExperience
