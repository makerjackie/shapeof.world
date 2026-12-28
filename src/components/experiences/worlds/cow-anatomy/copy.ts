import { NECK_KG } from './cow-data'
import { HELPING_G, helpings, LIVE_KG, servings, shareKg, yearsOfHelpings, type Share } from './yield-model'

type Locale = 'zh' | 'en'
const kg = shareKg(), meals = helpings(kg.meat), years = yearsOfHelpings(kg.meat), dunks = servings(NECK_KG.low, NECK_KG.high)
const number = (value: number) => value.toLocaleString('en-US')

/** Sentences that carry numbers. Static labels go through tx(). */
export const copy = {
  opening: (l: Locale) => l === 'zh' ? `这头牛 ${LIVE_KG} 公斤。拿起刀，从头推到尾看看。` : `This one weighs ${LIVE_KG} kg. Take the knife from head to tail and see.`,
  cutDone: (l: Locale) => l === 'zh' ? `切完了，肉有 ${kg.meat} 公斤` : `All cut: ${kg.meat} kg of meat`,
  meals: (l: Locale) => l === 'zh' ? `每顿吃 ${HELPING_G} 克，够吃 ${number(meals)} 顿。一天一顿，能吃${'零一二三四五六七八九'[years]}年多。`
    : `At ${HELPING_G} g a meal that is ${number(meals)} meals. One a day would last you more than ${['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'][years]} years.`,
  share: (l: Locale, name: Share) => (l === 'zh' ? {
    offal: `内脏和头蹄，${kg.offal} 公斤。牛舌、毛肚、牛肝、牛蹄，不少也端上了桌。`,
    other: `水分和其他，${kg.other} 公斤。胃里没消化完的草料就有几十公斤，再加上血和放凉时跑掉的水。`,
    hide: `皮，${kg.hide} 公斤。大多做成皮鞋、皮带和沙发。`,
    bone: `骨头，${kg.bone} 公斤。能熬汤，也能做明胶，软糖就靠它弹起来。`,
    fat: `肥油，${kg.fat} 公斤。炼成牛油，火锅底料里就有它。`,
    meat: `肉，${kg.meat} 公斤。六份里最大的一份，也只占四成。`,
  } : {
    offal: `Organs, head and feet, ${kg.offal} kg. Tongue, tripe, liver and trotters: a good part of it is eaten too.`,
    other: `Water and the rest, ${kg.other} kg. Tens of kilos are grass and feed still in the stomachs. Then there is blood, and water lost as the meat cools.`,
    hide: `Hide, ${kg.hide} kg. Most of it becomes shoes, belts and sofas.`,
    bone: `Bone, ${kg.bone} kg. It makes stock, and gelatine, which gives gummy sweets their bounce.`,
    fat: `Fat, ${kg.fat} kg. Rendered into tallow, the base of many a hotpot.`,
    meat: `Meat, ${kg.meat} kg. The largest of the six, and still only two fifths.`,
  })[name],
  primal: (l: Locale, where: string, label: string, share: number) => l === 'zh' ? `${where}。${label}一带占全身骨肉的 ${Math.round(share)}%。` : `${where}. The whole ${label} is ${Math.round(share)}% of the carcass.`,
  neck: (l: Locale) => l === 'zh' ? `脖仁是后颈上带雪花的一小块。${LIVE_KG} 公斤的牛，只出 ${NECK_KG.low} 到 ${NECK_KG.high} 公斤，够涮 ${dunks.low} 到 ${dunks.high} 次。`
    : `Boren is a small marbled piece at the back of the neck. A ${LIVE_KG} kg animal gives only ${NECK_KG.low} to ${NECK_KG.high} kg, enough for ${dunks.low} to ${dunks.high} rounds in the hotpot.`,
  table: (l: Locale) => l === 'zh'
    ? `肉 ${kg.meat}、肥油 ${kg.fat}、骨头 ${kg.bone}、皮 ${kg.hide}、内脏和头蹄 ${kg.offal}、水分和其他 ${kg.other}，加起来 ${LIVE_KG} 公斤，都取整到 5 公斤。`
    : `Meat ${kg.meat}, fat ${kg.fat}, bone ${kg.bone}, hide ${kg.hide}, organs, head and feet ${kg.offal}, water and the rest ${kg.other}: ${LIVE_KG} kg in all, each to the nearest 5 kg.`,
}
