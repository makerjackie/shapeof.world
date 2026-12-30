import * as T from 'three'
import { HAND, type Light } from './light'
import kitchen from './art/kitchen.webp?url'
import windowImage from './art/window.webp?url'

function fullScreen(fragmentShader: string, uniforms: { [name: string]: T.IUniform }) {
	const g = new T.BufferGeometry()
	g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
	const material = new T.ShaderMaterial({
		uniforms,
		depthTest: false,
		depthWrite: false,
		vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
		fragmentShader,
	})
	const mesh = new T.Mesh(g, material)
	mesh.frustumCulled = false
	return mesh
}
const ROOM =
	HAND +
	/* glsl */ `
varying vec2 vUv;
uniform sampler2D plate;
uniform float aspect, reveal, pan;
void main(){
  vec2 scale=min(vec2(1.),vec2(aspect/1.6,1.6/aspect));
  vec2 uv=(vUv-.5)*scale*vec2(1.,.835)+vec2(.5+pan+.115*(1.-scale.x),.487);
  vec3 room=texture2D(plate,uv).rgb;
  vec3 c=room*vec3(.98,.944,.914);
  c*=1.-vec3(.57,.67,.69)*handShade(.014);
  gl_FragColor=vec4(mix(c,tissue(vUv),smoothstep(.0,.74,reveal)),1.);
}
`
// Looking out from the cornea. Integrate a patch for each direction,
// darken the rim slightly and sample the same hand in both views.
const SIGHT =
	HAND +
	/* glsl */ `
varying vec2 vUv;
uniform sampler2D plate;
uniform float through, facets;
void main(){
  float aspect=uFraming.x/uFraming.y;
  vec2 size=uFraming.xy/min(uFraming.x,uFraming.y);
  vec2 uv=(vUv-.5)*size;
  float field=sqrt(size.x*size.y/634.);
  vec2 g=uv/field, stepSize=vec2(1.,1.732051);
  vec2 a=mod(g+.5*stepSize,stepSize)-.5*stepSize;
  vec2 b=mod(g,stepSize)-.5*stepSize;
  vec2 d=(dot(a,a)<dot(b,b))?a:b;
  float rim=max(abs(d.x),dot(abs(d),vec2(.5,.866025)))*2.;
  vec2 ray=uv-d*field*facets;
  vec2 screen=ray/size;
  float barrel=dot(screen,screen);
  vec2 view=screen*(1.+.36*barrel)*.84;
  vec2 frame=min(vec2(1.),vec2(aspect/1.6,1.6/aspect));
  vec2 p=view*frame+vec2(.5-.245*(1.-frame.x),.5);
  vec3 c=texture2D(plate,p,facets*4.1).rgb;
  vec2 focus=ray-vec2(.106*size.x,.081);
  float shadow=handAt(focus/1.09, .004+.017*facets);
  c*=1.-shadow*vec3(.749,.829,.853);
  c*=1.04-.32*barrel;
  c*=1.+facets*(.046-.078*rim-.181*smoothstep(.925,1.,rim));
  c+=facets*vec3(1.,.86,.56)*(.046*max(.0,d.y-d.x)+.016*smoothstep(.875,.998,rim));
  float enter=through*1.54-.5*sqrt(barrel);
  gl_FragColor=vec4(c,smoothstep(.0,1.,enter));
}
`
const POST = /* glsl */ `
varying vec2 vUv;
uniform sampler2D frame, z;
uniform float focus, aperture, reveal;
uniform vec2 pixel;
float depth(vec2 q) {
  float fraction=texture2D(z,q).x;
  return 6.4/(40.-39.84*fraction);
}
float noise(vec2 p) { return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec4 surface=texture2D(frame,vUv);
  vec3 c=surface.rgb;
  float d=depth(vUv);
  float r=clamp((abs(d-focus)-.26)*aperture,0.,13.)*(1.-reveal);
  // Defocus the thin vein pattern without smearing the torso behind the film.
  r*=mix(.46,1.,smoothstep(.78,.99,surface.a));
  // The room is already a thin-lens render. Keep out-of-focus background
  // samples from bleeding across the edges of sharp bristles and feet.
  if(d<34. && r>.52){
    float a=noise(floor(gl_FragCoord.xy)) * 6.283;
    vec2 v=vec2(cos(a),sin(a));
    vec3 s=c*c;
    float total=1.;
    for(int i=0;i<16;i++){
      vec2 p=vUv+pixel*v*r*sqrt((float(i)+.5)/16.);
      vec3 b=texture2D(frame,p).rgb;
      float w = (1.-.94*smoothstep(.01,.36,abs(d-focus)-abs(depth(p)-focus)))*(1.+2.3*smoothstep(.69,.98,b.g));
      s+=b*b*w; total+=w;
      v=mat2(-.73737,.67549,-.67549,-.73737)*v;
    }
    c=mix(c,sqrt(s/total),smoothstep(.52,1.2,r));
  }
  vec2 q=vUv-.5;
  c*=1.02-.42*dot(q,q);
  c+= (noise(gl_FragCoord.xy)-.5)*.012;
  gl_FragColor=vec4(c,1.);
}
`
export class Lens {
	private texture: T.Texture
	private window?: T.Texture
	readonly sight
	private windowReady = false
	private readonly ready: () => void
	private readonly fail: (e: unknown) => void
	private target = new T.WebGLRenderTarget(2, 2, { samples: 4, depthTexture: new T.DepthTexture(2, 2) })
	private screen = new T.Scene()
	private cam = new T.Camera()
	private pass = {
		frame: { value: this.target.texture },
		z: { value: this.target.depthTexture },
		focus: { value: 10 },
		pixel: { value: new T.Vector2() },
		aperture: { value: 2.6 },
		reveal: { value: 0 },
	}
	readonly room
	constructor(onReady: () => void, onError: (e: unknown) => void, { uHand, uFraming }: Light) {
		this.ready = onReady
		this.fail = onError
		this.sight = fullScreen(SIGHT, { uHand, uFraming, plate: { value: null }, through: { value: 0 }, facets: { value: 1 } })
		this.sight.renderOrder = 12
		this.sight.material.transparent = true
		this.sight.visible = false
		this.texture = new T.TextureLoader().load(kitchen, onReady, undefined, onError)
		this.room = fullScreen(ROOM, {
			uHand,
			uFraming,
			plate: { value: this.texture },
			aspect: { value: 1 },
			reveal: this.pass.reveal,
			pan: { value: 0 },
		})
		this.room.renderOrder = -1
		this.screen.add(fullScreen(POST, this.pass))
	}
	loadWindow() {
		if (this.window) return
		this.window = new T.TextureLoader().load(
			windowImage,
			() => {
				this.windowReady = true
				this.ready()
			},
			undefined,
			this.fail,
		)
		this.sight.material.uniforms.plate.value = this.window
	}
	lookOut(through: number, facets: number) {
		this.sight.visible = through > 0 && this.windowReady
		this.sight.material.uniforms.through.value = through
		this.sight.material.uniforms.facets.value = facets
		return through >= 1 && this.windowReady
	}
	resize(w: number, h: number) {
		this.target.setSize(w, h)
		this.pass.pixel.value.set(1 / w, 1 / h)
		this.room.material.uniforms.aspect.value = w / h
	}
	draw(
		gl: T.WebGLRenderer,
		scene: T.Scene,
		camera: T.PerspectiveCamera,
		focus: number,
		reveal: number,
		pan: number,
		zoom: number,
	) {
		this.room.material.uniforms.pan.value = pan
		this.pass.focus.value = focus
		this.pass.reveal.value = reveal
		this.pass.aperture.value = Math.min(this.target.width, this.target.height) * 0.00338 * Math.sqrt(zoom)
		gl.setRenderTarget(this.target)
		gl.render(scene, camera)
		gl.setRenderTarget(null)
		gl.render(this.screen, this.cam)
	}
	dispose() {
		this.texture.dispose()
		this.window?.dispose()
		this.target.dispose()
		this.screen.traverse((o) => {
			if (o instanceof T.Mesh) {
				o.material.dispose()
				o.geometry.dispose()
			}
		})
	}
}
