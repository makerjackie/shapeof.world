import {
  computeRequiredAccommodationD,
  maxAccommodationForAge,
  simulateEyeOptics,
  type ColorVisionMode,
  type CorrectionMode,
  type EyeLaterality,
  type OpticalInput,
} from './optics'

export type EyeViewMode = 'optics' | 'vision' | 'retina' | 'blindspot'
export type VisionSceneId = 'street' | 'classroom' | 'starfield'

export interface EyeWorldState {
  mode: EyeViewMode
  axialLengthMm: number
  objectDistanceM: number
  accommodationD: number
  autoFocus: boolean
  ageYears: number
  pupilMm: number
  cylinderD: number
  axisDeg: number
  correction: CorrectionMode
  orthokProgress: number
  lasikProgress: number
  showChromatic: boolean
  showCutaway: boolean
  showAnatomyRef: boolean
  visionScene: VisionSceneId
  splitVision: boolean
  colorVision: ColorVisionMode
  blindSpotEye: EyeLaterality
  playing: boolean
}

export const DEFAULT_EYE_STATE: EyeWorldState = {
  mode: 'optics',
  axialLengthMm: 25.4,
  objectDistanceM: Infinity,
  accommodationD: 0,
  autoFocus: false,
  ageYears: 24,
  pupilMm: 5.8,
  cylinderD: 0,
  axisDeg: 180,
  correction: 'none',
  orthokProgress: 1.0,
  lasikProgress: 1.0,
  showChromatic: false,
  showCutaway: true,
  showAnatomyRef: false,
  visionScene: 'street',
  splitVision: true,
  colorVision: 'normal',
  blindSpotEye: 'OD',
  playing: true,
}

export interface EyePreset {
  id: string
  labelZh: string
  labelEn: string
  tagZh: string
  tagEn: string
  patch: Partial<EyeWorldState>
}

export const EYE_PRESETS: EyePreset[] = [
  {
    id: 'emmetropia',
    labelZh: '正视眼',
    labelEn: 'Emmetropia',
    tagZh: '0.00 D',
    tagEn: '0.00 D',
    patch: { axialLengthMm: 24.004, cylinderD: 0, objectDistanceM: Infinity, accommodationD: 0, ageYears: 24, correction: 'none', autoFocus: false },
  },
  {
    id: 'myopia-mod',
    labelZh: '中度近视',
    labelEn: 'Moderate Myopia',
    tagZh: '-3.75 D',
    tagEn: '-3.75 D',
    patch: { axialLengthMm: 25.4, cylinderD: 0, objectDistanceM: Infinity, accommodationD: 0, ageYears: 24, correction: 'none', autoFocus: false },
  },
  {
    id: 'myopia-high',
    labelZh: '高度近视',
    labelEn: 'High Myopia',
    tagZh: '-7.25 D',
    tagEn: '-7.25 D',
    patch: { axialLengthMm: 26.85, cylinderD: 0, objectDistanceM: Infinity, accommodationD: 0, ageYears: 24, correction: 'none', autoFocus: false },
  },
  {
    id: 'hyperopia',
    labelZh: '远视眼',
    labelEn: 'Hyperopia',
    tagZh: '+3.00 D',
    tagEn: '+3.00 D',
    patch: { axialLengthMm: 22.95, cylinderD: 0, objectDistanceM: Infinity, accommodationD: 0, ageYears: 24, correction: 'none', autoFocus: false },
  },
  {
    id: 'presbyopia',
    labelZh: '老花眼',
    labelEn: 'Presbyopia',
    tagZh: '58 岁看近',
    tagEn: 'Age 58 near',
    patch: { axialLengthMm: 24.004, cylinderD: 0, objectDistanceM: 0.30, ageYears: 58, accommodationD: 1.1, correction: 'none', autoFocus: true },
  },
  {
    id: 'astigmatism',
    labelZh: '规则散光',
    labelEn: 'Astigmatism',
    tagZh: '-2.50 D 散光',
    tagEn: '-2.50 D cyl',
    patch: { axialLengthMm: 24.45, cylinderD: -2.5, axisDeg: 180, objectDistanceM: Infinity, accommodationD: 0, ageYears: 24, correction: 'none', autoFocus: false },
  },
]

