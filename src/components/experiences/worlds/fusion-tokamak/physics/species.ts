/**
 * Particle species and the conversions between energy, speed and temperature.
 *
 * Masses are CODATA 2022 (see constants.ts). Ions are bare nuclei unless the id
 * says otherwise: "proton" is H+, "deuteron" is D+, "triton" is T+, "alpha" is He2+.
 */
import {
  ALPHA_MASS,
  ATOMIC_MASS_UNIT,
  BOLTZMANN,
  DEUTERON_MASS,
  ELECTRON_MASS,
  ELEMENTARY_CHARGE,
  PROTON_MASS,
  SPEED_OF_LIGHT,
  TRITON_MASS,
} from './constants.ts'

export type Species = {
  id: string
  /** Display symbol, e.g. "D⁺". */
  symbol: string
  /** Rest mass, kg. */
  mass: number
  /** Charge number Z: +1 for a proton, +2 for an alpha particle, -1 for an electron. */
  chargeNumber: number
  /** Signed charge, C. */
  charge: number
}

export function makeSpecies(id: string, symbol: string, mass: number, chargeNumber: number): Species {
  return { id, symbol, mass, chargeNumber, charge: chargeNumber * ELEMENTARY_CHARGE }
}

export const ELECTRON = makeSpecies('electron', 'e⁻', ELECTRON_MASS, -1)
export const PROTON = makeSpecies('proton', 'p⁺', PROTON_MASS, 1)
export const DEUTERON = makeSpecies('deuteron', 'D⁺', DEUTERON_MASS, 1)
export const TRITON = makeSpecies('triton', 'T⁺', TRITON_MASS, 1)
export const ALPHA = makeSpecies('alpha', 'α', ALPHA_MASS, 2)

/** Singly ionised helium-4 (alpha + one electron; the 24.6 eV binding energy is ignored, 4e-9 of the mass). */
export const HELIUM4_ION = makeSpecies('helium-4-ion', '⁴He⁺', ALPHA_MASS + ELECTRON_MASS, 1)
/**
 * Singly ionised neon isotopes, Aston's first isotope pair (textbook 选必二 1.4).
 * Atomic masses 19.9924401762 u and 21.991385114 u (NIST Atomic Weights and Isotopic
 * Compositions), minus one electron.
 */
export const NEON20_ION = makeSpecies('neon-20-ion', '²⁰Ne⁺', 19.9924401762 * ATOMIC_MASS_UNIT - ELECTRON_MASS, 1)
export const NEON22_ION = makeSpecies('neon-22-ion', '²²Ne⁺', 21.991385114 * ATOMIC_MASS_UNIT - ELECTRON_MASS, 1)

export const SPECIES = {
  electron: ELECTRON,
  proton: PROTON,
  deuteron: DEUTERON,
  triton: TRITON,
  alpha: ALPHA,
} as const

export type SpeciesId = keyof typeof SPECIES
export const SPECIES_IDS = Object.keys(SPECIES) as Array<SpeciesId>

/** Charge-to-mass ratio q/m, C/kg (signed). */
export function chargeToMass(species: Species): number {
  return species.charge / species.mass
}

/** Rest energy m c^2, J. */
export function restEnergy(species: Species): number {
  return species.mass * SPEED_OF_LIGHT * SPEED_OF_LIGHT
}

/** Lorentz factor for a speed in m/s. */
export function lorentzFactor(speed: number): number {
  const beta = speed / SPEED_OF_LIGHT
  return 1 / Math.sqrt(1 - beta * beta)
}

/** Lorentz factor for a kinetic energy in J. */
export function lorentzFactorFromEnergy(species: Species, kineticEnergy: number): number {
  return 1 + kineticEnergy / restEnergy(species)
}

/**
 * Speed from kinetic energy (J). Non-relativistic by default (v = sqrt(2E/m)), the
 * textbook formula; pass `relativistic` for v = c sqrt(1 - 1/gamma^2).
 */
export function speedFromEnergy(species: Species, kineticEnergy: number, relativistic = false): number {
  if (!relativistic) return Math.sqrt((2 * kineticEnergy) / species.mass)
  const gamma = lorentzFactorFromEnergy(species, kineticEnergy)
  return SPEED_OF_LIGHT * Math.sqrt(1 - 1 / (gamma * gamma))
}

/** Kinetic energy (J) from speed (m/s). Non-relativistic by default. */
export function energyFromSpeed(species: Species, speed: number, relativistic = false): number {
  if (!relativistic) return 0.5 * species.mass * speed * speed
  return (lorentzFactor(speed) - 1) * restEnergy(species)
}

/** Temperature in kelvin that corresponds to k_B T = energy (energy in eV). */
export function kelvinFromElectronvolts(electronvolts: number): number {
  return (electronvolts * ELEMENTARY_CHARGE) / BOLTZMANN
}

/** k_B T in eV for a temperature in kelvin. */
export function electronvoltsFromKelvin(kelvin: number): number {
  return (kelvin * BOLTZMANN) / ELEMENTARY_CHARGE
}
