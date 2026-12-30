import { smooth } from './model'

/** Continuous, scene-local uniforms. Updated just before the city is drawn,
 * including during a camera flight or a capture of a shared view. */
export const twilight = { value: 0 }
export const overcast = { value: 0 }
export const mainsPower = { value: 1 }

/** Street circuits, west to east. The short sequence is an illustration
 * of which loads belong to the switch. It is not a propagation velocity.
 * Boundaries fall between shop signs, never across a word. */
const feeds = [
  [-40.6, .85], [-29.7, .73], [-14.94, .60], [-5, .44], [5, .27],
  [13.55, .025], [22.9, .19], [37, .37], [51, .66],
] as const
export function supplyAt(x: number, live: number) {
  const delay = feeds.find(([edge]) => x < edge)?.[1] ?? .81
  return 1 - smooth(delay, delay + .105, 1 - live)
}
export const supply = `
  uniform float uPower;
  float feed(float x){
    float delay = ${feeds.map(([edge,delay]) => 'x < ' + edge.toFixed(2) + ' ? ' + delay + ' : ').join('')}.81;
    return 1.-smoothstep(delay,delay+.105,1.-uPower);
  }
`

export const lanterns = [-32.5, -10.89, 7.5, 27.5, 47.5]
/** Centre of the nearest pool of light, in street coordinates. */
export const pools = `
  float lampAt(float x) {
    return x < -21.7 ? -32.5 : x < -1.7 ? -10.89 : x < 17.5 ? 7.5 : x < 37.5 ? 27.5 : 47.5;
  }
  float footlight(vec2 p) {
    float lamp = lampAt(p.x);
    vec2 d = (p-vec2(lamp, 5.3))*vec2(.204,.22);
    return feed(lamp)*exp(-dot(d,d));
  }
`