export interface ClassroomQuestion {
  id: string
  zh: string
  en: string
  hintZh: string
  hintEn: string
}

export const CLASSROOM_QUESTIONS: ClassroomQuestion[] = [
  {
    id: 'q-axial',
    zh: '为什么大多数青少年的近视不是“晶状体坏了”，而是眼球轴向被拉长了？把眼轴从 24.0 mm 拉到 25.0 mm，度数大约变化多少？',
    en: 'Why does most juvenile myopia stem from axial elongation rather than a broken lens? How many diopters shift when axial length increases from 24.0 mm to 25.0 mm?',
    hintZh: '提示：切换至“光学实验室”，比较 24.0 mm 与 25.0 mm 的焦点落点与验光读数。',
    hintEn: 'Hint: Switch to Optics Lab and compare the focal plane and Rx readout between 24.0 mm and 25.0 mm.',
  },
  {
    id: 'q-correction',
    zh: '凹透镜眼镜、角膜塑形镜（OK 镜）和激光手术分别改变了光路中的哪一个环节？哪一种会永久改变角膜前表面曲率？',
    en: 'Which optical stage does each method modify: concave glasses, Ortho-K, and laser surgery? Which permanently reshapes the anterior corneal curvature?',
    hintZh: '提示：在右侧依次切换三种矫正方式，观察第一折射面和角膜曲率半径 R1 的读数变化。',
    hintEn: 'Hint: Toggle each correction in the control rail and watch the first refracting surface and radius R1.',
  },
  {
    id: 'q-blindspot',
    zh: '我们每只眼底都有一块完全没有感光细胞的生理盲点，为什么平时睁眼却看不见一个“黑洞”？',
    en: 'Every eye has a blind spot with zero photoreceptors. Why do we not perceive a dark hole during everyday binocular or even monocular vision?',
    hintZh: '提示：完成“盲点实测”后思考双眼视野重叠与大脑皮层的纹理填补机制。',
    hintEn: 'Hint: Complete the Blind-Spot Test and consider binocular overlap plus cortical filling-in.',
  },
]

export function toOpticalInput(state: EyeWorldState): OpticalInput {
  let accommodationD = state.accommodationD
  if (state.autoFocus) {
    const relaxed = simulateEyeOptics({
      axialLengthMm: state.axialLengthMm,
      objectDistanceM: Infinity,
      accommodationD: 0,
      ageYears: state.ageYears,
      pupilMm: state.pupilMm,
      cylinderD: state.cylinderD,
      axisDeg: state.axisDeg,
      correction: state.correction,
      orthokProgress: state.orthokProgress,
      lasikProgress: state.lasikProgress,
    })
    const required = computeRequiredAccommodationD(state.objectDistanceM, relaxed.summary.ocularRefractionD)
    accommodationD = Math.min(maxAccommodationForAge(state.ageYears), required)
  }

  return {
    axialLengthMm: state.axialLengthMm,
    objectDistanceM: state.objectDistanceM,
    accommodationD,
    ageYears: state.ageYears,
    pupilMm: state.pupilMm,
    cylinderD: state.cylinderD,
    axisDeg: state.axisDeg,
    correction: state.correction,
    orthokProgress: state.orthokProgress,
    lasikProgress: state.lasikProgress,
  }
}

const VALID_MODES = new Set<EyeViewMode>(['optics', 'vision', 'retina', 'blindspot'])
const VALID_CORRECTIONS = new Set<CorrectionMode>(['none', 'glasses', 'orthok', 'lasik'])
const VALID_SCENES = new Set<VisionSceneId>(['street', 'classroom', 'starfield'])
const VALID_COLOR = new Set<ColorVisionMode>(['normal', 'protanopia', 'deuteranopia', 'tritanopia'])

