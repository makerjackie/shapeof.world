import * as T from 'three'
import { bake, group } from './kit'
import { centre, spread } from './envelope/lens'
import { studyPlant } from './envelope/plant'
import { surfaces } from './envelope/surfaces'
import { concrete, external, ledge } from './envelope/wall'
import { glazingUnit } from './envelope/window'
import type { Journey } from './journey'
import type { Assembly } from './plan'

/** A half-metre cut through the study window, centred on the actual plane of the glazing. */
export function createEnvelope(_j:Journey):Assembly {
  const root=new T.Group(),m=surfaces()
  const wall=group(root,undefined,'wall'), insulation=group(root,undefined,'insulation'), facade=group(root,undefined,'facade')
  const inner=group(root,undefined,'window'), outer=group(root,undefined,'window'), spacer=group(root,undefined,'window')
  concrete(wall,m)
  external(insulation,facade,m)
  ledge(inner,outer,m)
  glazingUnit(inner,outer,spacer,m)
  studyPlant(inner)
  for(const g of [wall,insulation,facade,inner,outer,spacer])bake(g)
  return {root,update(v){
    const d=spread(v.progress)
    root.position.set(centre,v.y,0)
    insulation.position.x=d.insulation
    facade.position.x=d.facade
    outer.position.x=d.outer
    spacer.position.x=d.spacer
  }}
}
