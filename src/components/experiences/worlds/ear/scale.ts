import { Mesh, SphereGeometry, Vector3 } from 'three'
import { material, type Uniforms } from './surface'

const vertex = /* glsl */ `
  varying vec3 vP,vN,vQ;
  void main(){
    vP=(modelMatrix*vec4(position,1.)).xyz;
    vQ=position;
    vN=mat3(modelMatrix)*normal;
    gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
  }
`
const peaSkin = /* glsl */ `
varying vec3 vP,vN,vQ;
uniform float open;
void main(){
  vec3 n=normalize(vN),v=normalize(cameraPosition-vP),l=normalize(vec3(-.48,.8,.36));
  vec2 q=vQ.xy-.34*vQ.z;
  vec2 q2=vQ.zy+.19*vQ.x;
  float axis=smoothstep(.04,.74,abs(dot(normalize(vQ),normalize(vec3(.34,.34,1.)))));
  vec4 peel=mix(field(q2*1.92),field(q*1.92),axis);
  vec4 rind=mix(field(q2*7.+peel.ga*.92),field(q*7.+peel.rg*.92),axis);
  vec4 pit=mix(field(q2*23.+rind.bg),field(q*24.+rind.ra),axis);
  // The seam between the cotyledons and the small, much paler hilum.
  float y=vQ.y,x=vQ.x+.194*sin(1.3*y)+.011*rind.a;
  float front=smoothstep(.22,2.94,vQ.z);
  float r=length(vec2(x*5.47,y*1.63));
  float hilum=(1.-smoothstep(.71,1.03,r+.23*pit.g))*front;
  float edge=bell((r-.91)*8.)*front;
  float line=bell(13.*x)*front*bell(y*.92);
  float crease=bell((rind.g-.53)*8.1)*peel.a*.48;
  vec3 skin=bump(vP,n,.023*peel.a+.009*rind.b+.003*pit.r-.009*crease+.014*edge-.014*line);
  float light=clamp(.43+.64*dot(skin,l),0.,1.);
  vec3 c=mix(vec3(.088,.11,.049),vec3(.577,.674,.284),light*light*.68+.26*light);
  c*=.882+.098*peel.a+.09*rind.g+.033*pit.b;
  c+=vec3(.082,.063,.017)*peel.a*light;
  c*=1.-.31*line-.085*crease;
  c=mix(c,vec3(.843,.764,.469)*(.76+.32*rind.r)*(.62+.58*light),hilum);
  c+=vec3(.17,.164,.095)*edge;
  float gloss=max(0.,dot(skin,normalize(l+v)));
  c+=vec3(.95,.963,.856)*(.56+.73*pit.a)*(.163*pow(gloss,17.)+.15*pow(gloss,65.));
  c+=vec3(.187,.211,.054)*pow(1.-clamp(dot(n,v),0.,1.),2.)*light;
  c*=.827-.13*smoothstep(0.,.18,open);
  gl_FragColor=vec4(c,1.-smoothstep(.0,.20,open));
}`

/** A single small garden pea modelled in the same units as the cochlea. */
export function pea(uniforms: Uniforms) {
  const geometry = new SphereGeometry(1, 120, 92)
  const xyz = geometry.attributes.position
  const p = new Vector3()
  for (let i = 0; i < xyz.count; i++) {
    p.fromBufferAttribute(xyz, i)
    const { x, y, z } = p
    const seam = x + 0.054 * Math.sin(4 * y)
    const seed = Math.exp(-7 * y * y - 140 * seam * seam)
    const fold = 0.01 * Math.sin(5 * x + 8 * y + z) + 0.022 * Math.cos(4 * x + 3 * z - 3 * y)
    const half =
      1 +
      fold -
      0.016 * Math.exp(-186 * seam * seam - 6 * y * y) * z * z -
      0.021 * Math.exp(-18 * seam * seam - 2 * y * y)
    const dent = Math.max(z, 0) ** 4 * (0.038 * seed + 0.039 * Math.exp(-5 * y * y - 36 * seam * seam))
    p.set(3.49 * x * half, 3.46 * y * half, 3.29 * (z * half - dent))
    xyz.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  const seed = new Mesh(geometry, material(uniforms, vertex, peaSkin, { transparent: true }))
  seed.rotation.set(0.25, 0.199, 0.97)
  seed.renderOrder = -2
  return seed
}

const grainSkin = /* glsl */ `
varying vec3 vP,vN,vQ;
uniform float transfer;
void main(){
 vec3 N=normalize(vN),v=normalize(cameraPosition-vP);
 vec2 q=vec2(vQ.x,vQ.y+.352*vQ.z);
 vec4 chalk=field(q*vec2(1.1,3.1));
 vec4 starch=field(q*vec2(4.,37.)+.431*chalk.ar);
 vec4 detail=field(q*vec2(26.,27.));
 vec3 wet=bump(vP,N,.013*chalk.a+.0038*starch.g+.003*detail.r);
 vec3 l=normalize(vec3(.398,.889,.656)),h=normalize(l+v);
 float key=clamp(.59+.51*dot(wet,l),0.,1.);
 vec3 c=mix(vec3(.677,.584,.426),vec3(1.,.991,.872),.5*key+.17*chalk.g+.16*starch.r+.16*detail.g);
 c*=.57+.46*key;
 c+=vec3(.843,.814,.716)*(.22*pow(max(dot(wet,h),0.),18.)+.26*pow(max(dot(wet,h),0.),86.));
 c+=vec3(.137,.118,.076)*pow(1.-abs(dot(N,v)),2.);
 c*=.84;
 gl_FragColor=vec4(c,1.-smoothstep(0.,.25,transfer));
}`
/** Long-grain milled rice. Use the same millimetre scale as the chain. */
export function rice(uniforms: Uniforms) {
  const geometry = new SphereGeometry(1, 78, 48)
  const xyz = geometry.attributes.position,
    p = new Vector3()
  for (let i = 0; i < xyz.count; i++) {
    p.fromBufferAttribute(xyz, i)
    const { x, y, z } = p
    const indent = Math.exp(-((x - 0.774) ** 2) * 36 - 12 * (y + 0.3) ** 2)
    const r =
      0.932 +
      0.016 * x -
      0.09 * Math.exp(-22 * z * z) * Math.max(0, y) +
      0.028 * Math.cos(11 * x + 4 * y) -
      0.19 * indent
    p.set(3.3 * x, 1.052 * y * r + 0.184 * x * x, 0.821 * z * r)
    xyz.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  return new Mesh(geometry, material(uniforms, vertex, grainSkin, { transparent: true }))
}
