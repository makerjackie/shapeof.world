import type { WorldExperience } from '../../types'

export default {
	id: 'dougong',
	publication: 'making',
	audioPolicy: 'world-owned-with-site-mute',
	title: '木头怎么咬住木头',
	poster: '/assets/posters/dougong.webp',
	posterMobile: '/assets/posters/mobile/dougong.webp',
	posterDesktop: '/assets/posters/desktop/dougong.webp',
	posterPosition: '65% 48%',
	posterTitle: '木头怎么咬住木头',
	posterHook: '从应县木塔的屋檐下，取一朵斗拱放到手里。',
	posterSource: '应县木塔五层柱头铺作 · 据测绘与射线影像复原',
	question: '藏在斗拱里的木头怎么咬在一起？',
	hook: '转一转应县木塔第五层的斗拱，再亲手把它一层层拉开。',
	payoff: '横木朝上开口，纵木朝下开口，合在一起就挡住了彼此的去路。还有些木销，要拆开才看得见。',
	topicLabel: '斗拱',
	translations: {
		en: {
			title: 'How wood holds wood',
			posterTitle: 'How wood holds wood',
			posterHook: 'Hold a bracket from beneath the eaves of the Yingxian Wooden Pagoda.',
			posterSource: 'Fifth-storey column bracket reconstructed from surveys and radiographs',
			question: 'How do the timbers inside a dougong bracket lock together?',
			hook: 'Turn a bracket from the fifth storey of the Yingxian Wooden Pagoda, then pull it apart layer by layer.',
			payoff:
				'A notch facing up meets one facing down. Each timber stops the other from sliding. Hidden wooden pegs appear as you lift the pieces apart.',
			topicLabel: 'Dougong brackets',
		},
	},
	primaryCategoryId: 'computing-engineering',
	runtime: 'scene-3d',
	difficulty: 'intro',
	lane: 'structure',
	renderer: 'dougong',
	experiencePolicy: { entryMode: 'direct', shellMode: 'minimal' },
	duration: 80,
	evidence: 'modeled',
	accent: '#c74830',
	related: ['watch-movement', 'power-grid'],
	sources: [
		{
			label: '李泽辉等 · 应县木塔五层木构表里数据采集与试解',
			labelEn: 'Li et al. · Survey and radiography of the fifth storey at Yingxian',
			url: 'https://www.jgcm.ac.cn/jah/cn/article/pdf/preview/10.12329/20969368.2022.01004.pdf',
		},
		{
			label: '梁思成 · 山西应县佛宫寺辽释迦木塔',
			labelEn: 'Liang Sicheng · The Liao wooden pagoda at Fogong Temple, Yingxian',
			url: 'https://www.aisixiang.com/data/98146.html',
		},
		{
			label: '工程力学 · 构造特征对应县木塔柱头铺作受力性能的影响研究',
			labelEn: 'Engineering Mechanics · Column brackets of the Yingxian Wooden Pagoda',
			url: 'https://pubs.cstam.org.cn/data/article/em/preview/pdf/2022-0754.pdf#page=6',
		},
		{
			label: '李诫 · 营造法式卷四',
			labelEn: 'Li Jie · Yingzao Fashi, volume 4',
			url: 'https://www.shidianguji.com/zh/book/NGJ892411999008571112462/chapter/1lusr8zgg4kcv',
		},
		{
			label: '湖南大学 · 中国古代建筑真的不用钉子吗',
			labelEn: 'Hunan University · Nails in historic Chinese buildings',
			url: 'https://arch.hnu.edu.cn/info/1307/5205.htm',
		},
	],
	fieldNotes: [
		{
			label: '这朵斗拱在哪里',
			labelEn: 'Where this bracket sits',
			body: '山西应县佛宫寺释迦塔第五层北面，外檐柱头，测绘编号 SY5-W2。模型保留一处柱头的构造，横贯各间的长木在两边截短。尺寸结合五层实测均值和研究者推算的辽代用材比例，部分暗榫、销孔和上部梁枋的细节为推定。拆合只演示这处截取的木件。',
			bodyEn:
				'Survey unit SY5-W2 sits above a column on the north side of the fifth storey of the Sakyamuni Pagoda at Fogong Temple, Shanxi. Long members are cut short to show one bracket. The model combines survey averages and the researchers’ proposed proportions. Some joints, peg holes and upper beam details are inferred. The assembly sequence applies to this cutaway.',
		},
		{
			label: '木销藏在哪里',
			labelEn: 'Hidden pins',
			body: '射线影像里，木销一头埋进栱，另一头埋进斗。塔里还有别的接法。梁思成记下第五层藻井的背板是钉上去的，没写钉子是什么材料。',
			bodyEn:
				'Radiographs show a wooden pin sunk into an arm at one end and a block at the other. Elsewhere, Liang Sicheng recorded that the backing boards of the fifth-storey coffered ceiling were nailed on. He did not specify the material of the nails.',
		},
	],
	provenance: { origin: 'ai-prototype', initialModel: 'gpt-6' },
	presentation: 'full-bleed',
	transferBudgetMb: 4,
	fallback: 'poster',
} satisfies WorldExperience
