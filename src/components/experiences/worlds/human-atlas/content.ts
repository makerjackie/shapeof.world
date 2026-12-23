import type { Atlas, Piece, Point, Who } from './atlas-file'
import type { StageId } from './shapes'

export const LAYERS: Record<StageId, { tab: string; title: string; text: string; next: string }> = {
  skin: { tab: '皮肤', title: '从外面看，只有一层', text: '皮肤是人体最大的器官，摊开有 1.5 到 2 平方米。它挡住外面，也留住水分。', next: '脱掉皮肤' },
  muscle: { tab: '肌肉', title: '下面是一束束肌肉', text: '肌肉只会拉，不会推。所以它们结对干活：一边收紧，另一边就放松。', next: '脱掉肌肉' },
  vessels: { tab: '血管', title: '只剩血管，也看得出是个人', text: '红的是动脉，把血送出去；蓝的是静脉，把血收回来。安静的时候，心脏一分钟送出约 5 升，差不多是全身的血。', next: '看看内脏' },
  organs: { tab: '内脏', title: '要紧的，大多收在躯干里', text: '心、肺、肝、胃肠、肾，一件挨一件。两个人的内脏，差别主要在最下面的生殖器官。', next: '最后一层' },
  bones: { tab: '骨骼', title: '最后剩下骨架', text: '成年人一般有 206 块骨头。猜一猜，哪里的骨头最多？', next: '点亮答案' },
}
export const ANSWER = { title: '一半以上，在手和脚里', text: '两只手 54 块，两只脚 52 块，加起来 106 块。要抓、要捏、要踩稳，就得拆成许多小块。', next: '全部拆开看' }

/** Names written beside a body: which piece, and what to call it. The two bodies share the words between them. */
export type Label = { find: RegExp; text: string }
export const NAMES: Record<StageId, Record<Who, Label[]>> = {
  skin: { her: [], him: [] },
  muscle: {
    her: [{ find: /^right deltoid|acromial part of right deltoid/i, text: '三角肌' }, { find: /^right lobes of the mammary gland/i, text: '乳腺' }, { find: /^right external oblique/i, text: '腹外斜肌' }, { find: /^right rectus femoris/i, text: '股直肌' }, { find: /^right tibialis anterior/i, text: '胫骨前肌' }],
    him: [{ find: /sternocostal part of left pectoralis major/i, text: '胸大肌' }, { find: /short head of left biceps brachii/i, text: '肱二头肌' }, { find: /^left sartorius/i, text: '缝匠肌' }, { find: /^left vastus lateralis/i, text: '股外侧肌' }],
  },
  vessels: {
    her: [{ find: /^precentral gyrus|^superior frontal gyrus/i, text: '脑' }, { find: /^right common carotid artery/i, text: '颈总动脉' }, { find: /^right brachial artery/i, text: '肱动脉' }, { find: /^abdominal aorta/i, text: '腹主动脉' }, { find: /^right femoral artery/i, text: '股动脉' }],
    him: [{ find: /^left internal jugular vein/i, text: '颈内静脉' }, { find: /^wall of ventricle|^left ventricle of heart/i, text: '心脏' }, { find: /^inferior vena cava/i, text: '下腔静脉' }, { find: /^left femoral vein/i, text: '股静脉' }, { find: /^left great saphenous vein/i, text: '大隐静脉' }],
  },
  organs: {
    her: [{ find: /^right anterior segment of upper lobe/i, text: '肺' }, { find: /^right anteroinferior segment of liver|^hepatovenous segment V$/i, text: '肝' }, { find: /^ascending colon/i, text: '大肠' }, { find: /^right ovary/i, text: '卵巢' }, { find: /^(fundus|body|anterior wall) of uterus/i, text: '子宫' }],
    him: [{ find: /^wall of ventricle|^left ventricle/i, text: '心脏' }, { find: /^stomach$/i, text: '胃' }, { find: /^spleen$/i, text: '脾' }, { find: /^urinary bladder$|^dome of bladder|^body and base of bladder/i, text: '膀胱' }, { find: /^left testis/i, text: '睾丸' }],
  },
  bones: {
    her: [{ find: /^skull without/i, text: '头骨' }, { find: /^right clavicle/i, text: '锁骨' }, { find: /^right humerus/i, text: '肱骨' }, { find: /^right hip bone|^right ilium/i, text: '髋骨' }, { find: /^right femur/i, text: '股骨' }],
    him: [{ find: /^mandible/i, text: '下颌骨' }, { find: /body of sternum|^sternum/i, text: '胸骨' }, { find: /^left seventh rib/i, text: '肋骨' }, { find: /^left patella/i, text: '髌骨' }, { find: /^left tibia$/i, text: '胫骨' }],
  },
}

