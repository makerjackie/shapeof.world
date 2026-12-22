import * as E from '../../src/components/experiences/worlds/watch-movement/escapement.ts'
import * as M from '../../src/components/experiences/worlds/watch-movement/model.ts'
console.log(JSON.stringify({
  wheels: M.WHEELS, fork: M.FORK, balance: M.BALANCE, line: M.LINE, turn: M.ESCAPEMENT_TURN, plate: M.PLATE_RADIUS, escapePinion: M.ESCAPE_PINION_PHASE,
  tooth: E.TOOTH, teeth: E.TEETH, entry: E.ENTRY_STONE, exit: E.EXIT_STONE, pallet: E.PALLET, staff: E.STAFF, lever: E.LEVER, bank: E.BANK, pinR: E.PIN_R, pin: E.PIN_RADIUS,
}))
