import { Mesh, SphereGeometry, Vector3 } from 'three'
import { material, type Uniforms } from './surface'

const vertex = /* glsl */ `
  varying vec3 vP,vN,vQ,vEyeN;
  void main(){
    vP=(modelMatrix*vec4(position,1.)).xyz;
    vQ=position;
    vEyeN=normalMatrix*normal;
    vN=mat3(modelMatrix)*normal;
    gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
  }
`
const peaSkin = /* glsl */ `
varying vec3 vP,vN,vQ,vEyeN;
uniform float open;
void main(){
  vec3 n=normalize(vN),v=normalize(cameraPosition-vP),l=normalize(vec3(-.46,.79,.43));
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
  float line=bell(13.*x)*front*bell(y*.515);
  float crease=bell((rind.g-.53)*8.1)*peel.a*.48;
  vec3 skin=bump(vP,n,.023*peel.a+.007*rind.b+.0023*pit.r-.0029*crease+.014*edge-.019*line);
  float light=clamp(.465+.582*dot(skin,l),0.,1.);
  // Broad window through a thin, slightly waxy skin.
  float transmission=clamp(.36-.46*dot(n,l),0.,1.);
  float rim=pow(1.-clamp(dot(n,v),0.,1.),2.);
  vec3 c=mix(vec3(.126,.135,.066),vec3(.702,.775,.487),light*(.67+.33*light));
  c+=vec3(.103,.129,.061)*transmission*(.47+rim);
  c*=.892+.091*peel.a+.069*rind.g+.049*pit.b;
  c+=vec3(.105,.078,.044)*peel.a*light;
  c*=1.-.225*line-.046*crease;
  c=mix(c,vec3(.867,.825,.643)*(.79+.37*rind.r)*(.65+.49*light),hilum);
  c+=vec3(.149,.15,.11)*edge;
  float gloss=max(0.,dot(skin,normalize(l+v)));
  c+=vec3(.95,.963,.856)*(.62+.61*pit.a)*(.084*pow(gloss,10.)+.094*pow(gloss,49.));
  c+=vec3(.154,.166,.098)*rim*light;
  c*=.925-.13*smoothstep(0.,.18,open);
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
    const fold = 0.007 * Math.sin(5 * x + 8 * y + z) + 0.021 * Math.cos(4 * x + 3 * z - 3 * y)
    const half =
      1 +
      fold -
      0.018 * Math.exp(-186 * seam * seam - 1.79 * y * y) * z * z -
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
varying vec3 vP,vN,vQ,vEyeN;
uniform float transfer;
void main(){
 vec3 n=normalize(vEyeN);
 float u=vQ.x/3.3;
 float groove=vQ.y+.302-.107*u*u+.053*u;
 vec2 q=vec2(vQ.x,vQ.y+.117*vQ.z);
 vec4 chalk=field(q*vec2(1.6,3.7));
 vec4 starch=field(q*vec2(4.,47.)+.72*chalk.ar);
 vec4 detail=field(q*vec2(37.,41.));
 float channel=bell((groove+.028*chalk.b)*14.)*smoothstep(.19,.57,vQ.z);
 float chip=bell((u-.807)*9.)*(1.-smoothstep(-.52,-.185,vQ.y));
 vec3 m=bump((viewMatrix*vec4(vP,1.)).xyz,n,.011*chalk.a+.0038*starch.g+.0021*detail.r);
 vec3 l=normalize(vec3(.22,.84,.39)),h=normalize(l+vec3(0.,0.,1.));
 float key=clamp(.54+.53*dot(m,l),0.,1.);
 float through=pow(1.-abs(n.z),1.36);
 float belly=bell((vQ.y+.22+chalk.r*.09)*3.41)*bell((u-.08)*1.54);
 float cloud=smoothstep(.14,.85, .37*chalk.r+.16*starch.r+.15*detail.g+.42*belly);
 vec3 c=mix(vec3(.778,.674,.538),vec3(1.,.995,.946),.66*key+.34*cloud);
 c*=.85+.193*key+.034*chalk.a+.056*starch.g+.026*detail.r;
 c*=1.-.051*channel-.15*chip;
 c+=vec3(.18,.167,.153)*through;
 float lobe=max(dot(m,h),0.);
 c+=vec3(.94,.886,.81)*(.079*pow(lobe,19.)+.183*pow(lobe,72.))*(.67+.54*detail.a);
 gl_FragColor=vec4(c,(.861+.132*cloud+.079*through)*(1.-smoothstep(0.,.25,transfer)));
}`
/** Long-grain milled rice. The polar axis runs the full 6.6 mm of
 * the grain. A shallow ventral groove leads to the missing germ. */
export function rice(uniforms: Uniforms) {
  const geometry = new SphereGeometry(1, 92, 120)
  const xyz = geometry.attributes.position,
    p = new Vector3()
  for (let i = 0; i < xyz.count; i++) {
    p.fromBufferAttribute(xyz, i)
    const u = p.y,
      radius = Math.sqrt(Math.max(0, 1 - u * u))
    const flank = Math.pow(Math.max(0.00001, radius), -0.345)
    const y = -p.x * flank,
      z = p.z * flank
    const shoulder = 1 + 0.082 * u + 0.017 * Math.sin(6 * u + 2 * y) + 0.009 * Math.cos(10 * u + 6 * z)
    const notch = Math.exp(-((u - 0.83) ** 2) * 88 - (y + 0.52) ** 2 * 5.44 - 1.59 * z * z)
    const cy = 0.807 * y * shoulder + 0.107 * u * u - 0.053 * u + 0.215 * notch
    const groove = 0.068 * Math.exp(-((cy + 0.302 - 0.107 * u * u + 0.053 * u) ** 2) * 118)
    const belly = 0.679 * z * (shoulder - groove - 0.18 * notch + 0.013 * Math.sin(11 * y + 4 * u))
    p.set(3.3 * u - 0.16 * notch * radius, cy, belly)
    xyz.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  return new Mesh(geometry, material(uniforms, vertex, grainSkin, { transparent: true }))
}