export const WAYS = [{ id: 'y', label: '横着切' }, { id: 'z', label: '从正面切' }, { id: 'x', label: '从侧面切' }] as const
/** What a level cut meets on its way down, by share of the body height. */
export const LEVELS: readonly { above: number; title: string; text: string; her: Label[]; him: Label[] }[] = [
  { above: .925, title: '头：脑几乎塞满头骨', text: '外面一圈薄薄的是头骨，里面全是脑。', her: [{ find: /^skull without/i, text: '头骨' }], him: [{ find: /gyrus|white matter|lobule/i, text: '脑' }] },
  { above: .865, title: '脸：骨头里有许多空腔', text: '鼻腔、口腔都在这一段，后面是连着脊髓的脑干。', her: [{ find: /maxilla|mandible/i, text: '颌骨' }, { find: /tongue/i, text: '舌' }], him: [{ find: /cerebell(?!.*artery)/i, text: '小脑' }, { find: /medulla|pons|spinal cord/i, text: '脑干' }] },
  { above: .82, title: '脖子：气道在前，脊柱在后', text: '两边红红蓝蓝的，是通往头部的大血管。', her: [{ find: /trachea|cricoid|thyroid cartilage/i, text: '喉和气管' }, { find: /internal jugular vein/i, text: '颈内静脉' }], him: [{ find: /vertebra$/i, text: '颈椎' }, { find: /common carotid artery/i, text: '颈总动脉' }] },
  { above: .7, title: '胸：两片肺夹着心脏', text: '心脏稍稍偏向左边。他们面对着你，所以他们的左边在你的右手边。', her: [{ find: /segment.*(lung|lobe)/i, text: '肺' }, { find: /vertebra$/i, text: '胸椎' }, { find: /humerus$/i, text: '肱骨' }], him: [{ find: /ventricle|atrium/i, text: '心脏' }, { find: /thoracic aorta|ascending aorta|arch of aorta/i, text: '主动脉' }, { find: /pectoralis major/i, text: '胸大肌' }] },
  { above: .615, title: '上腹：最大的一块是肝', text: '肝在他们自己的右边，胃和脾在左边，肾贴着后背。', her: [{ find: /segment of liver|lobe of liver/i, text: '肝' }, { find: /vertebra$/i, text: '脊柱' }, { find: /renal cortex/i, text: '肾' }], him: [{ find: /^stomach/i, text: '胃' }, { find: /spleen$/i, text: '脾' }, { find: /abdominal aorta/i, text: '腹主动脉' }] },
  { above: .535, title: '肚子：盘着的都是肠', text: '前面是肠，后面正中是腰椎，几条大肌肉守在腰椎两边。', her: [{ find: /ileum|jejunum/i, text: '小肠' }, { find: /vertebra$/i, text: '腰椎' }], him: [{ find: /ascending colon|descending colon|transverse colon/i, text: '大肠' }, { find: /psoas/i, text: '腰大肌' }, { find: /erector|longissimus|iliocostalis|multifidus/i, text: '竖脊肌' }] },
  { above: .455, title: '骨盆：骨头围成一个盆', text: '膀胱在最前面，直肠在最后面。女性中间还有子宫。', her: [{ find: /^(?!.*ligament).*of uterus/i, text: '子宫' }, { find: /hip bone/i, text: '髋骨' }, { find: / bladder$/i, text: '膀胱' }], him: [{ find: /gluteus maximus/i, text: '臀大肌' }, { find: /rectum/i, text: '直肠' }, { find: /femur/i, text: '股骨' }] },
  { above: .285, title: '大腿：一根骨头，一圈肌肉', text: '正中是股骨，全身最长的一根骨头。血管走在内侧。', her: [{ find: /femur$/i, text: '股骨' }, { find: /femoral artery/i, text: '股动脉' }], him: [{ find: /left vastus lateralis/i, text: '股外侧肌' }, { find: /left semimembranosus|left semitendinosus|left biceps femoris/i, text: '腘绳肌' }] },
  { above: .05, title: '小腿：换成两根骨头', text: '粗的是胫骨，承重靠它；细的是腓骨。肌肉多半在后面。', her: [{ find: /tibia$/i, text: '胫骨' }, { find: /fibula$/i, text: '腓骨' }], him: [{ find: /left.*gastrocnemius|left soleus/i, text: '小腿三头肌' }, { find: /left tibialis anterior/i, text: '胫骨前肌' }] },
  { above: -1, title: '脚：一排小骨头', text: '切到这里，只剩脚背上的小骨头了。', her: [{ find: /calcaneus|talus|cuneiform|cuboid/i, text: '脚骨' }], him: [] },
]
export const SECTION: Record<'z' | 'x', { title: string; text: string }> = {
  z: { title: '从正面剖开', text: '拖动滑杆，刀从前往后走。先碰到胸骨和肠，最后才是脊柱。' },
  x: { title: '从侧面剖开', text: '刀走到正中间时，能看见脑、脊柱和骨盆排成一列，脊柱弯成一个 S。' },
}

