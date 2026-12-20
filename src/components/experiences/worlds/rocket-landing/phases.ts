/**
 * On-screen copy for the ten phases. Chinese is the source; English lives in
 * src/i18n/experience-en-overrides/rocket-landing.json. Translate at render with tx().
 * Each claim is backed in SOURCES.md; what the model does differently from real flights is said
 * here in so many words.
 */

import type { PhaseId } from './mission'

export const PHASE_COPY: Record<PhaseId, { label: string; line: string }> = {
  liftoff: { label: '起飞', line: '九台发动机全开，先竖直爬升，再慢慢压低机头。' },
  separation: { label: '分离', line: '一级关机，几秒后和二级分开。' },
  // "掉头" is kept for the speed turning back in the boostback; the attitude change is "翻转".
  flip: { label: '翻转', line: '发动机熄火，冷气推进器把箭体翻过来，尾巴朝前。' },
  boostback: {
    label: '返航点火',
    line: '三台发动机往回推（推力方向取水平，示意），把向前的速度减到零再反过来（水平速度由正变负），往回飞一点。这里平台只在下游 82 千米；真实的海上回收平台多在几百千米外，只减速、不掉头，有的根本不做返航点火。',
  },
  coast: { label: '滑行', line: '发动机关着，箭体靠惯性先升到最高点（约 107 千米），再落回来。' },
  entry: { label: '再入点火', line: '落回稠密大气之前再点三台，把速度降下来（这里烧的时长和猛烈程度是示意）。' },
  gridfins: { label: '栅格舵', line: '四片栅格舵已经打开，靠气流控制姿态和落点（舵面的摆动是示意）。' },
  landingBurn: {
    label: '着陆点火',
    line: '这里只点一台（真实任务点一到三台）。开到最低档，推力也大于快空的箭体受到的重力，所以它悬停不了，只能一次烧到底。',
  },
  legs: { label: '落腿', line: '着陆前几秒，四条着陆腿展开（展开时刻是示意）。' },
  touchdown: {
    label: '着陆',
    line: '速度和高度几乎同时到零。发动机在触地时关掉，最后约 1.4 m/s 的下沉由着陆腿里的缓冲吸收（缓冲过程是示意）。',
  },
}
