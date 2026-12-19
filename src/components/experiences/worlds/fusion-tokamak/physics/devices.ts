/**
 * Device parameters for EAST and ITER, and fusion records with their exact scope.
 *
 * Every figure names its source id (resolved in DEVICE_SOURCES and SOURCES.md) and a
 * status: 'checked' = read in the primary source by the C0 research (2026-12-19);
 * 'secondary' = only seen quoted elsewhere; 'to-verify' = conflicting or unconfirmed
 * (待核对). Where official pages disagree, both values are kept and `pick` says which
 * one the world shows. Numbers come from fusion-tokamak-c0.md section 3 unless noted.
 */

export type DeviceSourceId =
  | 'E1'
  | 'E2'
  | 'E3'
  | 'E4'
  | 'E5'
  | 'I1'
  | 'I2'
  | 'I3'
  | 'I4'
  | 'I5'
  | 'I6'
  | 'I7'
  | 'I8'
  | 'I10'
  | 'I11'
  | 'J3'
  | 'W1'
  | 'HH'
  | 'H2'
  | 'N1'

export type DeviceSource = { title: string; url: string; primary: boolean }

export const DEVICE_SOURCES: Record<DeviceSourceId, DeviceSource> = {
  E1: { title: 'ASIPP, EAST device page', url: 'http://www.ipp.cas.cn/dakexuegongcheng/east/', primary: true },
  E2: {
    title: 'J. Li, Y. Wan et al., The Experimental Advanced Superconducting Tokamak, Engineering 7(11):1523-1528 (2021)',
    url: 'https://www.engineering.org.cn/engi/EN/10.1016/j.eng.2021.10.004',
    primary: true,
  },
  E3: { title: 'ASIPP news, EAST 1066 s H-mode (2025-01-20)', url: 'https://ipp.cas.cn/xwdt/ttxw/202501/t20250120_410191.html', primary: true },
  E4: { title: 'HFIPS news, 120 million degrees for 101 s (2021-05-28)', url: 'http://www.hf.cas.cn/xwzx/tpxw/202105/t20210528_6043770.html', primary: true },
  E5: { title: 'HFIPS news, 1056 s long pulse (2021-12-31)', url: 'https://www.hf.cas.cn/xwzx/tpxw/202112/t20211231_6331695.html', primary: true },
  I1: { title: 'ITER, Facts & Figures', url: 'https://www.iter.org/facts-figures', primary: true },
  I2: { title: 'ITER, Magnets', url: 'https://www.iter.org/machine/magnets', primary: true },
  I3: { title: 'ITER, Vacuum Vessel', url: 'https://www.iter.org/machine/vacuum-vessel', primary: true },
  I4: { title: 'ITER, Divertor', url: 'https://www.iter.org/machine/divertor', primary: true },
  I5: { title: 'ITER, External heating systems', url: 'https://www.iter.org/machine/supporting-systems/external-heating-systems', primary: true },
  I6: { title: 'ITER, The tokamak (components)', url: 'https://www.iter.org/components?id=0', primary: true },
  I7: {
    title: 'S. Orlandi (ITER Organization), Polimi talk, 2022-03-29',
    url: 'https://www.nuclearenergy.polimi.it/wp-content/uploads/2022/04/POLIMI-University-@ITER.pdf',
    primary: true,
  },
  I8: {
    title: 'ITER, 2024 baseline press conference summary',
    url: 'https://www.iter.org/sites/default/files/media/2024-07/baseline_press_conference_summary_july-2024_b.pdf',
    primary: true,
  },
  I10: {
    title: 'ITER Newsline 2025-02-24, inside an operating tokamak',
    url: 'https://www.iter.org/node/20687/have-you-ever-wondered-what-its-inside-operating-tokamak',
    primary: true,
  },
  I11: {
    title: 'ITER Newsline 2020-01-13, 20 MW into 1 gram of plasma',
    url: 'https://www.iter.org/node/20687/how-pump-20-mw-power-1-gram-plasma',
    primary: true,
  },
  J3: { title: 'IPP, JET energy record (2024-02-08)', url: 'https://www.ipp.mpg.de/5405892/jet_rekord_2024', primary: true },
  W1: {
    title: 'CEA press release, WEST world record (2026-12-11)',
    url: 'https://www.cea.fr/english/Pages/News/nuclear-fusion-CEA-WEST-tokamak-sets-new-world-record.aspx',
    primary: true,
  },
  HH: { title: 'Jiemian news 2026-12-11, reporting an Energy Singularity company statement', url: 'https://www.jiemian.com/article/15439390.html', primary: false },
  H2: {
    title: 'CNNC 2025-03-28 via NNSA/Xinhua, HL-3 ion and electron temperatures',
    url: 'https://nnsa.mee.gov.cn/ztzl/haqshmhsh/haqrdmyyt/202510/202510/t20251020_1130373.html',
    primary: true,
  },
  N1: { title: 'LLNL, Achieving fusion ignition', url: 'https://lmf.llnl.gov/science/achieving-fusion-ignition', primary: true },
}

