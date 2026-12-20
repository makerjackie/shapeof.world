import { useCallback } from 'react'

import { useI18n } from '~/i18n/index'
import { useExperienceI18n } from '~/i18n/experience'

/**
 * The game's copy ("你来点火") in both languages. It lives here rather than in the per-world
 * English dictionary, which the site caps at 25 kB and which the rest of the world already
 * nearly fills (the car world keeps its part names the same way). Chinese is the source; a
 * phrase not listed falls back to the world dictionary (tx). play-copy.test.ts checks that every
 * Chinese phrase in the game's files is here and that no Chinese is left in the English.
 */
export const PILOT_EN: Readonly<Record<string, string>> = {
  你来点火: 'You light it',
  第一关: 'Level 1',
  第二关: 'Level 2',
  自动控制: 'Autopilot',
  关卡: 'Levels',
  '退出“你来点火”': 'Leave “You light it”',
  '退出（Esc）': 'Leave (Esc)',
  '只能点一次火，油门固定在 {k}，不能调。什么时候点，它才正好停在甲板上？':
    'One press lights the engine, and the throttle stays at {k}. When do you light it so the stage stops exactly on the deck?',
  '点火以后能调油门，60% 到 100%（↑ ↓ 键，或拖油门杆）。最低档的推力也大于重力，所以它悬停不了。早一点、晚一点点火都试试。':
    'Once it is lit you can move the throttle between 60% and 100% (↑ ↓, or drag the lever). Even the lowest setting pushes harder than gravity pulls, so it cannot hover. Try lighting it a little early, and a little late.',
  '参考飞行的制导：在 {alt} 千米点火，之后每一步算出“正好在甲板上把速度降到 1.4 米每秒”要的减速度，换成油门。看它怎么一路调。':
    'The reference flight’s guidance: it lights at {alt} km, then at every step works out the deceleration that brings the speed down to 1.4 m/s exactly at the deck, and turns that into a throttle setting. Watch how it keeps adjusting.',
  '空格点火 · ↑ ↓ 调油门 · R 重来 · P 暂停': 'Space: light · ↑ ↓: throttle · R: restart · P: pause',
  '空格点火 · R 重来 · P 暂停': 'Space: light · R: restart · P: pause',
  'R 重来 · P 暂停': 'R: restart · P: pause',
  '已减少动态效果：按 ▶ 或空格开始下落。': 'Reduced motion is on: press ▶ or Space to start the fall.',
  '暂停中：按 ▶ 或空格开始。': 'Paused: press ▶ or Space to start.',
  再来一次: 'Try again',
  '再来一次（空格）': 'Try again (Space)',
  自动: 'Auto',
  已点火: 'Lit',
  点火: 'Light',
  '点火（空格）': 'Light the engine (Space)',
  飞行读数: 'Flight readouts',
  高度: 'Altitude',
  下降速度: 'Descent',
  上升速度: 'Climb',
  竖直速度: 'Vertical speed',
  剩余推进剂: 'Propellant left',
  '（待核对）': ' (to be verified)',
  推重比: 'Thrust/weight',
  '最佳点火高度：{h} 千米': 'Best ignition height: {h} km',
  油门: 'Throttle',
  继续: 'Resume',
  暂停: 'Pause',
  '暂停（P）': 'Pause (P)',
  倍速: 'Playback speed',
  重来: 'Restart',
  '重来（R）': 'Restart (R)',
  '照现在的油门：会在 {h} 米高处停住，又往上飞': 'At this throttle: it stops {h} m up and climbs again',
  '照现在的油门：会以 {v} 米每秒撞上甲板': 'At this throttle: it hits the deck at {v} m/s',
  '照现在的油门：推进剂会在半空用完': 'At this throttle: the propellant runs out in mid-air',
  '照现在的油门：能落稳': 'At this throttle: it lands',
  结果: 'Result',
  关闭: 'Close',
  落稳了: 'Landed',
  撞上甲板: 'Hit the deck',
  '停在半空，又往上飞': 'Stopped in mid-air and climbed',
  推进剂用完了: 'Out of propellant',
  没有点火: 'Never lit',
  '在 {h} 千米点火，正好是最佳时刻。': 'Lit at {h} km: exactly the best moment.',
  '在 {h} 千米点火，比最佳时刻早 {d} 秒。': 'Lit at {h} km, {d} s before the best moment.',
  '在 {h} 千米点火，比最佳时刻晚 {d} 秒。': 'Lit at {h} km, {d} s after the best moment.',
  '在 {h} 千米点火，和参考飞行同一刻。': 'Lit at {h} km, at the same moment as the reference flight.',
  '在 {h} 千米点火，比参考飞行早 {d} 秒。': 'Lit at {h} km, {d} s earlier than the reference flight.',
  '在 {h} 千米点火，比参考飞行晚 {d} 秒。': 'Lit at {h} km, {d} s later than the reference flight.',
  '在 {h} 米高处速度到零，接着往上飞。': 'Its speed reached zero {h} m up, and it started to climb.',
  '触地速度 {v} 米每秒（着陆腿按能吸收 3 米每秒算，示意）。': 'Touched down at {v} m/s (the legs are taken to absorb up to 3 m/s; illustrative).',
  '以 {v} 米每秒撞上甲板（倒下的画面是示意）。': 'Hit the deck at {v} m/s (the fall shown is illustrative).',
  '以 {v} 米每秒撞上甲板，超过着陆腿能吸收的 3 米每秒（示意）。': 'Hit the deck at {v} m/s, more than the 3 m/s the legs can absorb (illustrative).',
  '推进剂在 {h} 米高处烧完。': 'The propellant ran out {h} m up.',
  '点早了：这一档推力在半空就把它刹停了。它悬停不了：就算收到最低档，推力 {fmin} 千牛也大于重力 {w} 千牛（{fmin} ÷ {w} = {ratio}），只能往上飞。':
    'Too early: at this setting the burn stopped it in mid-air. It cannot hover: even at the lowest setting the thrust, {fmin} kN, is more than its weight, {w} kN ({fmin} ÷ {w} = {ratio}), so all it can do is climb.',
  '点晚了：剩下的高度不够，这一档油门减不下来。': 'Too late: there was not enough height left to slow down at this setting.',
  '按准了：速度和高度一起到零。油门不调时，能落稳的时刻只有约 {w} 秒宽，所以真的火箭要边烧边调油门（第二关）。':
    'Right on time: speed and height reached zero together. With the throttle held, the moment that lands is only about {w} s wide, which is why a real rocket adjusts its throttle as it burns (level 2).',
  '没点火：以 {v} 米每秒撞上甲板。': 'Never lit: it hit the deck at {v} m/s.',
  '自动控制从这一刻也能落稳：每一步重算要的油门。': 'The autopilot lands from this moment too: it works out the throttle again at every step.',
  '落稳了：点火时刻在窗口里，油门也跟上了。': 'Landed: you lit inside the window and kept the throttle where it had to be.',
  '油门开大了：它在半空就停住了。悬停不了（最低档的推力也大于重力），只能往上飞。':
    'Too much throttle: it stopped in mid-air. It cannot hover (even the lowest setting pushes harder than gravity pulls), so it climbs.',
  '点得太晚：从这一刻开到 100% 也减不下来。': 'Too late: from this moment even 100% cannot slow it down in time.',
  '点得太早：烧得久，一部分推进剂只用来托住重量；点着以后迎面的空气刹车也只剩约四分之一（模型的示意数），{fuel} 吨推进剂不够烧到底。':
    'Too early: a long burn spends part of the propellant just holding the stage up, and once the engine is lit only about a quarter of the air’s braking is left (an illustrative figure of the model). {fuel} t of propellant is not enough to finish.',
  '点火时刻在窗口里（从这一刻一档 {need} 就能落稳），但油门小了。': 'You lit inside the window (one steady {need} would have landed from there), but the throttle was too low.',
  '自动控制在 {h} 千米点火（参考飞行就在这里点；这时一档不变要 {need}，上下都有余量），之后每 0.02 秒重算一次要的油门，一路在 {kmin} 到 {kmax} 之间调，以 {v} 米每秒触地。':
    'The autopilot lights at {h} km (where the reference flight lights; one steady setting would need {need} there, with room above and below), then works out the throttle again every 0.02 s, moving it between {kmin} and {kmax}, and touches down at {v} m/s.',
  '油门不调：只有约 {w} 秒宽的一刻能落稳。第二关油门能调，窗口宽到提前 {early} 秒到推迟 {late} 秒。':
    'Throttle held: only a moment about {w} s wide lands. In level 2 the throttle moves, and the window opens from {early} s early to {late} s late.',
  '窗口：提前 {early} 秒到推迟 {late} 秒点火都能落稳（一档油门算的，和“点火窗口”面板一样）；油门不调时只有约 {w} 秒。':
    'Window: lit anywhere from {early} s early to {late} s late it can still land (worked out for one steady setting, as in the Ignition window panel); with the throttle held it is only about {w} s.',
  不点火的下落: 'Fall, never lit',
  你的这次: 'This attempt',
  你上一关的那次: 'Your level 1 attempt',
  '横轴是下降速度，纵轴是高度（按 √高度 画，匀减速是一条直线）。': 'Across: descent speed. Up: height, drawn as √height so that a steady deceleration is a straight line.',
  '示意：只算竖直方向；点火后保留的阻力（25%）和点火时剩的推进剂（7.75 吨）是模型的示意数，窗口的早端取决于它们。':
    'Illustrative: vertical motion only. The drag kept after ignition (25%) and the propellant left at ignition (7.75 t) are illustrative figures of the model, and the early end of the window depends on them.',
  '这个链接里的油门记录简化过（原来那次调得太勤，链接装不下），结果和原来可能差一点。':
    'This link carries a simplified throttle record (the original changed it too often to fit), so the result may differ slightly from the original.',
  下一关: 'Next level',
  看自动控制: 'Watch the autopilot',
  让自动控制从你的点火时刻接手: 'Let the autopilot take over from your moment',
  链接已复制: 'Link copied',
  复制这一次的链接: 'Copy a link to this attempt',
  '高度和下降速度：发动机关着的下落、窗口、你的那次和自动控制': 'Height against descent speed: the fall with the engine off, the window, your attempt and the autopilot',
  '油门随时间：你的那次和自动控制': 'Throttle over time: your attempt and the autopilot',
  只有这一点: 'Only this point',
  甲板: 'Deck',
  窗口: 'Window',
}

/** Translate the game's copy: its own table first, then the world dictionary. */
export function usePilotText(): <T>(text: T) => T {
  const { locale } = useI18n()
  const tx = useExperienceI18n()
  return useCallback(
    <T,>(text: T): T => {
      if (locale === 'en' && typeof text === 'string') {
        const own = PILOT_EN[text]
        if (own !== undefined) return own as T
      }
      return tx(text)
    },
    [locale, tx],
  )
}
