/** Keep these strings independent of the tour UI and its per-world translations. */
export const GUIDE_REPLAY_EVENT = 'oneworld:guide-replay'
/** Shell to scene: { worldId, playing } */
export const GUIDE_AUTOPLAY_EVENT = 'oneworld:guide-autoplay'
/** Scene to shell: { worldId, playing, active } */
export const GUIDE_AUTOPLAY_STATE_EVENT = 'oneworld:guide-autoplay-state'
/** Story finished (not skipped): { worldId } */
export const GUIDE_COMPLETE_EVENT = 'oneworld:guide-complete'
/** Final story step: { worldId, stepCount? }; StepBar reports its size here. */
export const GUIDE_LAST_STEP_EVENT = 'oneworld:guide-last-step'
