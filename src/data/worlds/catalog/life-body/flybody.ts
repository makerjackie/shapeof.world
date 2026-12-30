import type { WorldExperience } from '../../types'

export default {
	id: 'flybody',
	publication: 'public',
	title: '果蝇怎么躲开你的手？',
	poster: '/assets/posters/flybody.webp',
	posterMobile: '/assets/posters/mobile/flybody.webp',
	posterMobileMedia: '(aspect-ratio < 9/10)',
	posterDesktop: '/assets/posters/desktop/flybody.webp',
	posterTitle: '果蝇的逃生术',
	posterHook: '手还没落下，它怎么就飞了？',
	posterSource: '世界的形状 · flybody',
	posterPosition: '63% 49%',
	question: '为什么总是拍不着果蝇？',
	hook: '拍一下桃子上的果蝇。换到它的视角，看你的手怎样落下来。',
	payoff: '它先挪脚，再朝反方向跳。快跳时，两根巨纤维把信号从脑子送到胸部。',
	topicLabel: '果蝇的逃生反应',
	translations: {
		en: {
			title: 'How Does a Fruit Fly Dodge Your Hand?',
			posterTitle: 'A Fruit Fly’s Escape',
			posterHook: 'How does it take off before your hand lands?',
			posterSource: 'Shape of the World · flybody',
			question: 'Why is a fruit fly so hard to swat?',
			hook: 'Swat the fruit fly on the peach. Now watch your hand come down through the fly’s eyes.',
			payoff:
				'The fly shifts its feet, then jumps away. In a fast escape, two giant fibres carry the signal from its brain to its thorax.',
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
			label: '果蝇翅膀卷出的涡环',
			labelEn: 'Vortex loops in a fruit fly’s wake',
			url: 'https://pubmed.ncbi.nlm.nih.gov/8831148/',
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
			label: '从什么时候开始算？',
			labelEn: 'When does the clock start?',
			body: '从圆盘开始逼近到果蝇的中足离地，平均过了 215 毫秒。实验没测出果蝇在哪一刻察觉圆盘。',
			bodyEn:
				'On average, 215 milliseconds passed between a disc starting to approach and the fly’s middle feet leaving the ground. We don’t know when the fly first noticed the disc.',
		},
		{
			label: '为什么又说只要 30 毫秒？',
			labelEn: 'Why does the chart say 30 milliseconds?',
			body: '另一项研究从影子大到足以触发快跳时算起，估计到离地还要约 30 毫秒。你的计时从手影出现开始，包含设备延迟。这两段时间起点不同。',
			bodyEn:
				'Another study put fast takeoff at about 30 ms after a shadow reached a critical size. Your time starts at the first hint of a shadow and includes device lag. The two clocks start at different moments.',
		},
		{
			label: '信号怎么走？',
			labelEn: 'Which path does the signal follow?',
			body: '每只眼睛各选了 12 条有连接记录的通路。点击位置和通路的对应、亮点速度和两侧同时亮起都是示意。巨纤维止于胸部，信号也能走别的路。',
			bodyEn:
				'We chose 12 paths per eye with documented connections in MaleCNS. The mapping from tap to path, the speed of the light and the two sides lighting up together are illustrative. The giant fibres end in the thorax. Other escape routes exist too.',
		},
		{
			label: '从放电到伸腿',
			labelEn: 'From nerve signal to kick',
			body: '在头部固定的实验中，从巨纤维放电算起，果蝇平均在 0.9 毫秒后伸腿，2.0 毫秒后开始飞行。还没有从眼睛往后逐站计时的数据。',
			bodyEn:
				'In flies held still by the head, the middle legs extended on average 0.9 ms after a giant fibre fired. Flight began 2.0 ms after the same signal. We lack timings for each step from the eye.',
		},
		{
			label: '起跳的慢镜头',
			labelEn: 'Takeoff in slow motion',
			body: '身体的移动和转角来自高速摄影。这次蹬地用了约 3.33 毫秒。重心、落脚点和展翅幅度是示意。这里它朝手影的反方向跳，真果蝇也会跳偏。',
			bodyEn:
				'The body’s motion and angles follow high-speed film. Push-off took about 3.33 ms in this example. Weight shifts, foot placement and wing opening are illustrative. Here the fly jumps directly away. Real jumps vary.',
		},
		{
			label: '透过复眼看',
			labelEn: 'Through a compound eye',
			body: '每一格取一个方向的光。把同一拍放慢七倍，才方便看清哪些格子亮、哪些暗。果蝇觉得这一拍有多慢，我们并不知道。',
			bodyEn:
				'Each tile samples light from one direction. Slowing the same swat to one seventh speed lets you see the tiles dim and brighten. We don’t know how slow the swat feels to a fly.',
		},
		{
			label: '空气里的一圈圈',
			labelEn: 'Loops in the air',
			body: '悬停时翅膀每秒约拍 218 下，划动和翻面按实测曲线播放。翼尖和后缘卷出气流。涡环的形状和漂移、少一根平衡棒后的旋转都是示意。',
			bodyEn:
				'Hovering wings beat about 218 times per second. Their sweep and flip follow measured curves. The air curls off the tips and trailing edges. The drifting loops and the spin after losing a balancing organ, called a haltere, are illustrative.',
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
