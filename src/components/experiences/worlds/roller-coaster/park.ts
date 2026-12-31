import * as T from 'three'
import { LiveTrack } from './dynamic'
import { Streak } from './indicators'
import { smooth } from './model'
import { type Ride } from './ride'
import { fairground, pavilion } from './station'
import { TrainMesh, type Coaches } from './train'
import { type Lens } from './camera'

/** The editor and both seats observe the same rail object and the same train state. */
export class Park {
  readonly group = new T.Group()
  private track
  private fair
  private train
  private detail
  private trail = new Streak()
  constructor(mat: T.Material, glow: T.ShaderMaterial, far: Coaches, near: Coaches) {
    this.track = new LiveTrack(mat, glow)
    this.fair = fairground(mat, glow)
    this.train = new TrainMesh(far, mat, glow)
    this.detail = new TrainMesh(near, mat, glow)
    this.group.add(this.track.group, this.fair.group, pavilion(mat, glow), this.train.group, this.detail.group, this.trail.mesh)
  }
  update(ride: Ride, lens: Lens) {
    const { route, train, state, light } = ride.circuit
    this.fair.disc.rotation.z = ride.time * 0.037
    this.track.layoutFor(route)
    this.track.trace(train, ride.page === 'build')
    const close = lens.focus > 0.415 && ride.page === 'ride'
    this.detail.group.visible = close
    this.train.group.visible = !close
    const view = close ? this.detail : this.train
    view.position(route.rail, train.s, {
      speed: train.v,
      time: ride.time,
      hide: close && (!ride.end || lens.progress < 0.143) ? (lens.seat > 0 ? 0 : 3) : undefined,
      slouch: smooth(light),
    })
    this.trail.mesh.visible = !close && state !== 'chain' && state !== 'ready'
    if (this.trail.mesh.visible) this.trail.set(route.rail, train)
  }
  castShadows(ride: Ride, render: () => void) {
    if (!this.detail.group.visible) return render()
    const { route, train } = ride.circuit
    this.train.position(route.rail, train.s, { speed: train.v, time: ride.time })
    this.detail.group.visible = false
    this.train.group.visible = true
    render()
    this.train.group.visible = false
    this.detail.group.visible = true
  }
  dispose() {
    this.track.dispose()
    this.trail.material.dispose()
  }
}
