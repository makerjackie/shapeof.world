/** How long everybody waited, half a minute per column. The minutes underneath sit exactly where their columns begin. */
export function Spread({ rows, minutes }: { rows: { label: string; waits: number[] }[]; minutes: string }) {
  const columns = 11
  return <div className="el-spread">{rows.map(row => {
    const bins = Array<number>(columns).fill(0); for (const w of row.waits) bins[Math.min(columns - 1, Math.floor(w / 30))]++
    const most = Math.max(...bins)
    return <div key={row.label}><span>{row.label}</span><svg viewBox={`0 0 ${columns * 20} 44`} preserveAspectRatio="none" role="img" aria-label={row.label + ' ' + bins.map((n, i) => `${i / 2} ${n}`).join(', ')}>{bins.map((n, i) => n > 0 && <rect key={i} x={i * 20 + 1} y={42 - Math.max(2.5, n / most * 38)} width={18} height={Math.max(2.5, n / most * 38)} rx={1.5} style={{ '--heat': Math.min(1, i / 5) } as React.CSSProperties} />)}<path d={`M0 43H${columns * 20}`} /></svg></div>
  })}<p aria-hidden="true">{[0, 1, 2, 3, 4, 5].map(n => <i key={n} style={{ left: `${n * 200 / columns}%` }}>{n}{n === 5 ? ' ' + minutes : ''}</i>)}</p></div>
}