export type FigureStatus = 'checked' | 'secondary' | 'to-verify'

export type Figure = {
  /** A single value, or a [low, high] range as published. */
  value: number | readonly [number, number]
  unit: string
  source: ReadonlyArray<DeviceSourceId>
  status: FigureStatus
  note?: string
}

/** Single value for a figure: the published value, or the middle of a published range. */
export function figureValue(figure: Figure): number {
  return typeof figure.value === 'number' ? figure.value : 0.5 * (figure.value[0] + figure.value[1])
}

export const EAST = {
  name: 'EAST',
  operator: 'Institute of Plasma Physics, Hefei Institutes of Physical Science, CAS',
  majorRadius: { value: [1.8, 1.9], unit: 'm', source: ['E2'], status: 'checked' },
  minorRadius: { value: [0.4, 0.45], unit: 'm', source: ['E2'], status: 'checked' },
  toroidalField: {
    value: 3.5,
    unit: 'T',
    source: ['E1', 'E2'],
    status: 'checked',
    note: 'E2 also gives up to 4 T at the plasma centre for the TF system.',
  },
  plasmaCurrent: { value: 1e6, unit: 'A', source: ['E1', 'E2'], status: 'checked' },
  toroidalFieldCoils: { value: 16, unit: 'D-shaped NbTi coils', source: ['E2'], status: 'checked' },
  poloidalFieldCoils: {
    value: 6,
    unit: 'NbTi coils',
    source: ['E2'],
    status: 'to-verify',
    note: 'E1 says 12 superconducting poloidal-field magnets; 6 PF + 6 CS modules would make 12 (inference).',
  },
  centralSolenoidModules: { value: 6, unit: 'NbTi modules', source: ['E2'], status: 'checked' },
  heatingTotal: { value: 34e6, unit: 'W', source: ['E2'], status: 'checked' },
  heating: {
    icrf: { value: 12e6, unit: 'W', source: ['E2'], status: 'checked', note: '20-70 MHz' },
    nbi: { value: 8e6, unit: 'W', source: ['E2'], status: 'checked', note: '50-80 keV' },
    ecrh: { value: 4e6, unit: 'W', source: ['E2'], status: 'checked', note: '140 GHz, four 1 MW gyrotrons' },
    lhcd: { value: 10e6, unit: 'W', source: ['E2'], status: 'checked', note: '4 MW at 2.45 GHz plus 6 MW at 4.6 GHz' },
  },
  ecrhFrequency: { value: 140e9, unit: 'Hz', source: ['E2'], status: 'checked' },
  icrfBand: { value: [20e6, 70e6], unit: 'Hz', source: ['E2'], status: 'checked' },
  firstPlasma: {
    value: 2006,
    unit: 'year',
    source: ['E2'],
    status: 'to-verify',
    note: 'E2 says October 2006; other sources say September. Not checked.',
  },
} as const satisfies Record<string, unknown>

