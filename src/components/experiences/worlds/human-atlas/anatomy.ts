export type SystemId =
  | 'skeletal'
  | 'muscular'
  | 'arterial'
  | 'venous'
  | 'nervous'
  | 'digestive'
  | 'respiratory'
  | 'urinary'
  | 'reproductive'
  | 'lymphatic'
  | 'endocrine'
  | 'integumentary'
  | 'connective'
  | 'sensory'
  | 'cardiac'
  | 'breast'
  | 'clothing'

export type SystemInfo = {
  id: SystemId
  color: string
}

export const SYSTEMS: ReadonlyArray<SystemInfo> = [
  {id: 'skeletal', color: '#e2d9ba'},
  {id: 'muscular', color: '#a85b50'},
  {id: 'cardiac', color: '#b96760'},
  {id: 'sensory', color: '#b0c8ce'},
  {id: 'arterial', color: '#c05245'},
  {id: 'venous', color: '#527c9f'},
  {id: 'nervous', color: '#d8b565'},
  {id: 'respiratory', color: '#b98991'},
  {id: 'digestive', color: '#b8916b'},
  {id: 'urinary', color: '#b47961'},
  {id: 'lymphatic', color: '#879f7c'},
  {id: 'endocrine', color: '#c5a09a'},
  {id: 'reproductive', color: '#c98083'},
  {id: 'breast', color: '#d9a08c'},
  {id: 'integumentary', color: '#ba9b7d'},
  {id: 'connective', color: '#aec3bb'},
]

export const FEATURED_CONCEPT_NAMES = [
  'heart',
  'brain',
  'liver',
  'stomach',
  'spleen',
  'pancreas',
  'urinary bladder',
  'trachea',
  'Uterus',
  'Breast',
  'Prostate',
] as const

export const STRUCTURE_NOTES: Record<string, string> = {
  heart: '胸腔里的肌性泵。右侧把血送进肺，左侧把血送进全身循环。',
  liver: '膈肌右侧下方的大器官。处理吸收来的养分，制造胆汁，并合成许多血浆蛋白。',
  brain: '神经系统的中枢。不同区域分工处理感知、运动、记忆、语言和内脏调节。',
  stomach: '食管与小肠之间的肌性囊。把食物与酸、酶混合后再送入十二指肠。',
  spleen: '左上腹的淋巴器官。过滤血液、清除衰老血细胞，并参与免疫反应。',
  pancreas: '同时有消化和内分泌功能。向小肠输送消化酶，并向血液释放胰岛素和胰高血糖素。',
  'urinary bladder': '骨盆里的肌性储袋。肾脏形成的尿液经输尿管到达这里。',
  trachea: '连接喉与支气管的主气道。软骨环让它在呼吸时保持开放。',
  ovary: '像杏仁那么大。里面存着卵子，一般每个月放出一个，也制造雌激素和孕激素。',
  uterus: '没怀孕时约 7 厘米长、5 厘米宽，墙是厚厚的肌肉。怀孕时，胎儿在这里长大。',
  'uterine tube': '从子宫通向卵巢的细管。卵子顺着它走向子宫，精子和卵子通常在中途相遇。',
  breast: '里面是制造奶水的乳腺，外面裹着脂肪。乳房大小看的是脂肪多少，和奶水多少没有关系。',
  'body of uterus': '子宫的主要部分，墙是厚厚的肌肉。怀孕时，胎儿在这里长大。',
  'fundus of uterus': '子宫最上面圆圆的部分，比两边输卵管的入口还高一点。',
  'cervix of uterus': '子宫下端收窄的一段，伸进阴道。生孩子时会张开。',
  vagina: '约 10 厘米长、有弹性的肌肉管道，通向子宫，也是孩子出生时经过的路。',
  'ampulla of uterine tube': '输卵管最宽的一段。精子和卵子通常在这里相遇。',
  'fimbriae of uterine tube': '像手指一样张开的边，把卵巢放出的卵子扫进输卵管。',
  testis: '约 4 到 5 厘米长。制造精子和睾酮。比身体凉 2 到 4 度时，造精子才顺利。',
  epididymis: '一根约 6 米长、盘得很紧的细管。精子平均花 12 天走完，边走边成熟。',
  prostate: '核桃大小，在膀胱正下方，围着尿道。它分泌精液的一部分。',
  'corpus cavernosum of penis': '像海绵一样的组织。充血时变硬，就是勃起。',
  'glans penis': '阴茎最前端，尿道在这里开口。神经末梢很多。',
  'lobes of the mammary gland': '制造奶水的腺体。成年女性都有，怀孕后才开始大量工作。',
  diaphragm: '分隔胸腔和腹腔的阔肌。收缩时胸腔容积增大，空气被吸入肺。',
}

