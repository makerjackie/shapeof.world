/**
 * On-screen copy for the nine phases. Chinese is the source; English lives in
 * src/i18n/experience-en-overrides/rocket-landing.json. Translate at render with tx().
 * Draft wording for the scaffold: every claim here must be backed in SOURCES.md before C2.
 */

import type { PhaseId } from './mission'

export const PHASE_COPY: Record<PhaseId, { label: string; line: string }> = {
  liftoff: { label: '起飞', line: '九台发动机全开，先竖直爬升，再慢慢压低机头。' },
  separation: { label: '分离', line: '一级关机，几秒后和二级分开。' },
  flip: { label: '掉头', line: '发动机熄火，冷气推进器把箭体翻过来，尾巴朝前。' },
  boostback: { label: '返航点火', line: '三台发动机点火，减掉大部分向前的速度，让箭体落向下游的海上平台。' },
  entry: { label: '再入点火', line: '落回稠密大气之前再点三台，把速度降下来。' },
  gridfins: { label: '栅格舵', line: '四片栅格舵已经打开，靠气流控制姿态和落点。' },
  landingBurn: { label: '着陆点火', line: '只点一台。开到最小，推力也比快空了的箭体重，所以悬停不了。' },
  legs: { label: '落腿', line: '着陆前几秒，四条着陆腿展开。' },
  touchdown: { label: '着陆', line: '速度和高度几乎同时到零，最后每秒一米多的下沉由着陆腿吸收。' },
}
