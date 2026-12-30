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
	hook: '拍一下桃子上的果蝇，再从它的复眼一路追到蹬地的腿。',
	payoff: '手还没落下，它已经挪好了脚。快跳时，一对巨纤维把信号从脑子传到胸部。',
	topicLabel: '果蝇的逃生反应',
	translations: {
		en: {
			title: 'Inside a Fruit Fly’s Brain',
			posterTitle: 'Inside a Fruit Fly’s Brain',
			posterHook: 'Why does it always get away?',
			posterSource: 'Shape of the World · flybody',
			question: 'Why does it always get away?',
			hook: 'Swat a fruit fly on a peach. Follow a signal from its eye to the legs that launch it.',
			payoff:
				'Before your hand lands, the fly has shifted its feet. In a fast escape, a pair of giant fibres carries the signal from brain to thorax.',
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
	duration: 75,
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
			label: '暗影如何触发逃生',
			labelEn: 'How expanding shadows trigger escape',
			url: 'https://www.nature.com/articles/nature24626',
		},
		{ label: '平衡棒与稳定飞行', labelEn: 'Halteres and stable flight', url: 'https://pubmed.ncbi.nlm.nih.gov/10382224/' },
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
			label: '另一只钟',
			labelEn: 'A different starting point',
			body: '另一项研究从逼近物的影像达到触发阈值算起，估计快跳约需 30 毫秒。果蝇还能走别的逃生通路。最后的点击时间包含设备延迟，两个任务只比较时长。',
			bodyEn:
				'Another study estimated about 30 ms from an image reaching a critical size to a fast takeoff. Other escape pathways also exist. Your tap includes device lag. The chart compares durations for two different tasks.',
		},
		{
			label: '信号怎么走？',
			labelEn: 'Following a signal',
			body: '沿 MaleCNS 有连接记录的神经元示范传递。左右各取 12 条路径，点击位置与通路的对应、亮点速度及两侧同时亮起都是示意。巨纤维止于胸部。在头部固定的实验中，放电后平均 0.9 毫秒伸腿、2.0 毫秒开始飞行。',
			bodyEn:
				'Each eye maps to 12 sample paths with documented MaleCNS connections. The mapping, pulse speed and simultaneous lighting of both sides are illustrative. Giant fibres end in the thorax. With the head fixed, leg extension followed a giant fibre spike by 0.9 ms on average and flight initiation by 2.0 ms.',
		},
		{
			label: '慢镜头怎么做的？',
			labelEn: 'How we made the slow motion',
			body: '身体位移和转角取自高速摄影曲线。中足蹬地约 3.33 毫秒。调整重心、落脚点和翅膀展开幅度是示意。这里每次都往手影的反方向跳，真实的果蝇也会跳偏。',
			bodyEn:
				'Displacement and body angles follow high-speed film curves. Leg extension takes about 3.33 milliseconds in this example. Weight shifts, foot placement and wing deployment are illustrative. Here the fly jumps directly away. Real jumps vary.',
		},
		{
			label: '小眼和翅膀',
			labelEn: 'Facets and wings',
			body: '分格视野用来说明复眼怎样采光。七倍慢放方便观察快速变化。悬停时翅膀平均每秒约拍 218 下，翻面和划动按论文曲线播放。气涡和缺少一根平衡棒后的旋转都是示意。',
			bodyEn:
				'The faceted view illustrates spatial sampling. Playback at one seventh speed makes rapid changes visible. In hovering flight the wings beat about 218 times a second. Sweeping and flipping follow published curves. Vortices and the spin with one haltere removed are illustrative.',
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