export const ORGANS = ['heart', 'brain', 'eye', 'lungs', 'liver', 'gut', 'kidneys', 'womb', 'breast', 'placenta', 'testis', 'pelvis', 'hand', 'foot', 'spine', 'skull', 'node'] as const
export type OrganId = typeof ORGANS[number]
export type SourceId = 'hra-f' | 'hra-m' | 'bp3d' | 'bones' | 'mixed-spine' | 'mixed-man'
export type Organ = {
  name: string; title: string; text: string; from: Point
  /** The knife: which side it takes away, how far it may go (share of the size along that way), and what it leaves whole. */
  cut?: { normal: Point; from?: number; to: number; spare?: RegExp; start?: number }
  /** Pieces that can be made see-through. */
  clear?: RegExp
  /** Names beside it. */
  labels: Label[]
  /** What to frame; everything if left out. */
  frame?: RegExp
  /** How much more than that. */
  room?: number
  source: SourceId
  life?: 'heart' | 'lungs'
}
export const ORGAN: Record<OrganId, Organ> = {
  heart: { name: '心脏', title: '左边的墙，厚得多', text: '和拳头差不多大。两边每次送出的血一样多，但左边要送到全身，右边只送到旁边的肺，所以左边的肌肉厚得多。', from: [.15, .8, .6], cut: { normal: [.203, .961, .187], to: .56, start: .98, spare: /valve|papillary/i }, labels: [{ find: /^left ventricle/i, text: '左心室' }, { find: /^right ventricle/i, text: '右心室' }, { find: /^left atrium/i, text: '左心房' }, { find: /^right atrium/i, text: '右心房' }, { find: /^interventricular/i, text: '室间隔' }, { find: /^mitral valve/i, text: '二尖瓣' }, { find: /^arch of aorta/i, text: '主动脉' }, { find: /^pulmonary trunk/i, text: '肺动脉' }], frame: /ventricle|atrium|arch of aorta|pulmonary trunk/i, source: 'hra-f', life: 'heart' },
  brain: { name: '大脑', title: '一大张皮，折起来塞进头骨', text: '最外面那层皮要是摊平，约有 0.2 平方米，三张 A4 纸那么大。颜色只是分区用的，真的脑没有这么花。剖开看，每一块都有名字。', from: [.95, .3, .5], cut: { normal: [1, 0, 0], to: .5, start: 0 }, clear: /gyrus|gyri|lobule|operculum|pole|cuneus|planum|cortex|insula|cerebellum|white matter|piriform|pons/i, labels: [{ find: /^middle frontal gyrus|^superior frontal gyrus/i, text: '额叶' }, { find: /^supramarginal gyrus|^superior parietal lobule|^precuneus/i, text: '顶叶' }, { find: /^middle temporal gyrus|^fusiform gyrus, temporal|^temporal pole/i, text: '颞叶' }, { find: /^inferior occipital gyrus|^cuneus/i, text: '枕叶' }, { find: /^hemisphere of cerebellum|^vermis/i, text: '小脑' }, { find: /^corpus callosum/i, text: '胼胝体' }, { find: /^thalamus|^mediodorsal/i, text: '丘脑' }, { find: /^body of hippocampus/i, text: '海马' }, { find: /^basilar part of pons/i, text: '脑桥' }], source: 'hra-f' },
  eye: { name: '眼睛', title: '光从前面进来，落在后面的膜上', text: '角膜和晶状体一起把光聚到视网膜。神经离开眼睛的那一点感不到光，每只眼都有这样一个盲点。眼球靠六条小肌肉转动。', from: [.9, .25, .5], cut: { normal: [1, 0, 0], to: .5, start: 1, spare: /rect|oblique|nerve|artery|vein/i }, clear: /cornea/i, labels: [{ find: /cornea/i, text: '角膜' }, { find: /iris/i, text: '虹膜' }, { find: /^left lens$/i, text: '晶状体' }, { find: /vitreous/i, text: '玻璃体' }, { find: / retina$/i, text: '视网膜' }, { find: /optic disc/i, text: '盲点' }, { find: /optic nerve/i, text: '视神经' }, { find: /superior rectus/i, text: '上直肌' }], frame: /sclera|cornea/i, room: 1.55, source: 'hra-f' },
  lungs: { name: '肺', title: '右边三叶，左边两叶', text: '左肺少一叶，还凹进去一块，是给心脏让的地方。安静时一口气约半升。肺自己不会动，是下面的膈肌往下拉，气才进来。', from: [.15, .08, 1], cut: { normal: [0, 0, 1], to: .6, start: 0, spare: /trachea|bronch|carina|cartilage|pulmonary/i }, clear: /segment/i, labels: [{ find: /^trachea$/i, text: '气管' }, { find: /^right main bronchus/i, text: '右主支气管' }, { find: /^right anterior segment of upper/i, text: '右肺上叶' }, { find: /^right medial segment of middle/i, text: '右肺中叶' }, { find: /^right anterior basal segment/i, text: '右肺下叶' }, { find: /^left anterior segment of upper/i, text: '左肺上叶' }, { find: /^left anterior basal segment/i, text: '左肺下叶' }], source: 'hra-f', life: 'lungs' },
  liver: { name: '肝和胰', title: '人体最大的腺体', text: '肝约 1.4 公斤，一天做出约 1 升胆汁。胆汁存在绿色的胆囊里，吃饭时和胰液一起流进十二指肠。', from: [-.2, .06, 1], cut: { normal: [0, 0, 1], to: .7, start: 0, spare: /vein|artery|duct|gallbladder|pancreas|duoden/i }, clear: /segment|lobe of liver/i, labels: [{ find: /segment of liver$/i, text: '肝' }, { find: /^gallbladder/i, text: '胆囊' }, { find: /^common bile duct/i, text: '胆总管' }, { find: /^hepatic portal vein/i, text: '肝门静脉' }, { find: /^body of pancreas/i, text: '胰' }, { find: /^descending part of duodenum/i, text: '十二指肠' }], source: 'hra-f' },
  gut: { name: '胃肠', title: '小肠活着时，约 3 米长', text: '绕来绕去，全叠在肚子里。胃空着的时候只有拳头大，撑开了最多能装 4 升。大肠像一个框，围在小肠外面。', from: [.22, .06, 1], clear: /ileum|jejunum/i, labels: [{ find: /^esophagus/i, text: '食管' }, { find: /^stomach/i, text: '胃' }, { find: /^duodenum/i, text: '十二指肠' }, { find: /^middle part of jejunum/i, text: '小肠' }, { find: /^transverse colon/i, text: '横结肠' }, { find: /^ascending colon/i, text: '升结肠' }, { find: /^appendix/i, text: '阑尾' }, { find: /^rectum/i, text: '直肠' }], frame: /stomach|colon|rectum|ileum|esophagus/i, room: .92, source: 'bp3d' },
  kidneys: { name: '肾', title: '一天过滤 150 升以上', text: '两个肾分走心脏送出血液的约四分之一。滤出来的液体约 99% 又收回去，只留下一两升尿，从肾盂流进输尿管。', from: [.25, .1, 1], cut: { normal: [0, 0, 1], to: .56, start: .92, spare: /calyx|pelvis|ureter|artery|vein/i }, labels: [{ find: /cortex/i, text: '皮质' }, { find: /pyramid/i, text: '肾锥体' }, { find: /columns/i, text: '肾柱' }, { find: /major calyx/i, text: '肾盏' }, { find: /renal pelvis/i, text: '肾盂' }, { find: /renal artery/i, text: '肾动脉' }, { find: /renal vein/i, text: '肾静脉' }], frame: /cortex/i, source: 'hra-f' },
  womb: { name: '子宫卵巢', title: '没怀孕时，只有 7 厘米长', text: '子宫宽约 5 厘米，墙是厚厚的肌肉。两边的卵巢像杏仁那么大，一般每个月放出一个卵子，顺着输卵管走向子宫。', from: [.72, .2, .7], cut: { normal: [1, 0, 0], to: .447, start: 0 }, labels: [{ find: /^(fundus|body|anterior wall) of uterus/i, text: '子宫' }, { find: /^cervix/i, text: '子宫颈' }, { find: /^vagina/i, text: '阴道' }, { find: /ampulla of uterine tube$/i, text: '输卵管' }, { find: /^(left|right) ovary$/i, text: '卵巢' }, { find: /^right fimbriae/i, text: '输卵管伞' }, { find: /^right uterine artery/i, text: '子宫动脉' }], frame: /^(body|fundus|cervix|anterior|posterior).* uterus|vagina|ovary$|tube$/i, source: 'hra-f' },
  breast: { name: '乳房', title: '里面是乳腺，外面裹着脂肪', text: '粉色的是乳腺，奶水从这里出来，经过 15 到 20 根细管通到乳头。乳房大小看的是脂肪多少，和奶水多少没有关系。', from: [.55, .12, 1], cut: { normal: [.6, 0, .8], to: .75, start: .8, spare: /lobes|duct|sinus|ligament|nipple|areol/i }, clear: /fatty/i, labels: [{ find: /fatty/i, text: '脂肪' }, { find: /lobes/i, text: '乳腺' }, { find: /milk ducts/i, text: '输乳管' }, { find: /nipple/i, text: '乳头' }, { find: /areola$/i, text: '乳晕' }, { find: /suspensory/i, text: '悬韧带' }], source: 'hra-f' },
  placenta: { name: '胎盘', title: '两个人的血，靠得很近却不相混', text: '怀孕时才长出来。氧气和养分隔着薄膜从妈妈传给胎儿，两个人的血从不直接混在一起。脐带里，送氧的那根反而是静脉。', from: [.75, .3, .8], cut: { normal: [1, 0, 0], to: .62, start: .5, spare: /umbilical|vessels/i }, labels: [{ find: /^basal/i, text: '贴着子宫的一面' }, { find: /^chorionic/i, text: '绒毛膜板' }, { find: /^amnion/i, text: '羊膜' }, { find: /^umbilical cord/i, text: '脐带' }, { find: /^umbilical vein/i, text: '脐静脉' }, { find: /^umbilical artery/i, text: '脐动脉' }, { find: /^blood vessels/i, text: '胎盘血管' }], source: 'hra-f' },
  testis: { name: '睾丸前列腺', title: '精子要走一段很长的路', text: '睾丸要比身体凉 2 到 4 度才好做精子，所以放在外面。精子先花约 12 天走完附睾，那是一根约 6 米长、盘起来的细管，再沿输精管绕过膀胱。', from: [.85, .16, .6], cut: { normal: [1, 0, 0], to: .52, start: 0, spare: /testis|epididymis|deferent|vesicle/i }, labels: [{ find: /^left testis/i, text: '睾丸' }, { find: /^left epididymis/i, text: '附睾' }, { find: /^left deferent/i, text: '输精管' }, { find: /^left seminal vesicle/i, text: '精囊' }, { find: /^left peripheral zone/i, text: '前列腺' }, { find: /^urinary bladder/i, text: '膀胱' }, { find: /^corpus cavernosum/i, text: '阴茎海绵体' }, { find: /^urethra/i, text: '尿道' }], source: 'mixed-man' },
  pelvis: { name: '骨盆对比', title: '左边是女性，右边是男性', text: '女性的骨盆更宽、更浅，中间的洞更圆，生孩子时要从这里通过。前面骨头底下的夹角也更大：女性一般超过 80 度，男性不到 70 度。', from: [0, .22, 1], labels: [{ find: /^sacrum and coccyx \(man\)/i, text: '骶骨' }, { find: /^right hip bone \(woman\)/i, text: '女性髋骨' }, { find: /^left hip bone \(man\)/i, text: '男性髋骨' }], source: 'bones' },
  hand: { name: '手', title: '手指里没有大块肌肉', text: '让手指弯曲的大肌肉在小臂上，靠长长的肌腱，隔着手腕拉动手指。', from: [.55, .1, 1], clear: /flexor|extensor|abductor/i, labels: [{ find: /^distal phalanx of left middle/i, text: '指骨' }, { find: /^left second metacarpal/i, text: '掌骨' }, { find: /^left capitate/i, text: '腕骨' }, { find: /^left radius/i, text: '桡骨' }, { find: /^left ulna/i, text: '尺骨' }, { find: /^left flexor digitorum superficialis/i, text: '指浅屈肌' }, { find: /^left extensor digitorum$/i, text: '指伸肌' }], source: 'bp3d' },
  foot: { name: '脚', title: '脚底是一座拱桥', text: '一只脚有 26 块骨头。脚趾后面的 12 块拼成拱形，踩下去会压扁一点，抬脚时再弹回来。', from: [-1, .3, .42], labels: [{ find: /^left calcaneus/i, text: '跟骨' }, { find: /^left talus/i, text: '距骨' }, { find: /^navicular/i, text: '足舟骨' }, { find: /^left first metatarsal/i, text: '第一跖骨' }, { find: /^distal phalanx of left big toe/i, text: '趾骨' }], source: 'bp3d' },
  spine: { name: '脊柱', title: '她比多数人多一节腰椎', text: '一般人从脖子到腰有 24 节，她有 25 节：腰椎多了一节，这是正常的差别。节与节之间垫着软垫，黄色的脊髓从中间穿过。', from: [1, .06, .25], cut: { normal: [1, 0, 0], to: .5, start: 0, spare: /cord/i }, labels: [{ find: /^atlas/i, text: '寰椎' }, { find: /^seventh cervical vertebra/i, text: '第七颈椎' }, { find: /^sixth thoracic vertebra/i, text: '第六胸椎' }, { find: /^sixth lumbar vertebra/i, text: '第六腰椎' }, { find: /^sacrum/i, text: '骶骨和尾骨' }, { find: /^intervertebral disk of third lumbar/i, text: '椎间盘' }, { find: /^tenth thoracic segment|^ninth thoracic segment/i, text: '脊髓' }], source: 'mixed-spine' },
  skull: { name: '头骨', title: '像拼图一样锁在一起', text: '成年人的头骨大多已经咬合锁死，弯弯曲曲的缝就是拼口。整个头骨里，只有下巴还能动。', from: [.75, .14, .85], cut: { normal: [1, 0, 0], to: .5, start: 0 }, labels: [{ find: /^frontal bone/i, text: '额骨' }, { find: /^left parietal/i, text: '顶骨' }, { find: /^left temporal/i, text: '颞骨' }, { find: /^occipital/i, text: '枕骨' }, { find: /^sphenoid/i, text: '蝶骨' }, { find: /^left zygomatic/i, text: '颧骨' }, { find: /^left maxilla/i, text: '上颌骨' }, { find: /^mandible/i, text: '下颌骨' }], source: 'bp3d' },
  node: { name: '淋巴结', title: '全身有五六百个小哨所', text: '这一个只有 2 厘米长。淋巴液从细管流进来，在里面被免疫细胞检查一遍，再流出去。感染的时候，它会肿起来。', from: [.35, .3, 1], cut: { normal: [0, 0, 1], to: .56, start: .9, spare: /lymphatic vessel/i }, labels: [{ find: /^capsule/i, text: '被膜' }, { find: /^lymphoid follicles/i, text: '淋巴小结' }, { find: /^paracortex/i, text: '副皮质区' }, { find: /^medulla/i, text: '髓质' }, { find: /^incoming/i, text: '输入淋巴管' }, { find: /^outgoing/i, text: '输出淋巴管' }, { find: /^blood/i, text: '血管' }], source: 'hra-f' },
}
/** All pieces with such a name, the largest first. */
export const find = (atlas: Pick<Atlas, 'pieces'>, re: RegExp): Piece[] => atlas.pieces.filter(p => re.test(p.name)).sort((a, b) => b.size - a.size)
/** Written under every close-up: whose shape this is. */
export const CREDIT: Record<SourceId, string> = {
  'hra-f': '模型：人类参考图谱 HRA，女性', 'hra-m': '模型：人类参考图谱 HRA，男性', bp3d: '模型：BodyParts3D，成年男性', bones: '模型：两位遗体捐献者的 CT，BoneHub', 'mixed-spine': '模型：骨头来自 BoneHub 的 CT，脊髓和椎间盘来自 HRA', 'mixed-man': '模型：BodyParts3D；前列腺内部来自 HRA',
}
