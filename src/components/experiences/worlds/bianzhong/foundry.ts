import * as T from 'three'

export const AZIMUTH = .459, ELEVATION = -.172, FOCUS = .845
export const RELEASE = 2.14
export const COOL = 8.6

// Unitless, time-compressed illustration. Heat is held while the core
// clears the mouth. The shader cools exposed edges before thick sections.
export function heat(seconds: number) {
  return 1-T.MathUtils.smoothstep(seconds,2.42,COOL)
}

// Coordinates of the four impressions in the open view. These are the
// original pieces, not copies. Three consecutive panels cross the pair
// of dragons. The fourth follows the curved band over the studs.
const displays: Record<number,number[]>={
  // horizontal, vertical, towards camera, yaw, tilt, roll, magnification, lift time
  9:  [-.745,-.425,.102, .51,.06,-.137,1.93,.194],
  10: [-.603, .189,.109, .49,.36, .126,1.90,.438],
  11: [ .643,-.377,.053,-.591,.12,-.216,2.04,.307],
  56: [ .549, .307,.037,-.55,.37, .132,1.89,.576],
}

// The matching relief catches the light as its own impression turns
// edge-on. Use the same four delays for the clay and the bronze.
export const glints = new T.Vector4(...[9,10,11,56].map(i=>displays[i][7]+.815))

const view = new T.Vector3().setFromSphericalCoords(1,Math.PI/2-ELEVATION,AZIMUTH)
const right = new T.Vector3(0,.96,.28).cross(view).normalize()
const vertical = new T.Vector3().crossVectors(view,right)
const cameraBasis = new T.Matrix4().makeBasis(right,vertical,view)

/** Turn the negative face towards the camera, tipping one side inwards
 * to rake the recesses with the light of the casting. */
export function impression(i: number, centre: T.Vector3, normal: T.Vector3) {
  const config=displays[i]
  if (!config) return
  const [x,y,z,yaw,tilt,roll,scale,delay]=config
  const dir=new T.Vector3(0,FOCUS,0).addScaledVector(right,x)
    .addScaledVector(vertical,y).addScaledVector(view,z).sub(centre)
  const tangent=new T.Vector3(0,1,0).cross(normal).normalize()
  const basis=new T.Matrix4().makeBasis(tangent,new T.Vector3().crossVectors(normal,tangent),normal)
  const transform=cameraBasis.clone().multiply(new T.Matrix4().makeRotationFromEuler(
    new T.Euler(tilt,yaw,roll,'YXZ'),
  )).multiply(basis.transpose())
  const rotation=new T.Vector4().setAxisAngleFromRotationMatrix(transform)
  return {dir,rotation,scale,delay}
}

