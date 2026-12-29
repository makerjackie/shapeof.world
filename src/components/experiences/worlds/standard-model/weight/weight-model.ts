/**
 * Numbers behind "Where does your weight come from?". Everything is worked out in ../SOURCE.md.
 *
 * Quark masses: PDG 2025 quark summary table, MS-bar scheme at 2 GeV
 * (u = 2.16 ± 0.07 MeV, d = 4.70 ± 0.07 MeV, 90% confidence). Quarks are confined,
 * so these are inferred from lattice QCD and hadron data, not weighed directly.
 * Nucleon and electron masses: CODATA 2022.
 * Δ(1232) width ≈ 117 MeV, neutron mean life 878.4 s: PDG 2024.
 */

export type QuarkFlavour = 'u' | 'd'

export const quarkMassMeV: Record<QuarkFlavour, number> = { u: 2.16, d: 4.70 }
export const protonMassMeV = 938.272
export const neutronMassMeV = 939.565
export const electronMassMeV = 0.511
export const deltaMassMeV = 1232
export const deltaWidthMeV = 117
export const neutronMeanLifeS = 878.4
const hbarMeVs = 6.582e-22

/** The three valence quarks of a proton, in the order they sit in the scene. */
export const protonQuarks: QuarkFlavour[] = ['u', 'u', 'd']

export function quarkSum(quarks: readonly QuarkFlavour[]) {
	return quarks.reduce((sum, q) => sum + quarkMassMeV[q], 0)
}

/** Share of a nucleon's mass carried by its valence quarks' own masses. */
export function quarkShare(quarks: readonly QuarkFlavour[], nucleonMeV: number) {
	return quarkSum(quarks) / nucleonMeV
}

export const protonQuarkShare = quarkShare(protonQuarks, protonMassMeV)
export const neutronQuarkShare = quarkShare(['u', 'd', 'd'], neutronMassMeV)

/** What a body is made of, by mass, in percent, with the protons, neutrons and mass (u) of one atom. OpenStax, Anatomy and Physiology 2e, 2.1. */
const body: readonly (readonly [percent: number, protons: number, neutrons: number, mass: number])[] = [
	[65, 8, 8, 15.999], [18.5, 6, 6, 12.011], [9.5, 1, 0, 1.008], [3.2, 7, 7, 14.007], [1.5, 20, 20, 40.078], [1, 15, 16, 30.974],
	[0.4, 19, 20, 39.098], [0.3, 16, 16, 32.06], [0.2, 11, 12, 22.99], [0.2, 17, 18, 35.45], [0.1, 12, 12, 24.305],
]
const unitMeV = 931.494

/**
 * The share of an ordinary body that is the rest mass of its smallest parts: the three valence quarks of every proton and
 * neutron, and the electrons. All the rest is energy: quarks in motion, the gluon field, and the quantum effect that
 * comes with them. This adds up the parts one by one. It is not what the proton would weigh if quarks had no mass at all;
 * that would still be more than nine tenths (Yang et al. 2018), because quark mass also acts through the sea inside it.
 */
export const partsShare = (() => {
	let parts = 0, all = 0
	for (const [percent, z, n, mass] of body) {
		all += percent
		parts += percent * (z * (quarkSum(protonQuarks) + electronMassMeV) + n * quarkSum(['u', 'd', 'd'])) / (mass * unitMeV)
	}
	return parts / all
})()
export const bodyKg = 60
export const leftoverKg = bodyKg * partsShare

/** Where the mass of a proton comes from, in percent: Yang et al., Phys. Rev. Lett. 121, 212001 (2018), lattice QCD, MS-bar at 2 GeV. */
export const protonMassParts = { quarkEnergy: 32, gluonEnergy: 36, anomaly: 23, quarkMass: 9 } as const

export const electronShareOfAtom = electronMassMeV / (protonMassMeV + electronMassMeV)

