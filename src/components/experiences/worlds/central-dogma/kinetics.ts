import { HBB_SICKLE_DNA, HBB_WILD_TYPE_DNA, sanitizeDnaSequence } from './codonEngine'

export type StageId = 'kinesin' | 'replication' | 'transcription' | 'translation' | 'mutation'

export type SpeedMode = 'slow' | 'teaching' | 'literature'

export type StageDefinition = {
  id: StageId
  index: number
  titleZh: string
  titleEn: string
  shortZh: string
  shortEn: string
  pdbLabel: string
  kickerZh: string
  kickerEn: string
  summaryZh: string
  summaryEn: string
  rateValueZh: string
  rateValueEn: string
  rateSource: string
  cameraPos: [number, number, number]
  cameraTarget: [number, number, number]
}

export const STAGES: StageDefinition[] = [
  {
    id: 'kinesin',
    index: 0,
    titleZh: '驱动蛋白行走',
    titleEn: 'Kinesin-1 Walking',
    shortZh: '驱动蛋白',
    shortEn: 'Kinesin',
    pdbLabel: 'PDB 3J8Y',
    kickerZh: '第一眼 · 分子马达',
    kickerEn: 'First look · Molecular motor',
    summaryZh: '双足手递手沿 13 原丝微管迈步，每水解 1 分子 ATP 前进 8 nm，拖着囊泡奔向细胞边缘。',
    summaryEn: 'Walks hand-over-hand along a 13-protofilament microtubule, advancing 8 nm per ATP hydrolyzed while hauling a cargo vesicle.',
    rateValueZh: '~800 nm/s · 8 nm/步 · ~100 ATP/s',
    rateValueEn: '~800 nm/s · 8 nm/step · ~100 ATP/s',
    rateSource: 'Svoboda et al. 1993, Nature; Visscher et al. 1999, Nature; Shang et al. 2014, eLife (PDB 3J8Y)',
    cameraPos: [-3.1, 1.55, 11.8],
    cameraTarget: [0.25, 1.25, 0],
  },
  {
    id: 'replication',
    index: 1,
    titleZh: 'DNA 复制叉',
    titleEn: 'Replication Fork',
    shortZh: '复制叉',
    shortEn: 'Fork',
    pdbLabel: 'PDB 7PFO · 1KX5',
    kickerZh: '解旋 · 半保留复制',
    kickerEn: 'Unwinding · Semi-conservative',
    summaryZh: '前导链沿 5′→3′ 连续推进；滞后链反向分段合成冈崎片段，一快一慢同步拷贝双螺旋。',
    summaryEn: 'Leading strand elongates continuously 5′->3′ while the lagging strand loops back to stitch Okazaki fragments.',
    rateValueZh: '真核 ~20–50 bp/s（原核 ~1000 bp/s）',
    rateValueEn: 'Eukaryotic ~20–50 bp/s (E. coli ~1000 bp/s)',
    rateSource: 'Alberts MBOC 6th ed.; Jones et al. 2021, EMBO J. (PDB 7PFO); Davey et al. 2002 (PDB 1KX5)',
    cameraPos: [0.0, 1.8, 12.2],
    cameraTarget: [0.0, 0.0, 0],
  },
  {
    id: 'transcription',
    index: 2,
    titleZh: 'RNA 聚合酶转录',
    titleEn: 'Transcription (Pol II)',
    shortZh: '转录',
    shortEn: 'Transcribe',
    pdbLabel: 'PDB 5FLM',
    kickerZh: 'DNA → mRNA',
    kickerEn: 'DNA -> mRNA',
    summaryZh: 'RNA 聚合酶 II 打开局部转录泡，以 3′→5′ 模板链为蓝本，实时吐出 5′→3′ 单链 mRNA。',
    summaryEn: 'RNA Polymerase II opens a transcription bubble, reading the 3′->5′ template to synthesize 5′->3′ mRNA live.',
    rateValueZh: '~20–50 nt/s（人 Pol II 延伸）',
    rateValueEn: '~20–50 nt/s (human Pol II elongation)',
    rateSource: 'Jonkers & Lis 2015, Nat. Rev. Mol. Cell Biol.; Bernecky et al. 2016, Nature (PDB 5FLM)',
    cameraPos: [0.2, 1.65, 11.4],
    cameraTarget: [-0.2, 0.15, 0],
  },
  {
    id: 'translation',
    index: 3,
    titleZh: '核糖体翻译与折叠',
    titleEn: 'Ribosome Translation',
    shortZh: '翻译',
    shortEn: 'Translate',
    pdbLabel: 'PDB 4V6X',
    kickerZh: 'mRNA → 多肽链',
    kickerEn: 'mRNA -> Polypeptide',
    summaryZh: '人 80S 核糖体按三联密码子逐格接入 tRNA，肽链自出口通道长出并即时折叠成局部构象。',
    summaryEn: 'The human 80S ribosome reads mRNA codon-by-codon, pairing tRNAs as the nascent chain emerges and folds.',
    rateValueZh: '~5–6 aa/s（真核细胞质翻译）',
    rateValueEn: '~5–6 aa/s (eukaryotic cytosolic)',
    rateSource: 'Ingolia et al. 2011, Cell; Anger et al. 2013, Nature (PDB 4V6X)',
    cameraPos: [0.4, 1.75, 11.6],
    cameraTarget: [0.1, 0.45, 0],
  },
  {
    id: 'mutation',
    index: 4,
    titleZh: '单碱基突变对照',
    titleEn: 'Sickle-Cell Mutation',
    shortZh: '突变对照',
    shortEn: 'Mutation',
    pdbLabel: 'PDB 1A3N · 2HBS',
    kickerZh: 'HBB c.20A>T',
    kickerEn: 'HBB c.20A>T',
    summaryZh: '左：正常 HbA（Glu）亲水分散；右：镰状 HbS（Val）疏水斑块暴露，在脱氧状态下粘连聚合为硬纤维。',
    summaryEn: 'Left: soluble HbA (Glu). Right: HbS (Val) exposes a hydrophobic patch, polymerizing into deoxy fibers.',
    rateValueZh: 'GAG → GTG · p.Glu6Val (HGVS p.Glu7Val)',
    rateValueEn: 'GAG -> GTG · p.Glu6Val (HGVS p.Glu7Val)',
    rateSource: 'Ingram 1957, Nature; Tame & Vallone 2000 (1A3N); Harrington et al. 1997 (2HBS)',
    cameraPos: [0.0, 1.15, 12.8],
    cameraTarget: [0.0, 0.0, 0],
  },
]

