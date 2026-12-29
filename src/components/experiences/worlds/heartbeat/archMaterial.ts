import * as T from 'three'
import { beat } from './beat'
import { LAMP_GLSL, opened } from './lamps'
import { FILM_GLSL, NOISE } from './skin'

export function archMaterial(reveal: { value: number }, travel: { value: number }) {
  return new T.ShaderMaterial({
    transparent: true,
    uniforms: {
      uSqueeze: beat.squeeze, uKick: beat.kick, uOpen: opened,
      uReveal: reveal, uTravel: travel,
    },
    vertexShader: `
attribute vec3 aSqueeze, aKick;
attribute vec4 aWall;
uniform float uSqueeze, uKick;
${LAMP_GLSL}
varying vec3 vLight;
varying vec4 vWall;
varying vec3 vP, vN, vRest;
void main() {
  vRest = position;
  vP = position + aSqueeze * uSqueeze + aKick * uKick;
  vN = normal;
  vLight = daylight(vP, normal) * .78 + daylight(vP, -normal) * .26 + .08;
  vWall = aWall;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
  // In this cutaway the pulmonary trunk and the black ends of the
  // original cut must not obscure the lumen. Keep self-occlusion in a
  // separate depth interval, with the original perspective unchanged.
  gl_Position.z = .45 * gl_Position.z - .5 * gl_Position.w;
}`,
    fragmentShader: `
uniform float uReveal, uTravel;
varying vec3 vLight;
varying vec4 vWall;
varying vec3 vP, vN, vRest;
${LAMP_GLSL}${FILM_GLSL}${NOISE}
void main() {
  float opacity = uReveal * vWall.w;
  if (opacity < .002) discard;
  float d = vWall.x, tissue = vWall.y, u = vWall.z;
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
  // From the front the far end disappears *behind* the ventricle.
  // Reveal its full length as the two limbs separate in the side view.
  float lateral = smoothstep(.32, .64, abs(normalize(cameraPosition).x));
  opacity *= 1. - (1. - lateral) * smoothstep(118., 162., d);
  float fine = cloud(2.65 * vRest) - .5, broad = cloud(.48 * vRest) - .5;
  vec3 n = normalize(N + .044 * fine * vec3(-1., 1., .6) + .026 * broad * vec3(1., .8, -1.));
  vec3 light = vLight;
  vec3 base;
  float rough, coat;
  if (tissue < .5) {
    float wash = cloud(vec3((d - uTravel) * .071, u * 2.7, 3.4)) - .5;
    float current = cloud(vec3((d - uTravel) * .20, u * 6., wash)) - .5;
    float edge = smoothstep(.57, 1., abs(u));
    base = vec3(.31, .010, .005) * (1. + .61 * wash + .32 * current) * (1. - .62 * edge);
    n = normalize(n + .070 * current + .018 * fine);
    rough = .17;
    coat = .66 + .28 * edge;
    opacity *= .93;
  } else if (tissue < 1.5) {
    base = vec3(.15, .022, .012) * (.50 + .28 * broad + .23 * fine);
    rough = .24;
    coat = .21;
  } else if (tissue < 2.5) {
    float band = .5 + .5 * sin(u * 27. + .6 * broad);
    base = mix(vec3(.44, .116, .058), vec3(.74, .445, .25), .45 + .20 * band + .31 * fine + .31 * broad);
    rough = .32;
    coat = .50;
    opacity *= .95;
  } else {
    float streak = cloud(vRest * .68 + .03 * d) - .5;
    float fibre = cloud(vec3(vRest.xy * .55, d * 1.9)) - .5;
    base = vec3(.47, .142, .079) * (1. + .29 * broad + .35 * fine + .26 * streak + .21 * fibre);
    base += vec3(.09, .002, .001) * (1. - abs(dot(n, V)));
    rough = .29 + .075 * fine;
    coat = .99;
    opacity *= mix(.48, .83, pow(1. - abs(dot(n, V)), 2.));
  }
  gl_FragColor = vec4(filmed(base * light, vP, n, rough, coat), opacity);
}`,
  })
}
