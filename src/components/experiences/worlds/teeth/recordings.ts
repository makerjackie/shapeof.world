import modelUrl from './audio/model.m4a?url&no-inline'
import edgeUrl from './audio/edge.m4a?url&no-inline'
import pressUrl from './audio/press.m4a?url&no-inline'
import layerUrl from './audio/layer.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  model: [
    { url: modelUrl, cut: [0.075, 0.138479] },
    { url: modelUrl, cut: [0.223479, 0.277042] },
    { url: modelUrl, cut: [0.362042, 0.4415] },
  ],
  edge: [
    { url: edgeUrl, cut: [0.075, 0.153] },
    { url: edgeUrl, cut: [0.238, 0.316] },
    { url: edgeUrl, cut: [0.401, 0.479] },
  ],
  press: [
    { url: pressUrl, cut: [0.075, 0.299771] },
    { url: pressUrl, cut: [0.384771, 0.609771] },
    { url: pressUrl, cut: [0.694771, 0.769958] },
  ],
  layer: [
    { url: layerUrl, cut: [0.075, 0.193958] },
    { url: layerUrl, cut: [0.278958, 0.418063] },
    { url: layerUrl, cut: [0.503062, 0.643417] },
  ],
} as const