export const SPEED_MULTIPLIERS: Record<SpeedMode, {
  factor: number
  labelZh: string
  labelEn: string
  noteZh: string
  noteEn: string
}> = {
  slow: {
    factor: 0.35,
    labelZh: '慢放',
    labelEn: 'Slow',
    noteZh: '教学慢放 · 看清每个构象与碱基配对',
    noteEn: 'Slow inspection · clear step & base pairing',
  },
  teaching: {
    factor: 1.0,
    labelZh: '教学',
    labelEn: 'Guided',
    noteZh: '教学节奏 · 理想化连续演示',
    noteEn: 'Teaching pace · idealized continuous playback',
  },
  literature: {
    factor: 4.5,
    labelZh: '高速',
    labelEn: 'Rapid',
    noteZh: '相对高速 · 仍慢于真实热反应速率',
    noteEn: 'Accelerated relative pace (real thermal rates are faster)',
  },
}

export const CLASSROOM_QUESTIONS: Array<{ qZh: string; qEn: string; hintZh: string; hintEn: string }> = [
  {
    qZh: '为什么 DNA 复制时前导链能连续合成，滞后链却必须倒退着一段段合成冈崎片段？',
    qEn: 'Why can the leading strand be built continuously while the lagging strand must assemble Okazaki fragments?',
    hintZh: 'DNA 双链反向平行，而 DNA 聚合酶只能沿 5′→3′ 方向延伸新链。',
    hintEn: 'Strands are antiparallel, and DNA polymerases only add nucleotides in the 5′->3′ direction.',
  },
  {
    qZh: '把 HBB 第 7 位密码子（成熟链第 6 位）GAG 改成 GAA 和改成 GTG，都是只改 1 个碱基，为什么结果截然不同？',
    qEn: 'Changing codon 7 (mature residue 6) from GAG to GAA vs GTG both alter a single nucleotide—why are the outcomes so different?',
    hintZh: 'GAG 与 GAA 都编码亲水谷氨酸（简并性/同义突变）；GTG 改为疏水缬氨酸，诱发血红蛋白聚合成纤维。',
    hintEn: 'GAG and GAA both encode Glu (silent); GTG installs hydrophobic Val, triggering HbS polymerization.',
  },
  {
    qZh: '驱动蛋白每秒能走 ~100 步，动画里画得这么丝滑，真实细胞质里它其实是怎样运动的？',
    qEn: 'Kinesin takes ~100 steps/s. How does its real motion inside cytoplasm differ from this smooth animation?',
    hintZh: '真实细胞极度拥挤，分子不断遭受水分子的随机热碰撞，向前迈步是由 ATP 水解偏置的布朗棘轮。',
    hintEn: 'Crowded cytoplasm bombards proteins with random thermal collisions; ATP hydrolysis biases forward stepping.',
  },
]

