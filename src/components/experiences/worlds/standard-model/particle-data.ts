// Standard Model factual dataset, cross-checked against PDG and CERN public pages.
// Masses are displayed in natural units for each particle; see catalog sources.

export type ParticleId =
	| 'u' | 'd' | 'c' | 's' | 't' | 'b'
	| 'e' | 'mu' | 'tau' | 've' | 'vmu' | 'vtau'
	| 'gamma' | 'gluon' | 'w' | 'z' | 'higgs'

export type ParticleFamily = 'quark' | 'lepton' | 'gauge' | 'scalar'

export type SceneKind =
	| 'proton'        // u d — three-quark dance inside a proton, pull interaction
	| 'meson'         // c s b — quark–antiquark pair, pull interaction
	| 'top-decay'     // t — appears and decays before it can bind
	| 'atom'          // e — electron cloud in hydrogen
	| 'cosmic'        // mu — cosmic-ray muon reaching the ground
	| 'tau-shower'    // tau — the shortest-lived lepton
	| 'oscillation'   // ve vmu vtau — flavour morphing in flight
	| 'photon-wave'   // gamma — light as the electromagnetic messenger
	| 'flux-tube'     // gluon — colour exchange between quarks
	| 'beta-decay'    // w — neutron beta decay through a virtual W
	| 'z-exchange'    // z — the neutral current
	| 'higgs-field'   // higgs — mass from a crowded field

export interface Particle {
	id: ParticleId
	symbol: string
	name: string
	nameEn: string
	family: ParticleFamily
	/** 1–3 for matter particles, 0 for bosons. */
	generation: 1 | 2 | 3 | 0
	role: string
	roleEn: string
	massLabel: string
	massLabelEn: string
	charge: string
	spin: string
	/** Year of experimental discovery (or of the quark-model confirmation for u d s). */
	year: number
	scene: SceneKind
	col: number
	row: number
	rowSpan?: number
}

export const familyInfo: Record<ParticleFamily, { label: string; labelEn: string; color: string }> = {
	quark: { label: '夸克', labelEn: 'Quarks', color: '#b0703c' },
	lepton: { label: '轻子', labelEn: 'Leptons', color: '#4e8970' },
	gauge: { label: '规范玻色子', labelEn: 'Gauge bosons', color: '#4a81b0' },
	scalar: { label: '标量玻色子', labelEn: 'Scalar boson', color: '#ad8439' },
}

