import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, DeviceRotate } from '@phosphor-icons/react'
import { Euler, Quaternion, Vector3 } from 'three'
import { Action, Card, Tool, Tools } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { isWorldPaused } from '~/lib/world-playback'
import { clamp } from './model'
import type { Ride } from './ride'

type Permission = { requestPermission?: () => Promise<'granted' | 'denied'> }
type Direction = { turn: number; lift: number }

/** Rotate the back-facing optical axis rather than interpreting beta as
 * pitch. Turning the phone between portrait and landscape then keeps north. */
export function direction(alpha: number, beta: number, gamma: number): Direction {
  const rad = Math.PI / 180
  const rotation = new Quaternion().setFromEuler(new Euler(beta * rad, gamma * rad, alpha * rad, 'ZXY'))
  const axis = new Vector3(0, 0, -1).applyQuaternion(rotation)
  return { turn: Math.atan2(axis.x, axis.y), lift: Math.asin(clamp(axis.z, -1, 1)) }
}

export function Viewfinder({
  ride,
  refresh,
  enabled,
  children,
}: {
  ride: Ride
  refresh: () => void
  enabled: boolean
  children: ReactNode
}) {
  const tx = useExperienceI18n()
  const [status, setStatus] = useState<'off' | 'ask' | 'active' | 'blocked'>('off')
  const current = useRef(0)
  const close = () => {
    current.current++
    setStatus('off')
  }
  async function enable() {
    const token = ++current.current
    try {
      const sensor = window.DeviceOrientationEvent as Permission | undefined
      if (!window.isSecureContext || !sensor) return setStatus('blocked')
      const allowed = !sensor.requestPermission || (await sensor.requestPermission()) === 'granted'
      if (token === current.current) setStatus(allowed ? 'active' : 'blocked')
    } catch {
      if (token === current.current) setStatus('blocked')
    }
  }
  useEffect(() => {
    if (!enabled) {
      current.current++
      setStatus('off')
      return
    }
    // Keep the train still while the permission prompt is open. Restore the
    // prior pause setting only if the visitor stayed on this ride.
    if (status === 'ask' || status === 'blocked') {
      const line = ride.circuit,
        paused = ride.paused
      ride.paused = true
      refresh()
      return () => {
        if (ride.page === 'ride' && ride.circuit === line) {
          ride.paused = paused
          refresh()
        }
      }
    }
    if (status !== 'active') return
    let old: Direction | undefined
    const timeout = window.setTimeout(() => {
      if (!old) setStatus('blocked')
    }, 2400)
    const look = (ev: DeviceOrientationEvent) => {
      if (ev.beta === null || ev.gamma === null || ![ev.alpha ?? 0, ev.beta, ev.gamma].every(Number.isFinite)) return
      if (document.hidden || isWorldPaused()) {
        old = undefined
        return
      }
      const next = direction(ev.alpha ?? 0, ev.beta, ev.gamma)
      if (old) {
        const turn = next.turn - old.turn
        const dx = Math.atan2(Math.sin(turn), Math.cos(turn))
        const dy = next.lift - old.lift
        if (Math.abs(dx) + Math.abs(dy) < 0.003) return
        if (Math.abs(dx) < 0.56 && Math.abs(dy) < 0.56) {
          const line = ride.circuit
          line.yaw += dx
          line.pitch = clamp(line.pitch + dy, -1.09, 1.07)
          refresh()
        }
      }
      old = next
    }
    window.addEventListener('deviceorientation', look)
    return () => {
      current.current++
      window.removeEventListener('deviceorientation', look)
      window.clearTimeout(timeout)
    }
  }, [status, ride, enabled, refresh])
  const supported = enabled && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0
  return (
    <>
      <Tools>
        {supported && (
          <Tool
            icon={DeviceRotate}
            label={status === 'active' ? tx('关闭转动手机看四周') : tx('转动手机看四周')}
            pressed={status === 'active'}
            onClick={status === 'off' ? () => setStatus('ask') : close}
          />
        )}
        {children}
      </Tools>
      {supported && (status === 'ask' || status === 'blocked') && (
        <Card title={status === 'ask' ? tx('用手机转动视角？') : tx('拖动画面也能看四周')} closeLabel={tx('关闭')} onClose={close}>
          {status === 'ask' ? (
            <>
              <p>{tx('只在这趟车里读取手机朝向，数据留在手机上。')}</p>
              <Action outline icon={Check} onClick={enable}>
                {tx('允许使用方向感应')}
              </Action>
            </>
          ) : (
            <p>{tx('没有收到方向信号。按住画面往左或往右拖。')}</p>
          )}
        </Card>
      )}
    </>
  )
}