export const ITER = {
  name: 'ITER',
  majorRadius: { value: 6.2, unit: 'm', source: ['I6', 'I7'], status: 'checked' },
  minorRadius: { value: 2.0, unit: 'm', source: ['I7'], status: 'checked' },
  toroidalField: { value: 5.3, unit: 'T', source: ['I7'], status: 'checked', note: 'At R = 6.2 m.' },
  plasmaCurrent: { value: 15e6, unit: 'A', source: ['I2', 'I7'], status: 'checked' },
  toroidalFieldCoils: {
    value: 18,
    unit: 'D-shaped Nb3Sn coils',
    source: ['I2'],
    status: 'checked',
    note: '41 GJ stored, 11.8 T peak; 9 x 17 m; mass 330 t on the Magnets page but 310 t on Facts & Figures (to-verify).',
  },
  poloidalFieldCoils: { value: 6, unit: 'ring coils', source: ['I2'], status: 'checked', note: 'Up to 24 m across and 400 t; 4 GJ, 6 T.' },
  centralSolenoidModules: { value: 6, unit: 'Nb3Sn modules', source: ['I2'], status: 'checked', note: '13 T, 6.4 GJ, 13 m tall, 1000 t.' },
  correctionCoils: { value: 18, unit: 'superconducting coils', source: ['I2'], status: 'checked' },
  plasmaVolume: {
    value: 840,
    unit: 'm^3',
    source: ['I3', 'I6'],
    status: 'to-verify',
    note: 'Pick 840 m^3 (Vacuum Vessel and Components pages); Facts & Figures says 830, the 2022 talk about 837.',
  },
  vacuumVesselVolume: {
    value: 1400,
    unit: 'm^3',
    source: ['I3'],
    status: 'to-verify',
    note: 'The 2022 talk (I7) says about 1330 m^3.',
  },
  divertorCassettes: { value: 54, unit: 'cassettes, about 10 t each, tungsten armour', source: ['I4'], status: 'checked' },
  divertorHeatFlux: { value: 10e6, unit: 'W/m^2', source: ['I4'], status: 'checked', note: 'Steady state; 20 MW/m^2 in slow transients.' },
  heating: {
    nbi: { value: 33e6, unit: 'W', source: ['I5'], status: 'checked', note: 'Two 16.5 MW injectors, 1 MeV deuterium (negative ions).' },
    ecrh: { value: 40e6, unit: 'W', source: ['I5'], status: 'checked', note: '170 GHz; 40 MW in the first stage of the new baseline, later 67 MW.' },
    icrh: { value: 10e6, unit: 'W', source: ['I5'], status: 'checked', note: '40-55 MHz; 10 MW first, later 20 MW.' },
  },
  ecrhFrequency: { value: 170e9, unit: 'Hz', source: ['I5'], status: 'checked' },
  icrhBand: { value: [40e6, 55e6], unit: 'Hz', source: ['I5'], status: 'checked' },
  fusionPower: { value: 500e6, unit: 'W', source: ['I1'], status: 'checked', note: 'For 400 to 600 s.' },
  gain: { value: 10, unit: 'Q (fusion power / external heating power), at least', source: ['I1'], status: 'checked' },
  targetTemperature: {
    value: 1.5e8,
    unit: 'degC',
    source: ['I1'],
    status: 'secondary',
    note: 'ITER says 150 million degC, ten times the Sun core (15 million degC); the page does not say ions or electrons.',
  },
  plasmaMass: { value: 1e-3, unit: 'kg', source: ['I11'], status: 'checked', note: '"1 gram of plasma" in the ITER Newsline title.' },
  ionSpeeds: { value: [1e5, 2e6], unit: 'm/s', source: ['I10'], status: 'checked' },
  electronSpeeds: { value: [1e7, 1e8], unit: 'm/s', source: ['I10'], status: 'checked' },
  schedule: {
    value: [2034, 2039],
    unit: 'year',
    source: ['I8'],
    status: 'checked',
    note: '2034 start of research operation, 2035 deuterium-deuterium, 2036 full magnetic energy, 2039 deuterium-tritium.',
  },
} as const satisfies Record<string, unknown>

export type FusionRecord = {
  id: string
  device: string
  /** What exactly is being measured: the scope (口径). */
  metricZh: string
  metricEn: string
  value: number
  unit: string
  date: string
  source: ReadonlyArray<DeviceSourceId>
  status: FigureStatus
  /** Temperature of whom, power, company claim and similar caveats. */
  noteZh: string
  noteEn: string
}