function clampNum(raw: string | null, fallback: number, min: number, max: number): number {
  if (raw === null || raw === '') return fallback
  const n = Number(raw)
  if (!Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, n))
}

export function encodeEyeStateToParams(state: EyeWorldState): URLSearchParams {
  const params = new URLSearchParams()
  params.set('mode', state.mode)
  params.set('L', state.axialLengthMm.toFixed(3))
  params.set('d', Number.isFinite(state.objectDistanceM) ? state.objectDistanceM.toFixed(2) : 'inf')
  params.set('acc', state.accommodationD.toFixed(2))
  if (state.autoFocus) params.set('af', '1')
  params.set('age', String(Math.round(state.ageYears)))
  params.set('pupil', state.pupilMm.toFixed(1))
  if (Math.abs(state.cylinderD) > 0.01) {
    params.set('cyl', state.cylinderD.toFixed(2))
    params.set('ax', String(Math.round(state.axisDeg)))
  }
  if (state.correction !== 'none') params.set('rx', state.correction)
  if (state.showChromatic) params.set('ca', '1')
  if (!state.showCutaway) params.set('cut', '0')
  if (state.visionScene !== 'street') params.set('scene', state.visionScene)
  if (!state.splitVision) params.set('split', '0')
  if (state.colorVision !== 'normal') params.set('cv', state.colorVision)
  if (state.blindSpotEye !== 'OD') params.set('eye', state.blindSpotEye)
  return params
}

export function decodeEyeStateFromParams(search: string, base: EyeWorldState = DEFAULT_EYE_STATE): EyeWorldState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const rawMode = params.get('mode')
  const mode: EyeViewMode = rawMode && VALID_MODES.has(rawMode as EyeViewMode) ? (rawMode as EyeViewMode) : base.mode

  const rawDist = params.get('d')
  let objectDistanceM = base.objectDistanceM
  if (rawDist === 'inf') objectDistanceM = Infinity
  else if (rawDist !== null && rawDist !== '') {
    const num = Number(rawDist)
    if (Number.isFinite(num) && num >= 0.1) objectDistanceM = Math.min(20, num)
  }

  const rawRx = params.get('rx')
  const correction: CorrectionMode =
    rawRx && VALID_CORRECTIONS.has(rawRx as CorrectionMode) ? (rawRx as CorrectionMode) : base.correction

  const rawScene = params.get('scene')
  const visionScene: VisionSceneId =
    rawScene && VALID_SCENES.has(rawScene as VisionSceneId) ? (rawScene as VisionSceneId) : base.visionScene

  const rawCv = params.get('cv')
  const colorVision: ColorVisionMode =
    rawCv && VALID_COLOR.has(rawCv as ColorVisionMode) ? (rawCv as ColorVisionMode) : base.colorVision

  const rawEye = params.get('eye')
  const blindSpotEye: EyeLaterality = rawEye === 'OS' ? 'OS' : rawEye === 'OD' ? 'OD' : base.blindSpotEye

  return {
    ...base,
    mode,
    axialLengthMm: clampNum(params.get('L'), base.axialLengthMm, 19.5, 29.0),
    objectDistanceM,
    accommodationD: clampNum(params.get('acc'), base.accommodationD, 0, 10),
    autoFocus: params.has('af') ? params.get('af') === '1' : base.autoFocus,
    ageYears: clampNum(params.get('age'), base.ageYears, 10, 80),
    pupilMm: clampNum(params.get('pupil'), base.pupilMm, 2.0, 8.0),
    cylinderD: clampNum(params.get('cyl'), base.cylinderD, -5.0, 0),
    axisDeg: clampNum(params.get('ax'), base.axisDeg, 0, 180),
    correction,
    showChromatic: params.has('ca') ? params.get('ca') === '1' : base.showChromatic,
    showCutaway: params.has('cut') ? params.get('cut') !== '0' : base.showCutaway,
    visionScene,
    splitVision: params.has('split') ? params.get('split') !== '0' : base.splitVision,
    colorVision,
    blindSpotEye,
  }
}