export const particles: Particle[] = [
	{ id: 'u', symbol: 'u', name: '上夸克', nameEn: 'Up quark', family: 'quark', generation: 1, role: '上型夸克', roleEn: 'Up-type quark', massLabel: '≈ 2.16 MeV', massLabelEn: '≈ 2.16 MeV', charge: '+2/3', spin: '1/2', year: 1968, scene: 'proton', col: 2, row: 1 },
	{ id: 'd', symbol: 'd', name: '下夸克', nameEn: 'Down quark', family: 'quark', generation: 1, role: '下型夸克', roleEn: 'Down-type quark', massLabel: '≈ 4.70 MeV', massLabelEn: '≈ 4.70 MeV', charge: '−1/3', spin: '1/2', year: 1968, scene: 'proton', col: 2, row: 2 },
	{ id: 'c', symbol: 'c', name: '粲夸克', nameEn: 'Charm quark', family: 'quark', generation: 2, role: '上型夸克', roleEn: 'Up-type quark', massLabel: '≈ 1.27 GeV', massLabelEn: '≈ 1.27 GeV', charge: '+2/3', spin: '1/2', year: 1974, scene: 'meson', col: 3, row: 1 },
	{ id: 's', symbol: 's', name: '奇夸克', nameEn: 'Strange quark', family: 'quark', generation: 2, role: '下型夸克', roleEn: 'Down-type quark', massLabel: '≈ 93.5 MeV', massLabelEn: '≈ 93.5 MeV', charge: '−1/3', spin: '1/2', year: 1968, scene: 'meson', col: 3, row: 2 },
	{ id: 't', symbol: 't', name: '顶夸克', nameEn: 'Top quark', family: 'quark', generation: 3, role: '上型夸克', roleEn: 'Up-type quark', massLabel: '≈ 172.6 GeV', massLabelEn: '≈ 172.6 GeV', charge: '+2/3', spin: '1/2', year: 1995, scene: 'top-decay', col: 4, row: 1 },
	{ id: 'b', symbol: 'b', name: '底夸克', nameEn: 'Bottom quark', family: 'quark', generation: 3, role: '下型夸克', roleEn: 'Down-type quark', massLabel: '≈ 4.18 GeV', massLabelEn: '≈ 4.18 GeV', charge: '−1/3', spin: '1/2', year: 1977, scene: 'meson', col: 4, row: 2 },
	{ id: 'e', symbol: 'e', name: '电子', nameEn: 'Electron', family: 'lepton', generation: 1, role: '带电轻子', roleEn: 'Charged lepton', massLabel: '0.511 MeV', massLabelEn: '0.511 MeV', charge: '−1', spin: '1/2', year: 1897, scene: 'atom', col: 2, row: 3 },
	{ id: 'mu', symbol: 'μ', name: 'μ 子', nameEn: 'Muon', family: 'lepton', generation: 2, role: '带电轻子', roleEn: 'Charged lepton', massLabel: '105.66 MeV', massLabelEn: '105.66 MeV', charge: '−1', spin: '1/2', year: 1936, scene: 'cosmic', col: 3, row: 3 },
	{ id: 'tau', symbol: 'τ', name: 'τ 子', nameEn: 'Tau', family: 'lepton', generation: 3, role: '带电轻子', roleEn: 'Charged lepton', massLabel: '1776.9 MeV', massLabelEn: '1776.9 MeV', charge: '−1', spin: '1/2', year: 1975, scene: 'tau-shower', col: 4, row: 3 },
	{ id: 've', symbol: 'νe', name: '电子中微子', nameEn: 'Electron neutrino', family: 'lepton', generation: 1, role: '中微子', roleEn: 'Neutrino', massLabel: '味态，非单一质量', massLabelEn: 'Flavour state; no single mass', charge: '0', spin: '1/2', year: 1956, scene: 'oscillation', col: 2, row: 4 },
	{ id: 'vmu', symbol: 'νμ', name: 'μ 中微子', nameEn: 'Muon neutrino', family: 'lepton', generation: 2, role: '中微子', roleEn: 'Neutrino', massLabel: '味态，非单一质量', massLabelEn: 'Flavour state; no single mass', charge: '0', spin: '1/2', year: 1962, scene: 'oscillation', col: 3, row: 4 },
	{ id: 'vtau', symbol: 'ντ', name: 'τ 中微子', nameEn: 'Tau neutrino', family: 'lepton', generation: 3, role: '中微子', roleEn: 'Neutrino', massLabel: '味态，非单一质量', massLabelEn: 'Flavour state; no single mass', charge: '0', spin: '1/2', year: 2000, scene: 'oscillation', col: 4, row: 4 },
	{ id: 'gamma', symbol: 'γ', name: '光子', nameEn: 'Photon', family: 'gauge', generation: 0, role: '电磁力的载体', roleEn: 'Carrier of electromagnetism', massLabel: '0', massLabelEn: '0', charge: '0', spin: '1', year: 1923, scene: 'photon-wave', col: 5, row: 1 },
	{ id: 'gluon', symbol: 'g', name: '胶子', nameEn: 'Gluon', family: 'gauge', generation: 0, role: '强力的载体', roleEn: 'Carrier of the strong force', massLabel: '0', massLabelEn: '0', charge: '0', spin: '1', year: 1979, scene: 'flux-tube', col: 5, row: 2 },
	{ id: 'w', symbol: 'W', name: 'W 玻色子', nameEn: 'W boson', family: 'gauge', generation: 0, role: '弱力的载体（带电）', roleEn: 'Charged weak carrier', massLabel: '≈ 80.4 GeV', massLabelEn: '≈ 80.4 GeV', charge: '±1', spin: '1', year: 1983, scene: 'beta-decay', col: 5, row: 3 },
	{ id: 'z', symbol: 'Z', name: 'Z 玻色子', nameEn: 'Z boson', family: 'gauge', generation: 0, role: '弱力的载体（中性）', roleEn: 'Neutral weak carrier', massLabel: '≈ 91.19 GeV', massLabelEn: '≈ 91.19 GeV', charge: '0', spin: '1', year: 1983, scene: 'z-exchange', col: 5, row: 4 },
	{ id: 'higgs', symbol: 'H', name: '希格斯玻色子', nameEn: 'Higgs boson', family: 'scalar', generation: 0, role: '希格斯场的激发', roleEn: 'Excitation of the Higgs field', massLabel: '≈ 125.2 GeV', massLabelEn: '≈ 125.2 GeV', charge: '0', spin: '0', year: 2012, scene: 'higgs-field', col: 6, row: 1, rowSpan: 4 },
]

export const particleIds = particles.map(p => p.id)

export function particleBySymbol(symbol: string): Particle | undefined {
	return particles.find(p => p.symbol === symbol)
}

export function particleIndex(id: ParticleId): number {
	return particles.findIndex(p => p.id === id)
}
