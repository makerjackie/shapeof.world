import type { WorldExperience } from '../../types'

export default {
	id: 'dougong',
	publication: 'public',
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
	hook: '把应县木塔第五层的一朵斗拱拆开，亲手搭回去，再把屋檐压上去。',
	payoff: '两根短木各让出一半，叠起来正好平。这样的接头一层层托住屋檐，柱脚晃动时，木头之间还能稍稍错动。',
	topicLabel: '斗拱',
	translations: {
		en: {
			title: 'How wood holds wood',
			posterTitle: 'How wood holds wood',
			posterHook: 'Hold a bracket from beneath the eaves of the Yingxian Wooden Pagoda.',
			posterSource: 'Fifth-storey column bracket reconstructed from surveys and radiographs',
			question: 'How do the timbers inside a dougong bracket lock together?',
			hook: 'Take apart a bracket from the fifth storey of the Yingxian Wooden Pagoda. Put it back together and lower the eaves onto it.',
			payoff:
				'Two short arms meet flush, each cut halfway through. Layer by layer, the joints carry the eaves. They can also shift a little when the column moves.',
			topicLabel: 'Dougong brackets',
		},
	},
	primaryCategoryId: 'computing-engineering',
	runtime: 'scene-3d',
	difficulty: 'intro',
	lane: 'structure',
	renderer: 'dougong',
	experiencePolicy: { entryMode: 'direct', shellMode: 'minimal' },
	duration: 180,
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
		{
			label: '王南 · 应县木塔平立面比例与测图',
			labelEn: 'Wang Nan · Plans, elevations and proportions of the pagoda',
			url: 'https://www.thepaper.cn/newsDetail_forward_12643683',
		},
		{
			label: '李泽辉等 · 应县木塔平面丈尺假说',
			labelEn: 'Li et al. · Dimensions and layout of the pagoda',
			url: 'https://www.thepaper.cn/newsDetail_forward_14552300',
		},
		{
			label: '张鹏程等 · 中国古代大木作结构振动台试验研究',
			labelEn: 'Zhang et al. · Shaking-table tests of a traditional timber frame',
			url: 'https://pubs.cstam.org.cn/data/article/wee/preview/pdf/sjdzgc200204007.pdf#page=5',
		},
		{
			label: '力学进展 · 中国古建筑木结构力学研究进展',
			labelEn: 'Advances in Mechanics · Traditional timber structures and bracket counts',
			url: 'https://pubs.cstam.org.cn/data/article/lxjz/preview/pdf/20120511.pdf#page=3',
		},
		{
			label: '中国科学院力学研究所 · 应县木塔的结构',
			labelEn: 'Institute of Mechanics, Chinese Academy of Sciences · Structure and earthquake history',
			url: 'https://imech.cas.cn/science/lxyd/syjh/202505/t20250519_7689883.html',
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
		{
			label: '檐是怎么伸出去的',
			labelEn: 'How the eaves reach out',
			body: '第五层向外一跳，柱心到外侧支点的实测均值约为 66.5 厘米。檐口还在更外面。这里让同一段屋檐分别落在柱头和挑出的支点上，比较同一场斜雨。屋面坡度、雨向、湿痕和柱边的墙是示意。',
			bodyEn:
				'At the fifth storey the outer support sits about 66.5 cm from the column axis on average. The tiles reach farther. The model compares the same eave at two support positions in the same rain. The slopes, weather, wet patches and return wall are illustrative.',
		},
		{
			label: '木头能动多少',
			labelEn: 'How much can the joints move?',
			body: '压檐时放大了样件的装配缝。摇动参考五层柱头的缩尺试验。研究者在接缝处画线，看到木件间会滑动，卸载后有时仍错开一点。画面放大的是试件一个加载级的幅度，不能据此推算塔在地震中晃了多远。',
			bodyEn:
				'The loading view exaggerates the model’s fitting gaps. In tests on a scale model of a fifth-storey bracket, lines across joints showed slip and sometimes a small offset after unloading. The motion here enlarges one test stroke. It cannot tell us how far the pagoda moved in an earthquake.',
		},
		{
			label: '拉远后看到的塔',
			labelEn: 'The whole pagoda',
			body: '塔身外看五层，下层多出一圈廊檐。这里保留原来那一朵斗拱，按测图比例补出塔的外观。其余斗拱、门窗和塔刹都做了简化，塔里的暗层和佛像没有展开。总数包括外面看不到的斗拱。',
			bodyEn:
				'Five storeys are visible, with an extra eave over the ground-floor gallery. The original bracket stays in place as the exterior comes into view. Other brackets, doors, windows and the finial are simplified. The hidden levels and statues are omitted. The total includes brackets inside the tower.',
		},
	],
	provenance: { origin: 'ai-prototype', initialModel: 'gpt-6' },
	presentation: 'full-bleed',
	transferBudgetMb: 4,
	fallback: 'poster',
} satisfies WorldExperience
