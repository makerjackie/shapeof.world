import { LIVE_KG, PERSON_KG, yieldKg, yieldShares } from './yield-model';

type Locale = 'zh' | 'en';
const kg = yieldKg();
const meatPercent = Math.round(yieldShares().meat * 100);
const people = Math.round(kg.meat / PERSON_KG);

/** Sentences that carry numbers. Static labels go through tx(). */
export const copy = {
	firstCut: (l: Locale) =>
		l === 'zh'
			? `第一刀：皮、头、蹄、血和内脏，${kg.offal} kg。`
			: `Cut one: hide, head, feet, blood and organs, ${kg.offal} kg.`,
	secondCut: (l: Locale) =>
		l === 'zh'
			? `第二刀：骨头、肥油、修下的边角和风干掉的水，${kg.trim} kg。`
			: `Cut two: bone, fat, trimmings and water lost while it chills, ${kg.trim} kg.`,
	result: (l: Locale) =>
		l === 'zh'
			? `${LIVE_KG} kg 的牛，最后只切出约 ${kg.meat} kg 肉，约 ${meatPercent}%。`
			: `A ${LIVE_KG} kg cow ends up as about ${kg.meat} kg of meat, about ${meatPercent}%.`,
	feel: (l: Locale) =>
		l === 'zh'
			? `${kg.meat} kg 肉，差不多是 ${people} 个你（按一个人 ${PERSON_KG} kg 算）。`
			: `${kg.meat} kg of meat weighs about as much as ${people} of you (at ${PERSON_KG} kg each).`,
	pile: (l: Locale, which: 'offal' | 'trim' | 'meat') => {
		const zh = { offal: '皮、头、蹄、血、内脏', trim: '骨头、肥油、水', meat: '肉' }[which];
		const en = { offal: 'Hide, head, guts', trim: 'Bone, fat, water', meat: 'Meat' }[which];
		return `${l === 'zh' ? zh : en} · ${kg[which]} kg`;
	},
	cowLabel: (l: Locale) => (l === 'zh' ? `一头牛 · ${LIVE_KG} kg` : `One cow · ${LIVE_KG} kg`),
	youLabel: (l: Locale) => (l === 'zh' ? `你 · ${PERSON_KG} kg` : `You · ${PERSON_KG} kg`),
	primalShare: (l: Locale, label: string, share: number) =>
		l === 'zh'
			? `长在${label}这一大块里；整块${label}占整片牛（带骨）的 ${share}%。`
			: `It sits in the ${label}; the whole ${label} is ${share}% of the carcass (bone in).`,
	neckSource: (l: Locale, low: number, high: number, sourceKg: number, cowKg: number) =>
		l === 'zh'
			? `脖仁产量是行业说法（澎湃号，2024：${sourceKg} kg 的牛约 ${low}–${high} kg），这里按 ${cowKg} kg 等比换算，不是统计数据。`
			: `The neck yield is an industry estimate (The Paper contributor column, 2024: about ${low}–${high} kg from a ${sourceKg} kg cow), scaled here to ${cowKg} kg. It is not a statistic.`,
	neckAmount: (l: Locale, low: number, high: number, cowKg: number, dunksLow: number, dunksHigh: number) =>
		l === 'zh'
			? `一头 ${cowKg} kg 的牛，脖仁只有约 ${low}–${high} kg，够涮 ${dunksLow}–${dunksHigh} 次。`
			: `A ${cowKg} kg cow has only about ${low}–${high} kg of neck, enough for ${dunksLow}–${dunksHigh} dunks.`,
};
