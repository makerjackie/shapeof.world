import * as T from 'three'
import type { Light } from './light'

/** Only the fly casts onto the fruit. Separate layer keeps the peach, its fuzz
 * and transparent membranes out of the shadow pass. */
export class Shadow {
	private camera = new T.OrthographicCamera(-3.9, 3.9, 3.9, -3.9, 0.1, 14)
	private depth = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false })
	private target = new T.WebGLRenderTarget(1024, 1024, { depthTexture: new T.DepthTexture(1024, 1024) })

	constructor(light: Light) {
		const c = this.camera,
			focus = new T.Vector3(0.54, 0.18, 0)
		c.position.copy(focus).addScaledVector(light.uLight.value, 7)
		c.lookAt(focus)
		c.updateMatrixWorld()
		c.layers.set(1)
		light.uLightSpace.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
		light.uShadow.value = this.target.depthTexture
	}
	draw(gl: T.WebGLRenderer, scene: T.Scene) {
		const kept = scene.overrideMaterial
		scene.overrideMaterial = this.depth
		gl.setRenderTarget(this.target)
		gl.render(scene, this.camera)
		scene.overrideMaterial = kept
	}
	dispose() {
		this.target.dispose()
		this.depth.dispose()
	}
}

export const SOFT = /* glsl */ `
uniform mat4 uLightSpace;
uniform sampler2D uShadow;
uniform vec3 uTips[6];
float blocked(vec3 p, float taper){
  vec3 s = (uLightSpace*vec4(p,1.)).xyz*.5+.5;
  if(any(greaterThan(abs(s.xy-.5), vec2(.491))))return 0.;
  float dist = 0., sum = 0.;
  vec2 d=vec2(.004,0.);
  mat2 turn = mat2(-.73737,.67549,-.67549,-.73737);
  for(int i=0;i<6;i++){
    float z = s.z-texture2D(uShadow,s.xy+d).x;
    if(z>.00048){ dist+=z; sum++; }
    d=turn*d;
  }
  float radius=.0012 + min(.027,taper*.158*dist/max(1.,sum));
  float result=0.;
  d=vec2(radius,0.);
  for(int i=0; i<12; i++){
    result+=smoothstep(.00038,.00086,s.z-texture2D(uShadow,s.xy+d*sqrt((float(i)+.5)/12.)).x);
    d=turn*d;
  }
  return result/12.;
}
float contact(vec3 p){
  vec3 v=uBody-p;
  float t=.46*exp(-dot(v.xz-vec2(.28,.0),v.xz-vec2(.28,.0))*.74 - max(.0,v.y-1.)*1.8);
  for(int i=0;i<6;i++) {
    vec3 d=uTips[i]-p;
    t+=.54*exp(-dot(d,d)*103.)+.22*exp(-dot(d,d)*17.);
  }
  return min(t,.85);
}
`
