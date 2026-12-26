import * as THREE from 'three'
import { makeAtlas } from './merchandise-atlas'
import { makeBakery, makeProduce } from './merchandise-market'
import { makeMilk } from './merchandise-milk'
import { makeDairy, makeDry } from './merchandise-shelves'

/** All roots are at floor level, except the carton which pivots about the
 * middle of its base. +Z faces the customer. Its place in the 24-unit bay
 * is left open at (0, 1.05, .405). setStock fills the other 23 positions.
 * For lot labels also pass shelfEarly (including the hero carton when it
 * is on the shelf) and whether that leading carton holds its place. */
export function createMerchandise(en: boolean) {
  const atlas = makeAtlas(en)
  const fixture = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: atlas.map,
    roughness: 0.55,
    metalness: 0.045,
  })
  const { carton, stock, setStock } = makeMilk(en)
  return {
    dairy: makeDairy(atlas, fixture, stock),
    carton,
    milkSample: stock,
    dry: Array.from({ length: 8 }, (_, i) => makeDry(atlas, fixture, i)),
    produce: Array.from({ length: 4 }, (_, i) => makeProduce(atlas, fixture, i)),
    bakery: makeBakery(atlas, fixture),
    setStock,
  }
}
