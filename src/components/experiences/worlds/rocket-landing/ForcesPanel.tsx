import { useState } from 'react'

import { useExperienceI18n } from '~/i18n/experience'

import { fixed, signed, templateParts, thousands } from './format'
import { forceTable, thrustLean, type ForceRowId } from './force-panel'
import type { Forces } from './mission'
import { EARTH } from './vehicle-spec'

/** Above this horizontal speed the turning of "up" shows in the readouts (v² ÷ r), m/s. */
const CURVATURE_NOTE_SPEED = 500
/** Above this height the thrust depends on the vacuum thrust (待核对), not only the sea-level figure, m. */
const VACUUM_THRUST_HEIGHT = 500

/**
 * The forces panel, laid out as two sums: along the vertical and along the ground, each force in
 * its own column, then the net force and the acceleration it gives. Arithmetic lives in
 * force-panel.ts and is tested there; the fixed numbers in the notes (60 %, 482 kN, 845 kN,
 * 57 %, 914 kN, 395.7 t, 25 %, 0.3 s, 1.4 m/s, 40 % → 1.3) are checked against vehicle-spec.ts
 * and the mission in force-panel.test.ts. Figures still being verified say so (待核对).
 */
export function ForcesPanel({ forces, landing, onClose }: { forces: Forces; landing: boolean; onClose: () => void }) {
  const tx = useExperienceI18n()
  const [more, setMore] = useState(false)
  const table = forceTable(forces)
  const lean = thrustLean(forces)
  const header: Record<ForceRowId, string> = {
    thrust: tx('推力'),
    gravity: tx('重力'),
    drag: forces.retro ? `${tx('阻力')}*` : tx('阻力'),
    deck: tx('甲板'),
  }
  const axes = [
    { key: 'up' as const, arrow: '↑', label: tx('向上'), title: tx('竖直方向，向上为正') },
    { key: 'along' as const, arrow: '→', label: tx('向下游'), title: tx('水平方向，飞向下游为正') },
  ]
  const direction =
    lean.toward === 'none'
      ? tx('竖直向上')
      : `${tx('偏离竖直')} ${Math.round(lean.degrees)}°${lean.toward === 'back' ? tx('，偏向发射场') : tx('，偏向下游')}`
  const engineOn = forces.thrust > 0
  const radius = EARTH.radius + forces.altitude
  const curvature = (forces.velocityEast * forces.velocityEast) / radius
  // The horizontal readout turns too: it changes by −v_up·v_east ÷ r more than the panel's
  // horizontal acceleration (r4 science review: 0.0 on the panel, −0.3 m/s a second on screen).
  const turning = -(forces.velocityUp * forces.velocityEast) / radius
  return (
    <section className={`rl-panel rl-forces ${more ? 'is-more' : ''}`} aria-label={tx('受力')}>
      <header className="rl-panel-head">
        <h3>
          {tx('受力')} <small>kN</small>
        </h3>
        <button type="button" className="rl-panel-close" aria-label={tx('关闭')} onClick={onClose}>
          ×
        </button>
      </header>
      <div className="rl-forces-scroll">
        <table>
          <thead>
            <tr>
              <td />
              {table.rows.map((row) => (
                <th key={row.id} scope="col" data-force={row.id}>
                  {header[row.id]}
                </th>
              ))}
              <th scope="col" className="rl-forces-net">
                {tx('合力')}
              </th>
              <th scope="col" className="rl-forces-acc">
                {tx('加速度')}
                <small>m/s²</small>
              </th>
            </tr>
          </thead>
          <tbody>
            {axes.map((axis) => (
              <tr key={axis.key}>
                <th scope="row" title={axis.title}>
                  <span aria-hidden="true">{axis.arrow} </span>
                  <span className="rl-axis-name">{axis.label}</span>
                </th>
                {table.rows.map((row) => (
                  <td key={row.id} data-force={row.id}>
                    {signed(row[axis.key])}
                  </td>
                ))}
                <td className="rl-forces-net">{signed(table.net[axis.key])}</td>
                <td className="rl-forces-acc">{signed(table.accel[axis.key], 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="rl-forces-notes">
        <li className="rl-axis-legend">{tx('↑ 向上为正 · → 飞向下游为正')}</li>
        <li>
          {tx('合力 = 各个力相加；加速度 = 合力 ÷ 质量')} <b>{fixed(table.massTonnes, 1)} t</b>
          <span className="rl-tbd">{tx('（待核对）')}</span>
        </li>
        <li>
          {tx('速度')} ↑ <b>{signed(forces.velocityUp, 1)}</b> · → <b>{signed(forces.velocityEast, 1)}</b> m/s
        </li>
        {engineOn ? (
          <li className="rl-more">
            {tx('总推力')} <b>{thousands(table.totalThrust)} kN</b>
            {forces.altitude > VACUUM_THRUST_HEIGHT ? <span className="rl-tbd">{tx('（按单台真空推力 914 kN 算，待核对）')}</span> : null} · {direction} ·{' '}
            {tx('总推力 ÷ 重力')} <b>{fixed(table.thrustToWeight, 2)}</b>
          </li>
        ) : (
          <li>{tx('发动机关着，推力为零。')}</li>
        )}
        {landing && engineOn ? (
          <li className="rl-forces-key">
            {tx('最小推力（一台，最低档）')} <b>{thousands(table.minThrust)} kN</b> · {tx('最小推力 ÷ 重力')}{' '}
            <b>{fixed(table.minThrustToWeight, 2)}</b> &gt; 1
          </li>
        ) : null}
        {forces.contact === 'stroke' ? (
          <li className="rl-forces-key">{tx('甲板一栏：触地后 0.3 s 内，腿里的缓冲消掉最后约 1.4 m/s 的下沉，腿往上推得比重力大，合力向上（缓冲时长是示意）。')}</li>
        ) : null}
        {forces.contact === 'deck' ? <li className="rl-forces-key">{tx('甲板一栏：甲板通过四条着陆腿往上推（支持力），正好等于重力，合力为零。')}</li> : null}
        <li className="rl-more">
          {tx('质量')} {fixed(table.massTonnes, 1)} t = {tx('一级干重')} {fixed(forces.stageDryMass / 1000, 1)}
          {forces.upperMass > 0 ? ` + ${tx('上面级')} ${fixed(forces.upperMass / 1000, 1)}` : ''} + {tx('推进剂')} {fixed(forces.propellant / 1000, 1)}{' '}
          <span className="rl-tbd">
            {forces.upperMass > 0 ? tx('（干重、上面级和满载推进剂 395.7 t 都待核对）') : tx('（干重和满载推进剂 395.7 t 待核对）')}
          </span>
        </li>
        {landing && engineOn ? (
          <li className="rl-more">
            {tx('油门按推进剂流量算，最低 60%：海平面上这一档推力 482 kN，是满推力 845 kN 的 57%（手册的数）；折成流量用到待核对的真空推力 914 kN。')}{' '}
            {tx('其他资料写最低约 40%：按那样算，触地时最小推力 ÷ 重力约 1.3，还是悬停不了。')}
          </li>
        ) : null}
        {/* Short, and kept when the notes fold (a projector at 150-200 %): this one is 示意. */}
        {forces.retro ? <li>{tx('* 逆着气流喷火时只算 25% 阻力（示意，亚声速段沿用）。')}</li> : null}
        {Math.abs(forces.velocityEast) > CURVATURE_NOTE_SPEED ? (
          <li className="rl-more">
            {templateParts(
              tx(
                '水平速度大时，读数每秒的变化和这里的加速度差一点：“上升 / 下降”多 v水平² ÷ r（现在约 {curvature} m/s²），水平速度多 −v上升·v水平 ÷ r（约 {turning} m/s²）。箭在地球上方移动，“竖直”和“水平”的方向跟着转。',
              ),
              { curvature: fixed(curvature, 1), turning: fixed(turning, 1) },
            ).map((part, index) => (part.value ? <b key={index}>{part.text}</b> : part.text))}
          </li>
        ) : null}
      </ul>
      <button type="button" className="rl-more-toggle" aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? tx('收起说明') : tx('更多说明')}
      </button>
    </section>
  )
}
