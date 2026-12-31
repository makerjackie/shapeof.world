import fieldUrl from './audio/field.m4a?url&no-inline'
import entryUrl from './audio/entry.m4a?url&no-inline'
import impactUrl from './audio/impact.m4a?url&no-inline'
import surgeUrl from './audio/surge.m4a?url&no-inline'
import callUrl from './audio/call.m4a?url&no-inline'
import stonesUrl from './audio/stones.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  field: { url: fieldUrl, cut: [0.075, 22.095] },
  entry: { url: entryUrl, cut: [0.075, 5.466271] },
  impact: { url: impactUrl, cut: [0.075, 1.488833] },
  surge: { url: surgeUrl, cut: [0.075, 3.914708] },
  call: { url: callUrl, cut: [0.075, 0.459562] },
  stones: [
    { url: stonesUrl, cut: [0.075, 0.848062] },
    { url: stonesUrl, cut: [0.933062, 1.439604] },
    { url: stonesUrl, cut: [1.524604, 1.921875] },
  ],
} as const
