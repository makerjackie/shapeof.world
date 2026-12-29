import * as T from 'three'

// One depth resolve. The mip chain supplies prefiltered rays for a small
// aperture disc, with the focal plane fixed to the working part of the shot.
export class Lens {
	// During the cutaway only, retain the opaque bed at the same camera
	// pose. This lets the section travel up through the cloth without a cut.
	private readonly shell = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
	readonly plate = new T.WebGLRenderTarget(1, 1, {
		samples: 4,
		generateMipmaps: true,
		minFilter: T.LinearMipmapLinearFilter,
		depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
	})
	private held?: T.FramebufferTexture
	private uniforms = {
		previous: { value: null as T.FramebufferTexture | null },
		blend: { value: 1 },
		outside: { value: null as T.Texture | null },
		reveal: { value: 0 },
		picture: { value: this.plate.texture },
		depths: { value: this.plate.depthTexture },
		view: { value: new T.Vector2() },
		focus: { value: 1 },
		near: { value: 1 },
		far: { value: 1 },
		closeUp: { value: 0 },
	}
	private material = new T.ShaderMaterial({
		uniforms: this.uniforms,
		depthTest: false,
		depthWrite: false,
		toneMapped: false,
		vertexShader: `varying vec2 p;
      void main(){ p=uv; gl_Position=vec4(position.xy,1.,1.); }`,
		fragmentShader: /* glsl */ `
      varying vec2 p;
      uniform vec2 view;
      uniform sampler2D picture, depths, outside;
      uniform float reveal, blend;
      uniform sampler2D previous;
      uniform float focus, near, far, closeUp;
      float hash(vec2 uv){return fract(52.982 * fract(dot(uv,vec2(.06711,.005837))));}
      float depthAt(vec2 uv){
        float z=texture2D(depths,uv).r;
        return near*far/(far-z*(far-near));
      }
      // A small contact shadow for the surfaces that nearly touch. Estimate
      // the local tangent plane first, so a flat, tilted face stays flat.
      float contact(float z, vec2 gradient) {
        float unit=.405*z/view.y;
        float span=mix(12.,.77,closeUp);
        float angle=6.283*hash(gl_FragCoord.xy);
        vec2 ray=vec2(cos(angle),sin(angle));
        float blocked=0.;
        for (int i=0; i<8; i++){
          float r=1.4+(float(i)+.5)*min(2.1,span*.039/unit);
          vec2 stepPx=ray*r;
          float delta=z-depthAt(p+stepPx/view);
          float lift=delta+clamp(dot(gradient,stepPx),-unit*r,unit*r);
          blocked += smoothstep(.18,1.17,lift/(r*unit))*(1.-smoothstep(.16*span,span,abs(delta)));
          ray=mat2(-.73737,.67549,-.67549,-.73737)*ray;
        }
        return 1.-blocked*mix(.056,.084,closeUp);
      }
      void main(){
        float d = texture2D(depths,p).r;
        float dist = near * far / (far - d*(far - near));
        vec2 gradient = vec2(dFdx(dist),dFdy(dist));
        float delta = abs(1. - focus/dist);
        // Keep the full width of the two steel toes in the same focal
        // slab as the eye. Only the distant cloth falls out of focus.
        float macro=smoothstep(.28,.51,closeUp)*(1.-smoothstep(.57,.783,closeUp));
        float plane=mix(mix(.18,.066,closeUp),dist>focus?.334:.215,macro);
        float blur=max(delta-plane,0.);
        float radius = (d>.999999 ? mix(4.7*(1.-closeUp),16.,macro) : min(12.,blur * mix(55.,104.,closeUp))) * min(view.x,view.y*1.35)/1200.;
        vec3 c = textureLod(picture,p,0.).rgb;
        if (radius>.45) {
          bool background = dist>focus && macro>.01;
          float level = max(0.,log2(radius*(background?.4:.78)));
          vec2 offset=vec2(.73,0.);
          vec3 blurred = vec3(0.);
          float weight=0.;
          for (int i=0;i<7;i++) {
            vec2 tap=p+offset*radius/view;
            vec4 sampleColor=textureLod(picture,tap,level);
            // Exclude samples containing even the edge of the steel or
            // thread. Testing a single depth tap misses that edge in a mip.
            float w=background?smoothstep(.985,1.,sampleColor.a):1.;
            weight+=w;
            blurred+=sampleColor.rgb*sampleColor.rgb*w;
            offset=mat2(.62349,.78183,-.78183,.62349)*offset;
          }
          // Prevent a sharp, bright foreground edge from bleeding onto
          // the darker, distant surface behind it.
          vec3 soft = weight>.05?sqrt(blurred/weight):c;
          if(dist>focus && !background) soft = min(soft,c*1.54+.045);
          c=mix(c,soft,smoothstep(.45,2.2,radius)*.97);
        }
        if (delta<.23 && radius<2.) c*=mix(1.,contact(dist,gradient),1.-smoothstep(.2,2.,radius));
        // An old lens loses a little light towards the film gate.
        vec2 corner = (p-vec2(.51,.5))*vec2(1.24,1.11);
        float vig=dot(corner,corner);
        c *= 1.-.5*vig-.37*vig*vig;
        c=(c-.19)*1.078+.176;
        c+=vec3(.012,.008,.004);
        c+=vec3(1.,.64,.24)*smoothstep(.68,1.,c.r)*.032;
        c+=.012*(hash(gl_FragCoord.xy)-.5);
        if(reveal>0. && reveal<1.) {
          float edge = .07+.76*p.y+.08*abs(p.x-.622);
          float inside = smoothstep(edge-.066,edge+.114,reveal);
          c = mix(texture2D(outside,p).rgb,c,inside);
        }
        if(blend<1.) {
          // A rotation can resize the canvas between exposures. Cover
          // the new viewport without stretching the old wheel or sample.
          vec2 scale=view/vec2(textureSize(previous,0));
          vec2 fit=scale/max(scale.x,scale.y);
          vec3 old=texture2D(previous,p*fit+.5*(1.-fit)).rgb;
          c=sqrt(mix(old*old,c*c,blend));
        }
        gl_FragColor=vec4(c,1.);
      }`,
	})
	private camera = new T.Camera()
	private quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.material)

	begin(gl: T.WebGLRenderer, reveal: number, inside: boolean) {
		const box = gl.getDrawingBufferSize(this.uniforms.view.value)
		const { plate } = this
		plate.setSize(box.x, box.y)
		// The section rises through the frame. The smoothstep in expose()
		// only mixes a strip. Shade each side up to the far edge of that
		// strip plus room for the largest aperture and its mip footprint.
		plate.scissorTest = reveal > 0 && reveal < 1
		if (plate.scissorTest) {
			const low = Math.max(0, Math.floor(((reveal - 0.114 - 0.07 - 0.05) / 0.76 - 0.05) * box.y))
			const high = Math.min(box.y, Math.ceil(((reveal + 0.066 - 0.07) / 0.76 + 0.05) * box.y))
			plate.scissor.set(0, inside ? 0 : low, box.x, inside ? high : box.y - low)
		}
		gl.setRenderTarget(plate)
	}
	// Only the exchanges with the two tabletop samples need a dissolve.
	// Save a resolved frame once. Never render two worlds through the fade.
	hold(gl: T.WebGLRenderer) {
		const { x, y } = gl.getDrawingBufferSize(new T.Vector2())
		if (this.held?.image.width !== x || this.held.image.height !== y) {
			this.held?.dispose()
			this.held = new T.FramebufferTexture(x, y)
			this.uniforms.previous.value = this.held
		}
		gl.copyFramebufferToTexture(this.held)
	}
	expose(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, progress: number, reveal: number, blend = 1, outer = false) {
		this.uniforms.blend.value = blend
		const u = this.uniforms
		u.reveal.value = reveal
		u.near.value = camera.near
		u.far.value = camera.far
		u.focus.value = camera.near / 0.035
		u.closeUp.value = progress
		// Resolve the two layers with the same aperture and antialiasing.
		// A dry outer layer would snap into focus at the first cut frame.
		if (outer) {
			this.shell.setSize(this.plate.width, this.plate.height)
			this.shell.scissorTest = true
			this.shell.scissor.copy(this.plate.scissor)
		}
		u.outside.value = outer ? null : this.shell.texture
		gl.setRenderTarget(outer ? this.shell : null)
		gl.render(this.quad, this.camera)
	}
	dispose() {
		this.held?.dispose()
		this.plate.dispose()
		this.shell.dispose()
		this.material.dispose()
		this.quad.geometry.dispose()
	}
}