/** Mean lifetime from a resonance width, τ = ħ / Γ. */
export function lifetimeFromWidth(widthMeV: number) {
	return hbarMeVs / widthMeV
}

export type Combination = {
	id: 'proton' | 'neutron' | 'delta-plus-plus' | 'delta-minus' | 'incomplete'
	massMeV?: number
	charge: string
	name: [string, string]
	fate: [string, string]
}

/** What three u/d quarks make (ground states only; Δ⁺ and Δ⁰ are excited uud/udd). */
export function combine(quarks: readonly QuarkFlavour[]): Combination {
	if (quarks.length < 3) return { id: 'incomplete', charge: '', name: ['还差几颗', 'Needs three'], fate: ['质子和中子都由三颗夸克组成。', 'Protons and neutrons are made of three quarks.'] }
	const ups = quarks.filter(q => q === 'u').length
	if (ups === 2) return { id: 'proton', massMeV: protonMassMeV, charge: '+1', name: ['质子', 'Proton'], fate: ['稳定：从没有人观测到质子衰变。', 'Stable: no proton decay has ever been observed.'] }
	if (ups === 1) return { id: 'neutron', massMeV: neutronMassMeV, charge: '0', name: ['中子', 'Neutron'], fate: ['单独待着，平均约 ' + Math.round(neutronMeanLifeS / 60) + ' 分钟就衰变成质子；关在原子核里可以一直稳定。', 'Alone, it decays to a proton in about ' + Math.round(neutronMeanLifeS / 60) + ' minutes on average; inside a nucleus it can stay stable.'] }
	const tau = lifetimeFromWidth(deltaWidthMeV)
	const exponent = Math.floor(Math.log10(tau))
	const lifetime = `${(tau / 10 ** exponent).toFixed(1)}×10${superscript(exponent)}`
	return ups === 3
		? { id: 'delta-plus-plus', massMeV: deltaMassMeV, charge: '+2', name: ['Δ⁺⁺ 粒子', 'Δ⁺⁺ particle'], fate: ['拼得出来，但约 ' + lifetime + ' 秒就衰变成质子和 π 介子。', 'It forms, then decays to a proton and a pion in about ' + lifetime + ' s.'] }
		: { id: 'delta-minus', massMeV: deltaMassMeV, charge: '−1', name: ['Δ⁻ 粒子', 'Δ⁻ particle'], fate: ['拼得出来，但约 ' + lifetime + ' 秒就衰变成中子和 π 介子。', 'It forms, then decays to a neutron and a pion in about ' + lifetime + ' s.'] }
}

function superscript(n: number) {
	const digits = '⁰¹²³⁴⁵⁶⁷⁸⁹'
	return (n < 0 ? '⁻' : '') + String(Math.abs(n)).split('').map(d => digits[Number(d)]).join('')
}

export const weightSources = [
	{ label: 'PDG 2025 · Quarks', url: 'https://pdg.lbl.gov/2025/tables/rpp2025-sum-quarks.pdf' },
	{ label: 'Yang et al. 2018 · PRL 121, 212001', url: 'https://doi.org/10.1103/PhysRevLett.121.212001' },
	{ label: 'Walker-Loud 2018 · Physics 11, 118', url: 'https://physics.aps.org/articles/v11/118' },
	{ label: 'Wilczek 2012 · Origins of Mass', url: 'https://arxiv.org/abs/1206.7114' },
	{ label: 'CODATA 2022', url: 'https://physics.nist.gov/cuu/Constants/' },
] as const

export const labSources = [
	weightSources[0],
	{ label: 'PDG 2024 · Δ(1232) listing', url: 'https://pdg.lbl.gov/2024/listings/rpp2024-list-Delta-1232.pdf' },
	{ label: 'PDG 2024 · Neutron listing', url: 'https://pdg.lbl.gov/2024/listings/rpp2024-list-n.pdf' },
] as const
