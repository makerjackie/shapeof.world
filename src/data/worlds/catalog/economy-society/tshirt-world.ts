import type { WorldExperience } from '../../types';

export default {
	id: 'tshirt-world',
	publication: 'public',
	title: '一件 T 恤的世界',
	posterTitle: '一件 29 欧元的 T 恤，工人拿到多少？',
	posterHook: '把价钱当成布，按面积把衣服剪开。工人分到的，是袖口很窄的一条。',
	posterSource: 'Fair Wear Foundation · 2012',
	question: '一件 T 恤的标价里，做它的人拿到多少？涨价的钱又归谁？',
	hook: '先用划粉猜一猜该剪多大一块给工人，再看真实的账。把吊牌往上拉，衣服变大，红的那条不动。最后给工人涨工资，看整件衣服贵多少。',
	payoff: '一件 29 欧元的 T 恤，工人工资只有 0.18 欧元。让工资够生活，只要多 0.27 欧元；可如果工厂、中间商、品牌和商店都按比例加价，你得多付 1.57 欧元。',
	topicLabel: '商品与产业链',
	translations: {
		en: {
			title: 'The World in a T-Shirt',
			posterTitle: 'A €29 T-shirt: how much went to the workers?',
			posterHook: 'Treat the price as cloth and cut the shirt by area. The workers’ piece is a sliver of the cuff.',
			posterSource: 'Fair Wear Foundation · 2012',
			question: 'How much of a T-shirt’s price goes to the people who made it, and who gets the extra when the price goes up?',
			hook: 'Mark off the workers’ piece with chalk, then see the real bill. Pull up the price tag: the shirt grows and the red strip does not. Then raise the workers’ pay and see what it adds to the price.',
			payoff:
				'Of a €29 T-shirt, €0.18 was workers’ pay. A living wage would add €0.27. But if the factory, agent, brand and shop each add their usual percentage, you would pay €1.57 more.',
			topicLabel: 'Goods and supply chains',
		},
	},
	primaryCategoryId: 'economy-society',
	runtime: 'diagram-2d',
	difficulty: 'intro',
	lane: 'flow',
	renderer: 'tshirt-world',
	duration: 180,
	evidence: 'compiled',
	accent: '#d8604a',
	related: ['follow-the-money'],
	experiencePolicy: {
		entryMode: 'guided',
		shellMode: 'minimal',
		guideStyle: 'story',
	},
	presentation: 'full-bleed',
	transferBudgetMb: 3,
	fallback: 'poster',
	provenance: {
		origin: 'ai-prototype',
		initialModel: 'gpt-6',
	},
	poster: '/assets/posters/tshirt-world.webp',
	posterDesktop: '/assets/posters/desktop/tshirt-world.webp',
	posterMobile: '/assets/posters/mobile/tshirt-world.webp',
	posterPosition: '50% 50%',
	sources: [
		{
			label: 'Fair Wear Foundation · 向生活工资攀登，2012',
			labelEn: 'Fair Wear Foundation · Climbing the Ladder to Living Wages, 2012',
			url: 'https://api.fairwear.org/wp-content/uploads/2016/06/ClimbingtheLadderReport.pdf',
			note: '第 16 到 21 页和第 27 页。一件公平贸易棉 T 恤从印度蒂鲁普尔的工厂到商店的逐项报价，以及工资涨到 Asia Floor Wage 后的两种算法。',
			noteEn:
				'Pages 16 to 21 and 27. The itemised price of one Fairtrade cotton T-shirt from a factory in Tirupur, India, to the shop, and two ways of costing a rise to the Asia Floor Wage.',
		},
	],
	fieldNotes: [
		{
			label: '一件衣服，不是平均数',
			labelEn: 'One shirt, not an average',
			body: '2011 年试点里核的价，零售价 29 欧元，报告没有写在哪个国家卖。工人那 0.18 欧元是税前工资，按厂里最常见的月薪 3302 卢比算。棉农和织布工的工资藏在料子里，报告没有拆开。',
			bodyEn:
				'Costed in a 2011 pilot and sold for €29; the report does not name the country of sale. The workers’ €0.18 is gross pay, based on the factory’s most common monthly wage of 3,302 rupees. The pay of cotton growers and knitters is inside materials, which the report does not split.',
		},
		{
			label: '够生活的工资',
			labelEn: 'A living wage',
			body: '用的是 2011 年的 Asia Floor Wage，每月 7967 卢比，是原来的 2.4 倍。这是工会和劳工组织的估算，报告里也列了更高和更低的标准。只涨工资，标价多 0.27 欧元；各家照旧按比例加价，标价多 1.57 欧元。',
			bodyEn:
				'This uses the 2011 Asia Floor Wage of 7,967 rupees a month, 2.4 times the original pay. It is an estimate by unions and labour groups, and the report lists higher and lower ones. Raising pay alone adds €0.27 to the price; with the usual percentage markups it adds €1.57.',
		},
		{
			label: '哪一步是假设',
			labelEn: 'Which step is assumed',
			body: '“把吊牌往上拉”是假设：只有商店改标价，工厂和品牌的报价不变，所以多出来的全归商店。报告没有研究这种情况。布的面积按金额算，29 欧元是一整件。',
			bodyEn:
				'Pulling up the price tag is an assumption: only the shop changes its price, so it keeps all of the extra. The report did not study this case. Cloth is cut in proportion to money, and €29 is the whole shirt.',
		},
	],
} satisfies WorldExperience;
