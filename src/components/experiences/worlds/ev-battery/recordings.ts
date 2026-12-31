import caseUrl from './audio/case.m4a?url&no-inline'
import tabUrl from './audio/tab.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  case: [
    { url: caseUrl, cut: [0.075, 0.261125] },
    { url: caseUrl, cut: [0.346125, 1.000125] },
    { url: caseUrl, cut: [1.085125, 1.577667] },
  ],
  tab: [
    { url: tabUrl, cut: [0.075, 0.143417] },
    { url: tabUrl, cut: [0.228417, 0.356729] },
    { url: tabUrl, cut: [0.441729, 0.480187] },
  ],
} as const