/** Records with their scope. Never write "the longest" without the metric. */
export const RECORDS: ReadonlyArray<FusionRecord> = [
  {
    id: 'east-h-mode-1066s',
    device: 'EAST',
    metricZh: '高约束模（H 模）持续时间',
    metricEn: 'Duration of a high-confinement (H-mode) plasma',
    value: 1066,
    unit: 's',
    date: '2025-01-20',
    source: ['E3'],
    status: 'checked',
    noteZh: '官方稿写“亿度千秒”，没有说明是电子温度还是离子温度。',
    noteEn: 'The announcement says about 100 million degrees for over 1,000 s without saying electron or ion temperature.',
  },
  {
    id: 'east-long-pulse-1056s',
    device: 'EAST',
    metricZh: '长脉冲放电持续时间',
    metricEn: 'Duration of a long-pulse discharge',
    value: 1056,
    unit: 's',
    date: '2021-12-30',
    source: ['E5'],
    status: 'checked',
    noteZh: '电子温度近 7000 万度，注入能量 1.73 GJ。',
    noteEn: 'Electron temperature close to 70 million degrees; 1.73 GJ injected.',
  },
  {
    id: 'east-120m-101s',
    device: 'EAST',
    metricZh: '1.2 亿度维持时间',
    metricEn: 'Time held at 120 million degrees',
    value: 101,
    unit: 's',
    date: '2021-05-28',
    source: ['E4'],
    status: 'checked',
    noteZh: '同日 1.6 亿度 20 秒。官方稿没有说明是电子温度还是离子温度。',
    noteEn: 'Also 160 million degrees for 20 s that day. The announcement does not say electron or ion temperature.',
  },
  {
    id: 'west-2322s',
    device: 'WEST',
    metricZh: '单次放电注入的等离子体能量',
    metricEn: 'Plasma energy injected in a single discharge',
    value: 4.6e9,
    unit: 'J',
    date: '2026-12-10',
    source: ['W1'],
    status: 'checked',
    noteZh: '放电 2322 秒，加热 2 MW，芯部约 4000 万度（新闻稿没有说明是电子还是离子温度，待核对），氘等离子体。',
    noteEn:
      'A 2,322 s discharge with 2 MW of heating, about 40 million degrees in the core (the release does not say electrons or ions; to verify), deuterium.',
  },
  {
    id: 'hh70-19835s',
    device: 'HH70 (Energy Singularity)',
    metricZh: '等离子体持续时间（公司宣称）',
    metricEn: 'Plasma duration (company claim)',
    value: 19835,
    unit: 's',
    date: '2026-12-11',
    source: ['HH'],
    status: 'secondary',
    noteZh: '公司公告经新闻转述；等离子体电流只有约 1.87 万安（二手）。',
    noteEn: 'Company statement reported by the press; plasma current only about 18.7 kA (secondary).',
  },
  {
    id: 'jet-69mj',
    device: 'JET',
    metricZh: '单次放电的聚变能量',
    metricEn: 'Fusion energy in a single discharge',
    value: 69e6,
    unit: 'J',
    date: '2023-10-03',
    source: ['J3'],
    status: 'checked',
    noteZh: '维持 5.2 秒，用了 0.2 毫克燃料，脉冲 #104522。',
    noteEn: 'Over 5.2 s from 0.2 mg of fuel, pulse #104522.',
  },
  {
    id: 'jet-q-0.67',
    device: 'JET',
    metricZh: '托卡马克的聚变增益 Q（聚变功率 / 外加热功率）',
    metricEn: 'Tokamak fusion gain Q (fusion power / external heating power)',
    value: 0.67,
    unit: '',
    date: '1997',
    source: ['I1', 'J3'],
    status: 'checked',
    noteZh: '16 MW 聚变功率对 24 MW 加热。这是 Q_sci，不是发电的净增益。ITER 页写“1990 年代”，年份 1997 取自 IPP 图注。',
    noteEn:
      '16 MW of fusion power for 24 MW of heating. This is Q_sci, not a net gain in electricity. ITER says the 1990s; the year 1997 is from the IPP caption.',
  },
  {
    id: 'hl3-double-100m',
    device: 'HL-3',
    metricZh: '离子温度和电子温度',
    metricEn: 'Ion and electron temperatures',
    value: 1.17e8,
    unit: 'degC (ion)',
    date: '2025-03-28',
    source: ['H2'],
    status: 'checked',
    noteZh: '离子 1.17 亿度、电子 1.6 亿度，是两件事。中核集团核工业西南物理研究院。',
    noteEn: 'Ions at 117 million and electrons at 160 million degrees: two different numbers. Southwestern Institute of Physics, CNNC.',
  },
  {
    id: 'nif-ignition',
    device: 'NIF (laser fusion, not a tokamak)',
    metricZh: '激光聚变的靶增益',
    metricEn: 'Target gain in laser fusion',
    value: 4.13,
    unit: '',
    date: '2025-04-07',
    source: ['N1'],
    status: 'checked',
    noteZh: '首次点火是 2022-12-05：2.05 MJ 激光进，3.15 MJ 出。靶增益不等于发电。',
    noteEn: 'First ignition on 2022-12-05: 2.05 MJ of laser light in, 3.15 MJ out. Target gain is not electricity.',
  },
]
