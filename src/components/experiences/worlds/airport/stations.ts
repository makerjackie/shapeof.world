/** A marker identifies a physical vehicle, not a fixed screen position. */
export const STATIONS = ['fuel', 'catering', 'loader'] as const
export type Station = typeof STATIONS[number]
export const SERVICE = {
  fuel: {
    label: '加油车', heading: '翼下的软管',
    detail: '软管把油车和机翼下的加油口连起来。这里从 17:10 开始加油，结束后再留出检查时间。车辆停在翼尖外，软管和接口位置为示意。',
    reference: 'airbus',
  },
  catering: {
    label: '配餐升降车', heading: '把厨房送到门口',
    detail: '剪式支架把车厢升到后服务门。用过的餐车撤下，下一班的餐车推上去。配餐和左侧廊桥各用一道门，两条路线可以同时工作。',
    reference: 'airbus',
  },
  loader: {
    label: '皮带装载机', heading: '一条皮带，两个方向',
    detail: '先把到港行李从货舱送下，再把出发行李运上去。拖斗在低端接驳。阿遥的箱子进舱后，地勤还要完成核对、关门和撤车。',
    reference: 'iata',
  },
} as const