/** The note for one structure; left and right share theirs. */
export const noteFor = (name: string): string | undefined => STRUCTURE_NOTES[name.toLowerCase().replace(/^(left|right) /, '')]
export function structureNote(name: string, system: SystemId): string | undefined {
  return noteFor(name) ?? SYSTEM_NOTES[system]
}

export const SYSTEM_NOTES: Record<SystemId, string> = {
  skeletal: '骨骼构成身体的支架，保护器官，并给肌肉提供附着点。骨内组织还储存矿物质、制造血细胞。',
  muscular: '骨骼肌通过牵拉附着点产生运动。它们与肌腱一起活动关节、维持姿势，并产热。',
  cardiac: '心脏是有四个腔的肌性泵。瓣膜引导血液单向流过肺循环和体循环。',
  sensory: '这些结构参与视觉、听觉和平衡等特殊感觉，把刺激交给神经系统处理。',
  arterial: '动脉把血液从心脏送向组织；在肺循环里，则把血送向肺。',
  venous: '静脉把血液送回心脏。浅、深两套网络收集组织回流；肺静脉把含氧血从肺带回。',
  nervous: '脑、脊髓和周围神经传递并处理信号，支持感觉、运动、协调和自主调节。',
  respiratory: '气道把空气送到肺，氧气和二氧化碳在此与血液交换。呼吸靠呼吸肌改变胸腔压力。',
  digestive: '消化道分解食物、吸收养分和水，并把残渣向前推进。附属器官提供胆汁和消化酶。',
  urinary: '肾脏过滤血液，调节体液、电解质和酸碱平衡。尿液经输尿管到膀胱，再经尿道排出。',
  lymphatic: '淋巴管把多余组织液送回循环。淋巴结等淋巴器官参与免疫监视。',
  endocrine: '内分泌器官把激素释放进血液，协调代谢、生长、应激和生殖。',
  reproductive: '生殖器官让人能够生育，也制造性激素。卵巢和睾丸样子不同，在胎儿早期却是从同一群细胞长出来的。',
  breast: '乳腺在怀孕后制造奶水，细管把奶水送到乳头。脂肪裹在外面，决定乳房的大小。',
  clothing: '这是本页自己画的，不属于人体。',
  integumentary: '体表提供外轮廓参照。皮肤构成屏障，并参与感觉和体温调节。',
  connective: '软骨、韧带和其他结缔组织支撑、连接并分隔结构，稳定关节并分散载荷。',
}

export const SYSTEM_LABELS: Record<SystemId, string> = {
  skeletal: '骨骼',
  muscular: '肌肉',
  cardiac: '心脏',
  sensory: '感觉器官',
  arterial: '动脉',
  venous: '静脉',
  nervous: '神经系统',
  respiratory: '呼吸',
  digestive: '消化',
  urinary: '泌尿',
  lymphatic: '淋巴',
  endocrine: '内分泌',
  reproductive: '生殖',
  breast: '乳房',
  clothing: '衣服',
  integumentary: '体表',
  connective: '结缔组织',
}
