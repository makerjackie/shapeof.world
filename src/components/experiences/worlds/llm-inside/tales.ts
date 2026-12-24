/** The beginnings of sentences, and the words that grow on the banks. Each language has sentences of its own. */
import fridgeZh from './art/fridge-zh.json?url'
import moonZh from './art/moon-zh.json?url'
import poemZh from './art/poem-zh.json?url'
import seaZh from './art/sea-zh.json?url'
import bodyZh from './art/body-zh.json?url'
import penguinEn from './art/penguin-en.json?url'
import moonEn from './art/moon-en.json?url'
import poemEn from './art/poem-en.json?url'
import seaEn from './art/sea-en.json?url'
import bodyEn from './art/body-en.json?url'
import gazeZh from './art/gaze-zh.json?url'
import gazeEn from './art/gaze-en.json?url'
import mapZh from './art/map-zh.json?url'
import mapEn from './art/map-en.json?url'
import type { Atlas } from './isles'

export type TaleId = 'guest' | 'moon' | 'poem' | 'body' | 'sea'
export const TALES: readonly TaleId[] = ['guest', 'moon', 'poem'], MYTHS: readonly TaleId[] = ['body', 'sea']
export const tales: Record<'zh' | 'en', Record<TaleId, { file: string; name: string }>> = {
  zh: { guest: { file: fridgeZh, name: '冰箱里' }, moon: { file: moonZh, name: '月亮下凡' }, poem: { file: poemZh, name: '背过的诗' }, body: { file: bodyZh, name: '鲸鱼的第三只眼' }, sea: { file: seaZh, name: '月亮上的海水' } },
  en: { guest: { file: penguinEn, name: 'A penguin goes shopping' }, moon: { file: moonEn, name: 'The moon comes down' }, poem: { file: poemEn, name: 'A rhyme it knows' }, body: { file: bodyEn, name: 'A penguin’s third leg' }, sea: { file: seaEn, name: 'Seawater on the Moon' } },
}
const zh = '的是在不了有和人这中大为上个以要他时来用们生到作地于出就分对成会可发年动同工也能下过子说产种面而方后多定行学所民得经十三之进着等部度家电力里如水化高自二理起小物现实加量都两体制机当使点从业本去把性好应开它合还因由其些然前外天四日那社义事平形相全表间样与关各重新线内数正心反你明看原又么利比或但质气第向道命此变条只没结解问意建月公无系很情者最立代想已通并提直题程展五果料象员位入常文总次品式活设及管特件长求老头基资边流路级少图山统接知较将组见计别她手角期根论运农指几九区强放决西被干做必先回则任取据处队南给色光门即保治北造百规热领七海口东导器压志世金增争济阶油思术极交受联认六共收证改清己美再采转更单风切打白教速花带安场身车例真务具万每目至达走积示议声报斗完类八离华名确才科张信马节话米整空元况今集温传土许步群广石记需段研界拉林律叫且究观越织装影算低持音众书布复容儿须际商非验连断深难近千周素技备半办青省列习响约支般史感劳便团往历市克何除消构府称准精值号率族维划选标写存候毛亲快效院查江型眼王按格养易置派层片始却专状育厂识适属圆包火住调满县局照参红细引听该铁价严'.match(/./g)!.filter((_, i) => i % 2 === 0).slice(0, 256)
const en = 'the and you that was for are with his they this have from one had word but what some were out other all your when can said there use each which she how their will way about many then them write would like these her long make thing see him two has look more day could come did sound most number who over know water than call first people may down side been now find any new work part take get place made live where after back little only round man year came show every good me give our under name very through just form much great think say help low line before turn cause same mean move right boy old too does tell sentence set three want air well also play small end put home read hand port large spell add even land here must big high such follow act why ask men change went light kind off need house picture try again animal point mother world near build self earth father head stand own page should country found answer school grow study still learn plant cover food sun four thought let keep eye never last door between city tree cross since hard start might story saw far sea draw left late run while press close night real life few stop open seem together next white children begin got walk example ease paper often always music those both mark book letter until mile river car feet care second group carry took rain eat room friend began idea fish mountain north once base hear horse cut sure watch color face wood main'.split(' ').slice(0, 256)
export const reedWords = { zh, en }

export type GazeId = 'one' | 'two' | 'three'
export const GAZES: readonly GazeId[] = ['one', 'two', 'three']
export const gazeFiles = { zh: gazeZh, en: gazeEn }, atlasFiles = { zh: mapZh, en: mapEn }
/** Places in thousandths, six neighbours for every word in one row. */
export type PackedAtlas = { words: string; x: number[]; z: number[]; near: number[]; names: [string, number, number][] }
export function openAtlas(d: PackedAtlas): Atlas { const words = d.words.split(' '), many = d.near.length / words.length; return { words, x: d.x.map(v => v / 1000), z: d.z.map(v => v / 1000), near: words.map((_, i) => d.near.slice(i * many, i * many + many)), names: d.names.map(([n, x, z]) => [n, x / 1000, z / 1000]) } }
