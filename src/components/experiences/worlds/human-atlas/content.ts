import type { Atlas, Concept } from './atlas-file'
import { handsAndFeet, type StageId } from './shapes'

export const LAYERS: Record<StageId, { tab: string; title: string; text: string; next: string }> = {
  skin: { tab: '皮肤', title: '从外面看，只有一层', text: '皮肤是人体最大的器官，摊开有 1.5 到 2 平方米。它挡住外面，也留住水分。', next: '脱掉皮肤' },
  muscle: { tab: '肌肉', title: '下面是一束束肌肉', text: '肌肉只会拉，不会推。所以它们结对干活：一边收紧，另一边就放松。', next: '脱掉肌肉' },
  vessels: { tab: '血管', title: '只剩血管，也看得出是个人', text: '红的是动脉，蓝的是静脉。颜色是为了好认，静脉里的血其实是暗红色。', next: '看看内脏' },
  organs: { tab: '内脏', title: '要紧的，大多收在躯干里', text: '除了脑，心脏、气管、肝、胃肠和肾都在这里，一件挨一件。点一件，看看它是谁。', next: '最后一层' },
  bones: { tab: '骨骼', title: '最后剩下骨架', text: '成年人一般有 206 块骨头。猜一猜，哪里的骨头最多？', next: '点亮答案' },
}
export const ANSWER = { title: '一半以上，在手和脚里', text: '两只手 54 块，两只脚 52 块，加起来 106 块。要抓、要捏、要踩稳，就得拆成许多小块。', next: '全部拆开看' }

export type OrganId = 'heart' | 'brain' | 'eye' | 'lungs' | 'liver' | 'gut' | 'kidneys' | 'hand' | 'foot' | 'spine' | 'skull'
export const ORGANS: readonly OrganId[] = ['heart', 'brain', 'eye', 'lungs', 'liver', 'gut', 'kidneys', 'hand', 'foot', 'spine', 'skull']
type Organ = { name: string; title: string; text: string; from: [number, number, number]; find: (atlas: Atlas, concept: (name: string) => number[]) => number[] }
const pieces = (atlas: Atlas, re: RegExp, not?: RegExp) => atlas.pieces.filter(p => re.test(p.name) && !not?.test(p.name)).map(p => p.index)
const HAND_BONE = /(distal|middle|proximal) phalanx of left (thumb|index|middle|ring|little) ?(finger)?$|left (first|second|third|fourth|fifth) metacarpal|^left (capitate|hamate|lunate|pisiform|scaphoid|trapezium|trapezoid|triquetral)/i
const FOREARM = /^left (radius|ulna|flexor digitorum (profundus|superficialis)|flexor pollicis longus|extensor digitorum|extensor indicis|extensor digiti minimi|extensor pollicis (longus|brevis)|abductor pollicis longus)$/i
const FOOT = /navicular bone of left foot|(distal|middle|proximal) phalanx of left (big|second|third|fourth|little) toe|left (first|second|third|fourth|fifth) metatarsal|^left (calcaneus|talus|cuboid|medial cuneiform|intermediate cuneiform|lateral cuneiform)/i
export const ORGAN: Record<OrganId, Organ> = {
  heart: { name: '心脏', title: '心脏', text: '和拳头差不多大。表面这些细细的红色血管，是专门给它自己供血的。', from: [.3, .12, 1], find: (_, c) => c('heart') },
  brain: { name: '大脑', title: '大脑', text: '表面全是褶。把一大张皮层折起来，才塞得进头骨。', from: [.85, .4, .75], find: (a, c) => c('brain').filter(i => a.pieces[i].system === 'nervous') },
  eye: { name: '眼睛', title: '眼睛', text: '眼球自己不会转，是六条小肌肉在四面拉着它。', from: [.7, .22, .9], find: (a, c) => c('left eye').filter(i => !/lacrimal|tarsal|palpebrae|cornea|anterior chamber/i.test(a.pieces[i].name)) },
  lungs: { name: '肺', title: '肺里的管道', text: '气管一分为二，再往下越分越细，血管贴着它走。这里只画了管道，海绵一样的肺没有画。', from: [.12, .06, 1], find: (a, c) => [...c('left lung'), ...c('right lung'), ...c('tracheobronchial tree')].filter(i => a.pieces[i].high[1] > 1.17) },
  liver: { name: '肝', title: '肝', text: '人体最大的腺体，约 1.4 公斤。绿色的是它的管道和胆囊，胆汁平时就存在胆囊里。', from: [-.25, .1, 1], find: a => pieces(a, /^hepatovenous segment|^caudate lobe of liver$|gallbladder|cystic duct|hepatic duct/i) },
  gut: { name: '胃肠', title: '胃和肠', text: '人活着的时候，小肠约 3 米长，绕来绕去，全叠在肚子里。', from: [.25, .08, 1], find: (a, c) => c('gastrointestinal tract').filter(i => a.pieces[i].system === 'digestive' && !/biliary|hepatic|liver|cystic|gallbladder/i.test(a.pieces[i].name)) },
  kidneys: { name: '肾', title: '肾和膀胱', text: '两个肾一天要过滤 150 到 180 升液体，约 99% 又收回去，只留下一两升尿。', from: [-.3, .1, 1], find: (a, c) => c('urinary system').filter(i => !/urethra/i.test(a.pieces[i].name)) },
  hand: { name: '手', title: '手指里没有大块肌肉', text: '让手指弯曲的大肌肉在小臂上，靠长长的肌腱，隔着手腕拉动手指。', from: [.55, .1, 1], find: a => [...pieces(a, HAND_BONE), ...pieces(a, FOREARM)] },
  foot: { name: '脚', title: '脚底是一座拱桥', text: '26 块骨头拼成拱形，踩下去会压扁一点，抬脚时再弹回来。', from: [-1, .3, .42], find: a => pieces(a, FOOT) },
  spine: { name: '脊柱', title: '脊柱', text: '从脖子到腰有 24 节，节与节之间垫着软垫。侧面看，它弯成一个 S。', from: [1, .06, .25], find: (a, c) => [...new Set([...c('vertebral column'), ...pieces(a, /intervertebral disk/i)])] },
  skull: { name: '头骨', title: '头骨', text: '成年人的头骨大多像拼图一样锁死了，只有下巴还能动。', from: [.6, .12, 1], find: (a, c) => [...c('skull').filter(i => a.pieces[i].system === 'skeletal' && !/hyoid/i.test(a.pieces[i].name)), ...pieces(a, /tooth$/i)] },
}
export function organPieces(id: OrganId, atlas: Atlas, concepts: readonly Concept[]): number[] { return [...new Set(ORGAN[id].find(atlas, name => concepts.find(c => c.name.toLowerCase() === name)?.pieces ?? []))] }
export { handsAndFeet }
