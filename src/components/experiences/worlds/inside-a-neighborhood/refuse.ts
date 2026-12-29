import * as T from 'three'
import { ball, bake, box, group, mat, mesh, pipe, rod, shade } from './kit'
import { bound, lerp, smooth } from './model'
import { binKeys, binX, collectionPoint, type P } from './plan'
import type { Action } from './household'
import { ink, steel, type Holder } from './campus/drawing'
import { binColours, emblem } from './campus/collection'
import { resident } from './tower/passenger'

/** One thing for each bin, in the order in which they are thrown. */
function thing(parent: T.Group, i: number) {
  const g = group(parent)
  if (i === 0) {
    box(g, [0, 0, 0], [.46, .3, .3], 0xb27c49, .012)
    box(g, [0, .152, 0], [.08, .004, .302], 0xead9ae)
    for (const s of [-1, 1]) box(g, [s * .29, .15, 0], [.14, .012, .3], 0xc79560).rotation.z = -s * .5
  } else if (i === 1) {
    for (const [x, y, z, a, c] of [[.06, 0, .02, -.9, 0x7a9a3c], [-.1, .02, -.03, .7, 0x5d8f45], [0, .06, .05, -.1, 0x93b750]] as const) {
      const leaf = group(g, [x, y, z]); leaf.rotation.z = a
      ball(leaf, [0, .04, 0], [.2, .4, .09], c); rod(leaf, [0, -.24, .02], [0, .1, .03], .014, 0xd6dfb0)
    }
    ball(g, [.12, -.08, .06], [.15, .14, .15], 0xd9583b)
  } else if (i === 2) {
    rod(g, [-.42, 0, 0], [.42, 0, 0], .045, 0xf6f8f8)
    for (const s of [-1, 1]) { rod(g, [s * .42, 0, 0], [s * .48, 0, 0], .05, steel); rod(g, [s * .48, .02, 0], [s * .52, .02, 0], .008, ink) }
  } else {
    for (let k = 0; k < 5; k++) box(g, [Math.sin(k * 3.8) * .07, .04 * Math.cos(k * 2), .03 * k - .06], [.24, .2, .05], k % 2 ? 0xe5e3da : 0xf8f7f1, .02).rotation.set(.3 * k, .5 * k, .8 * k)
  }
  return bake(g)
}

/** A thin bag with a knot and two handles. It hangs, so it is widest near the bottom, and the film is full of creases. */
function sack(parent: T.Group) {
  const profile = [[.001, -.27], [.09, -.262], [.165, -.225], [.198, -.15], [.19, -.06], [.158, .03], [.108, .11], [.062, .165], [.04, .19], [.05, .215], [.034, .235]]
  const g = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 40), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x)
    const fold = 1 + (.05 + .1 * smooth(y, -.05, .16)) * Math.sin(a * 9 + y * 7) * smooth(y, -.27, -.12) + .05 * Math.sin(a * 3 + y * 16)
    p.setXYZ(i, x * fold, y + .012 * Math.sin(a * 5), z * fold * .88)
  }
  g.computeVertexNormals()
  const film = mat(0xaebdc6, .34, .02)
  mesh(parent, g, film)
  for (const s of [-1, 1]) pipe(parent, [[s * .02, .2, .012 * s], [s * .1, .3, .02 * s], [s * .05, .42, 0], [s * -.004, .3, -.01 * s], [s * .012, .2, 0]], .011, film, undefined, .05)
  parent.traverse(o => { o.userData.baked = true })
}

export const LANDS = [.24, .42, .6, .78]
/** Bins with lids that open. The shelter around them belongs to the garden. */
export function refuse(parent: Holder) {
  const root = group(parent, collectionPoint)
  const lids = binKeys.map((_, i) => {
    const bin = group(root, [binX(i), 0, 0]), col = binColours[i], still = group(bin)
    box(still, [0, .72, -.02], [1.06, 1.12, .92], col, .08)
    box(still, [0, 1.3, -.02], [1.15, .07, 1], col, .03)
    box(still, [0, 1.335, -.02], [.94, .012, .8], 0x1d2426)
    for (const d of [-1, 1]) {
      rod(still, [d * .4, .22, -.42], [d * .54, .22, -.42], .15, ink, undefined, 20)
      rod(still, [d * .4, .17, .34], [d * .5, .17, .34], .09, ink, undefined, 16)
      box(still, [d * .49, .7, .43], [.05, .8, .04], col, .012)
    }
    emblem(still, i)
    shade(still, [0, .105, 0], 1.7, 1.5, .5)
    bake(still)
    const lid = group(bin, [0, 1.35, -.52])
    box(lid, [0, .045, .5], [1.2, .09, 1.06], col, .04)
    box(lid, [0, .05, 1.05], [.7, .06, .1], ink, .02)
    return bake(lid)
  })
  const things = binKeys.map((_, i) => thing(root, i))
  const bag = group(root)
  sack(bag)
  root.traverse(o => { o.raycast = () => {} })
  const person = resident(root, false, { cloth: 0xe0a83c, pants: 0x384a5c })
  const from: P = [-.2, 1.12, 2.02]
  return {
    root,
    update(show: boolean, t: number, act: number) {
      const stands = binX(0) + .35
      person(.07, t, pose(t, act, stands), show)
      bag.visible = show
      bag.position.set(stands + .42 - .1 * act, .56 + .02 * Math.sin(t * 2), 1.86)
      bag.scale.setScalar(lerp(1, .55, smooth(act, .1, .75)))
      things.forEach((g, i) => {
        const land = LANDS[i], u = bound((act - (land - .17)) / .17)
        g.visible = show && u > 0 && u < 1
        if (!g.visible) return
        const wait: P = [stands + .42, .74 + .05 * i, 1.8]
        const x = lerp(wait[0], binX(i), u), z = lerp(wait[2], -.05, u)
        g.position.set(x, lerp(wait[1], 1.2, u) + Math.sin(Math.PI * Math.min(1, u * 1.02)) * (1.15 + .12 * i), z)
        g.rotation.set(u * (3 + i), u * 4 + i, u * 2.4)
        g.scale.setScalar(lerp(.75, 1, smooth(u, 0, .2)))
      })
      lids.forEach((lid, i) => {
        const land = LANDS[i]
        const open = act > 0 ? smooth(act, land - .19, land - .08) * (1 - smooth(act, land + .01, land + .07)) : 0
        const knock = act > land + .07 && act < land + .15 ? .05 * Math.sin((act - land - .07) * 90) : 0
        lid.rotation.x = -open * 1.75 - Math.abs(knock)
      })
    },
  }
  function pose(t: number, act: number, stands: number): Action {
    let reach = .5, x = stands, y = 1, z = 1.55
    LANDS.forEach((land, i) => {
      const throwing = smooth(act, land - .22, land - .15) * (1 - smooth(act, land - .1, land - .02))
      if (throwing > 0) { reach = Math.max(reach, throwing); x = lerp(stands, stands + .3 + .1 * i, throwing); y = lerp(1, 1.62, throwing); z = lerp(1.55, 1.28, throwing) }
    })
    return { x: stands, z: from[2], yaw: Math.PI - .25 * smooth(act, .3, .8), steps: 0, pace: 0, look: -.35 * smooth(act, .2, .8), nod: .12, reach, lean: .05 * Math.sin(t), hand: [x, y, z] }
  }
}
