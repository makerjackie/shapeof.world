/**
 * Physical constants in SI units.
 *
 * Exact values come from the 2019 SI definitions (e, c, k_B). Particle masses and
 * mu_0 are CODATA 2022 recommended values, NIST Reference on Constants, Units and
 * Uncertainty: https://physics.nist.gov/cuu/Constants/ (listed in SOURCES.md).
 *
 * This file is plain TypeScript with no imports so the whole physics core can run
 * directly under Node (type stripping) for experiments and benchmarks.
 */

/** Elementary charge, C (exact). */
export const ELEMENTARY_CHARGE = 1.602176634e-19
/** Speed of light in vacuum, m/s (exact). */
export const SPEED_OF_LIGHT = 299_792_458
/** Boltzmann constant, J/K (exact). */
export const BOLTZMANN = 1.380649e-23
/** Vacuum magnetic permeability mu_0, N/A^2 (CODATA 2022; no longer exact since 2019). */
export const VACUUM_PERMEABILITY = 1.25663706127e-6

/** Atomic mass constant (1 u), kg (CODATA 2022). */
export const ATOMIC_MASS_UNIT = 1.66053906892e-27
/** Electron mass, kg (CODATA 2022). */
export const ELECTRON_MASS = 9.1093837139e-31
/** Proton mass, kg (CODATA 2022). */
export const PROTON_MASS = 1.67262192595e-27
/** Deuteron mass, kg (CODATA 2022). */
export const DEUTERON_MASS = 3.3435837768e-27
/** Triton mass, kg (CODATA 2022). */
export const TRITON_MASS = 5.0073567512e-27
/** Alpha particle (helium-4 nucleus) mass, kg (CODATA 2022). */
export const ALPHA_MASS = 6.644657345e-27

/** One electronvolt in joules. */
export const EV = ELEMENTARY_CHARGE
/** One kiloelectronvolt in joules. */
export const KEV = 1e3 * ELEMENTARY_CHARGE
/** One megaelectronvolt in joules. */
export const MEV = 1e6 * ELEMENTARY_CHARGE