export const GUIDE_STEPS: Array<{ stage: StageId; titleZh: string; titleEn: string; bodyZh: string; bodyEn: string; dna?: string }> = [
  {
    stage: 'kinesin',
    titleZh: '先看一台会走路的机器',
    titleEn: 'A machine that walks',
    bodyZh: '这是基于 PDB 3J8Y 的驱动蛋白-1：每水解 1 个 ATP，两只脚交替前迈 8 nm，拖着发光囊泡沿微管前进。',
    bodyEn: 'Kinesin-1 (PDB 3J8Y) alternates two motor heads along a microtubule, taking 8 nm steps per ATP hydrolyzed.',
  },
  {
    stage: 'kinesin',
    titleZh: '加上真实的热颤动',
    titleEn: 'Random thermal jitter',
    bodyZh: '细胞里没有安静的轨道。分子时刻承受水分子热碰撞，动画为了看清步态做了理想化平滑。',
    bodyEn: 'Inside a cell, molecules constantly suffer thermal bombardment; smooth motion here is idealized for clarity.',
  },
  {
    stage: 'replication',
    titleZh: '复制叉：一快一慢两条链',
    titleEn: 'The replication fork',
    bodyZh: 'PDB 7PFO 复制体核心把双螺旋解开。聚合酶只能 5′→3′ 延伸，滞后链必须绕成环、分段反向合成冈崎片段。',
    bodyEn: 'The replisome (PDB 7PFO) unwinds duplex DNA; because synthesis is 5′->3′, the lagging strand loops into Okazaki fragments.',
  },
  {
    stage: 'transcription',
    titleZh: '转录：把模板抄成 mRNA',
    titleEn: 'Live transcription',
    bodyZh: 'RNA 聚合酶 II（PDB 5FLM）打开局部转录泡，按 A-U、G-C 配对吐出你当前编辑的那一段单链 mRNA。',
    bodyEn: 'RNA Pol II (PDB 5FLM) opens a bubble and emits the exact single-stranded mRNA transcribed from your edited DNA.',
  },
  {
    stage: 'translation',
    titleZh: '核糖体：把密码子变成链',
    titleEn: 'Translation & folding',
    bodyZh: '人 80S 核糖体（PDB 4V6X）逐个读取三联密码子，配对 tRNA 送来氨基酸，长出的多肽链随即折叠成形。',
    bodyEn: 'The human 80S ribosome (PDB 4V6X) pairs tRNAs to codons as the nascent polypeptide emerges and folds.',
  },
  {
    stage: 'mutation',
    titleZh: '只改一个字母：镰状细胞',
    titleEn: 'One letter: sickle-cell',
    bodyZh: '把 HBB 第 20 位 A 改成 T（GAG→GTG），谷氨酸变成疏水缬氨酸，脱氧 HbS（2HBS）立即粘连成硬纤维。',
    bodyEn: 'Changing HBB c.20A>T (GAG->GTG) turns Glu into hydrophobic Val, causing deoxy-HbS (2HBS) to polymerize into fibers.',
    dna: HBB_SICKLE_DNA,
  },
]

export type UrlState = {
  stage: StageId
  dna: string
  speed: SpeedMode
  jitter: boolean
}

const VALID_STAGES = new Set<StageId>(['kinesin', 'replication', 'transcription', 'translation', 'mutation'])
const VALID_SPEEDS = new Set<SpeedMode>(['slow', 'teaching', 'literature'])

export function readUrlState(search: string): UrlState {
  const params = new URLSearchParams(search)
  const rawStage = params.get('stage') as StageId | null
  const stage: StageId = rawStage && VALID_STAGES.has(rawStage) ? rawStage : 'kinesin'
  const rawDna = params.get('dna')
  const cleaned = rawDna ? sanitizeDnaSequence(rawDna) : ''
  const dna = cleaned.length >= 6 ? cleaned : HBB_WILD_TYPE_DNA
  const rawSpeed = params.get('speed') as SpeedMode | null
  const speed: SpeedMode = rawSpeed && VALID_SPEEDS.has(rawSpeed) ? rawSpeed : 'teaching'
  const rawJitter = params.get('jitter')
  const jitter = rawJitter === '1' || rawJitter === 'true'
  return { stage, dna, speed, jitter }
}

export function writeUrlState(state: UrlState): string {
  const params = new URLSearchParams()
  if (state.stage !== 'kinesin') params.set('stage', state.stage)
  if (state.dna !== HBB_WILD_TYPE_DNA) params.set('dna', sanitizeDnaSequence(state.dna))
  if (state.speed !== 'teaching') params.set('speed', state.speed)
  if (state.jitter) params.set('jitter', '1')
  const str = params.toString()
  return str ? `?${str}` : ''
}
