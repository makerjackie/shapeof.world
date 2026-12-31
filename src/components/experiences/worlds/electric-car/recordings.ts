import roadUrl from './audio/road.m4a?url&no-inline'
import plugUrl from './audio/plug.m4a?url&no-inline'
import panelUrl from './audio/panel.m4a?url&no-inline'
import hatchUrl from './audio/hatch.m4a?url&no-inline'
import switchUrl from './audio/switch.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  road: { url: roadUrl, cut: [0.075, 24.125] },
  plug: [
    { url: plugUrl, cut: [0.075, 0.344208] },
    { url: plugUrl, cut: [0.429208, 0.714562] },
    { url: plugUrl, cut: [0.799563, 0.878125] },
  ],
  panel: [
    { url: panelUrl, cut: [0.075, 0.153] },
    { url: panelUrl, cut: [0.238, 0.316] },
    { url: panelUrl, cut: [0.401, 0.479] },
  ],
  hatch: [
    { url: hatchUrl, cut: [0.075, 0.211146] },
    { url: hatchUrl, cut: [0.296146, 0.741083] },
    { url: hatchUrl, cut: [0.826083, 1.344354] },
  ],
  switch: [
    { url: switchUrl, cut: [0.075, 0.169625] },
    { url: switchUrl, cut: [0.254625, 0.334354] },
    { url: switchUrl, cut: [0.419354, 0.504417] },
  ],
} as const
