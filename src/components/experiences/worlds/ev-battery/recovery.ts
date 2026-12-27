/** A microscope on the downhill drive. No winter range or fast-charge
 * parameters are substituted for the braking car's battery. */
import { HILL, summarizeDescent, type DriveFrame } from '~/lib/drive-compare'
import { generatorForceN, recoveryFactors } from '~/lib/drive-compare/vehicle'

export const LOW_C = -20, HIGH_C = 40
export type Axis = 'soc' | 'temp'
type Sample = {
  startSoc: number
  startC: number
  /** Sampled at peak mechanical braking demand, not peak charging current. */
  peak: DriveFrame
  limits: ReturnType<typeof recoveryLimits>
  /** Chemical energy recovered over the entire input. */
  recoveredWh: number
}
export type Recovery = {
  axis: Axis
  input: readonly number[]
  selected: Sample
  reference: Sample
}

/** Mechanical power at the wheels, before conversion losses. This is an
 * upper bound. A light brake request can fall below either ceiling. */
function recoveryLimits({ soc, packC, car }:DriveFrame) {
  const factors = recoveryFactors(soc,packC,car.motorC)
  const charge = factors.charge, temperature = factors.temperature*factors.thermal
  const motorKW = generatorForceN(car.speed)*car.speed/1000
  return { charge, temperature, motorKW, ceilingKW:motorKW*charge*temperature }
}

/** If one factor is already zero then raising the other cannot restore any
 * current. A reduced ceiling alone is not a cut to an actual brake request. */
export function limitingCondition({ peak, limits:{charge,temperature} }:Sample) {
  if (!peak.limited) return null
  if (temperature===0 && charge>0) return 'temp'
  if (charge===0 && temperature>0) return 'soc'
  if (charge<1 && temperature<1) return 'both'
  return charge<1 ? 'soc' : 'temp'
}

/** Re-run only the changed sample during a drag. The comparison never
 * changes both conditions. Snap to the slider grid, including on arrival. */
export function compareRecovery(input: readonly number[], soc: number = HILL.soc,
  packC: number = HILL.packC, axis: Axis = 'soc', previous?: Recovery): Recovery {
  const measure = (startSoc: number, startC: number): Sample => {
    if (previous?.input === input) {
      for (const sample of [previous.selected, previous.reference]) {
        if (sample.startSoc === startSoc && sample.startC === startC) return sample
      }
    }
    // Never build an array of frames for a slider move. Neither the
    // animation loop nor the audio engine re-integrates this drive.
    const { peak, last } = summarizeDescent(input, { soc:startSoc, packC:startC })
    return { startSoc, startC, peak, limits:recoveryLimits(peak), recoveredWh:last.recoveredWh }
  }
  const level = Number.isFinite(soc) ? Math.round(Math.max(0, Math.min(1, soc))*100)/100 : HILL.soc
  const temp = Number.isFinite(packC) ? Math.round(Math.max(LOW_C, Math.min(HIGH_C, packC))) : HILL.packC
  const selected = measure(level, temp)
  const reference = axis === 'temp'
    ? measure(level, temp === HILL.packC ? -10 : HILL.packC)
    : measure(level === HILL.soc ? HILL.near : HILL.soc, temp)
  return { input, axis, selected, reference }
}

export function adjustRecovery(from: Recovery, axis: Axis, value: number): Recovery {
  const { input, selected } = from
  return axis === 'temp'
    ? compareRecovery(input, selected.startSoc, value, axis, from)
    : compareRecovery(input, value, selected.startC, axis, from)
}

/** The external wire shows only current charging the battery. At zero
 * recovery the pack may still be supplying the car's accessories. */
export function incomingAmps({ currentA }: DriveFrame) {
  return Math.max(0, -currentA)
}

/** In the no-regen case an accessory may draw from the pack. Deduct that
 * draw and its ohmic loss before assigning expenses to wheel braking. */
export function otherWheelKW({ conversionKW, auxKW, car }: DriveFrame) {
  return Math.max(0, conversionKW + auxKW - Math.max(0, car.power + car.packLossKW))
}
