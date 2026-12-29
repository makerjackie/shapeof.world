import * as T from 'three'

import vaporData from './art/cloud-data.webp?url'
import cloudBank from './art/dawn.webp?url'
import weatherData from './art/weather-data.webp?url'
import type { View } from './camera'
import { STRATOSPHERE } from './stratosphere'
import { NOISE_GLSL } from './glsl'

// The sky plate stores log2(1 + 2 * radiance) / 4. Work in display space
// for the sky and distant water, including the shoulder around the rising sun.
export const AIR = /* glsl */ `
uniform float uTime;
uniform float uDawn;
uniform vec3 uSun;
uniform float uDip;
uniform sampler2D uCloud;
uniform float uLoaded;
// Pixel pitch, fraction occupied by the site header, and title layout.
// Zero in the last channel yields the unobstructed sky for stills and cards.
uniform vec4 uFrame;

float azimuth(vec3 rd) {
  vec2 d = normalize(rd.xz);
  vec2 s = normalize(uSun.xz);
  return atan(d.y*s.x - d.x*s.y, dot(d,s));
}
vec3 cloudColor(float az, float y) {
  vec2 uv = vec2(0.447 + az/2.35619, max(0.0,y)*1.22);
  // The bright edge is reflected in the sea. A low layer of mist hides the
  // original horizon. Altitude changes the angle to this layer during descent.
  vec3 p = texture2D(uCloud, uv).rgb;
  float value = dot(p, vec3(0.64,0.26,0.10));
  vec3 high = vec3(0.15,0.185,0.26);
  vec3 low = vec3(0.95,0.53,0.32);
  vec3 col = mix(low, high, smoothstep(-0.04,0.36,y));
  // Soft shoulder across the backlit cloud, without clipping green/yellow
  // independently. Tint the unlit underside with light from the open sky.
  float cool = 1.0-smoothstep(0.006,.22,p.r-p.b);
  vec3 air = mix(vec3(.129,.183,.266),vec3(.686,.523,.484),smoothstep(.17,.60,value));
  air = mix(air,vec3(.974,.773,.592),smoothstep(.52,1.,value));
  air += (p-vec3(value))*vec3(.26,.13,.08);
  air = mix(air,high+vec3(.125,.125,.15)*(value-.29)*5.,cool*.48);
  air = mix(air,high,smoothstep(.19,.67,y)*.48);
  air *= .825+.175*exp(-3.2*abs(az));
  float lit = .24+.76*exp(-abs(az)*2.3-abs(y-.043)*4.5);
  vec3 steel = vec3(.128,.192,.284) + vec3(.52,.48,.45)*smoothstep(.22,.82,value);
  return mix(col, mix(steel,air,lit), uLoaded);
}
vec3 scatter(float az) {
  return mix(vec3(.39,.457,.568),vec3(.981,.766,.581),exp(-3.55*abs(az)));
}
vec3 sunlight(vec3 rd) {
  float r = length(rd-uSun);
  vec3 col = vec3(1.0,0.68,0.36) * (0.47*exp(-10.*r) + 0.51*exp(-42.*r));
  col += vec3(1.0,0.83,0.50) * (0.52*exp(-99.*r) + 1.25*(1.0-smoothstep(0.0062,0.0069,r)));
  return col;
}
// Resolve both UI gradients in high precision. Stacking two translucent
// CSS gradients on 8-bit sky produced a repeating ordered pattern even
// over a constant colour. Dither just once, after blending. The sample
// stays locked to the screen when the camera stops.
vec3 develop(vec3 color) {
  float placement = uFrame.w;
  if (placement != 0.) {
    vec2 st = gl_FragCoord.xy * uFrame.xy;
    float top = 1. - st.y;
    float header = .43 * (1. - smoothstep(0.,uFrame.z,top));
    if (placement > 0.) {
      color = mix(color,vec3(.029,.047,.078),.81*(1. - smoothstep(-.035,.22,st.y)));
      float opacity = .92*(1. - smoothstep(-.045,placement,top));
      color = mix(color,vec3(.04,.064,.118),opacity);
    } else {
      float timing = -1.-placement;
      float shade = .75*(1.-smoothstep(-.06,.21,st.y)) + .32*(1.-smoothstep(-.04,.19,top));
      color = mix(color,vec3(.047,.064,.105),shade);
      float side = 1.-smoothstep(-.10,mix(.57,.62,timing),st.x);
      color = mix(color,mix(vec3(.043,.055,.09),vec3(.079,.056,.091),timing),mix(.835,.96,timing)*side);
    }
    color = mix(color,vec3(.02,.035,.047),header);
  }
  // Triangular noise has zero mean. No fixed screen matrix or animated grain.
  vec2 p = gl_FragCoord.xy;
  return color + (rlHash12(p) - rlHash12(p + vec2(17.3,49.9))) * (1.65 / 255.);
}
vec3 deepWater(float az, float y) {
  float sun = exp(-2.7*abs(az));
  vec3 color = mix(vec3(0.101,0.184,0.276),vec3(0.255,0.236,0.256),sun*0.875);
  color += vec3(0.268,0.209,0.161)*sun*sun*exp(6.0*min(0.0,y));
  return color;
}
`

export type Atmosphere = ReturnType<typeof buildSky>['air']

export function buildSky(sun: T.Vector3, invalidate: () => void) {
	const loaded = { value: 0 }
	let ready = false,
		disposed = false
	// Decode off the render path. Don't mark a map for upload until its own
	// frame – otherwise Three uploads all three on the first draw of the sky.
	const bitmap = typeof createImageBitmap === 'function'
	const loader = bitmap
		? new T.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
		: new T.ImageLoader()
	const pending: T.Texture[] = []
	let decoding = 0
	function release(image: ImageBitmap | HTMLImageElement | null) {
		if (!T.Cache.enabled && image && 'close' in image) image.close()
	}
	function plate(url: string, main = false) {
		const map = new T.Texture<ImageBitmap | HTMLImageElement | null>()
		map.flipY = !bitmap
		decoding++
		loader.load(
			url,
			(image: HTMLImageElement | ImageBitmap) => {
				decoding--
				if (disposed) return release(image)
				map.image = image
				pending.push(map)
				invalidate()
			},
			undefined,
			() => {
				decoding--
				// A failed plate must not leave the poster up forever.
				if (main && !disposed) {
					ready = true
					invalidate()
				}
			},
		)
		return map
	}
	const cloud = plate(cloudBank, true)
	const vapor = plate(vaporData)
	const air = {
		uTime: { value: 0 },
		uDawn: { value: 0 },
		uSun: { value: sun },
		uDip: { value: 0 },
		uCloud: { value: cloud },
		uLoaded: loaded,
		uFrame: { value: new T.Vector4(1, 1, 0, 0) },
	}
	const weather = plate(weatherData)
	weather.wrapS = weather.wrapT = T.RepeatWrapping
	const layers = new T.Vector4(),
		lightPath = new T.Vector4(),
		clearing = new T.Vector2()
	const inverse = new T.Matrix4()
	const geometry = new T.BufferGeometry()
	geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
	const material = new T.ShaderMaterial({
		uniforms: {
			...air,
			uBank: { value: vapor },
			inverseProjection: { value: inverse },
			weather: { value: weather },
			layers: { value: layers },
			lightPath: { value: lightPath },
			clearing: { value: clearing },
		},
		depthWrite: false,
		toneMapped: false,
		vertexShader: /* glsl */ `
      uniform mat4 inverseProjection;
      varying vec2 screen;
      varying vec3 ray;
      void main(){
        screen = vec2(.5+position.x*.5,.5-position.y*.5);
        ray = (inverseProjection * vec4(position.xy,1.,1.)).xyz * mat3(viewMatrix);
        gl_Position = vec4(position.xy,1.,1.);
      }
    `,
		fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      ${AIR}
      ${STRATOSPHERE}
      varying vec3 ray;
      uniform sampler2D uBank;
      // The bank texture is the integrated result of tracing sunlight through
      // 3D density. Read the separate light components in their local frame.
      vec3 billows(vec3 behind, vec3 sun, float az, float altitude, float range,
                   float base, float height, float offset, float width, float fog) {
        float v = (altitude + (cameraPosition.y - base)/range) / height;
        // Take derivatives before the edge test. Adjacent pixels must
        // select the same mip even when a quad straddles a layer boundary.
        vec2 uv = vec2(offset + az/width + uTime*4./range, v);
        vec3 p = texture2D(uBank,uv).rgb;
        if (v <= 0.0 || v >= 1.) return behind;
        float light = exp(-abs(az)*2.3);
        float optical = smoothstep(0.,.99,p.r) * smoothstep(0.,.035,min(v,1.-v));
        float peak = p.b;
        float glow = min(1.,p.g*(1.7+.5*light));
        vec3 cloud = vec3(.116,.156,.22) + vec3(.14,.122,.124)*peak;
        cloud += vec3(.29,.155,.095) * peak*peak*(.19+.81*light);
        cloud += vec3(1.06,.75,.48)*glow*(.32+.68*light);
        vec3 color = mix(cloud, scatter(az),fog)+sun*(.10+.57*fog);
        return mix(behind, color, optical*.94);
      }
      vec3 sunrise() {
        vec3 rd = normalize(ray);
        float az = azimuth(rd);
        float above = rd.y + uDip;
        float alt = min(1.0,uDip*26.);
        float a = rd.y + uDip*0.6;
        vec3 sky = cloudColor(az,a);
        vec3 sun = sunlight(rd);
        vec3 mist = scatter(az);

        float veil = exp(-abs(above)*64.);
        sky = mix(sky, mist, max(0.76 * veil,1.0-smoothstep(-.002,.013,a)));
        sky += sun;
        // Receding rows of breakers resolve into the mesh below 1 km.
        vec3 sea = deepWater(az,above);
        float row = log(0.004+abs(above));
        vec2 st = vec2(az*180., row*72.);
        float wave = rlNoise2(st + uTime*0.71) * 0.65 + rlNoise2(st*2.77-uTime) * 0.35;
        float spec = exp(-abs(az+0.052*(wave-0.5))*(26.+12.*alt));
        sea *= 0.71 + 0.46*wave;
        sea += spec * vec3(1.0,0.65,0.24)*(0.7+2.6*smoothstep(0.43,0.90,wave));
        sea = mix(sea, mist, exp(-abs(above)*(33.-alt*18.))*0.79);
        vec3 color = mix(sea,sky,smoothstep(-0.0012,0.0012,above));
        color = billows(color, sun, az, rd.y, 62000., 120., .032, .65, 1.15, .69);
        color = billows(color, sun, az, rd.y, 30000., 550., .069, .52, -1.57, .46);
        vec3 middle = billows(color, sun, az, rd.y, 14700., 1460., .148, .474, 1.61, .31);
        color = mix(color,middle,smoothstep(220.,1790.,cameraPosition.y));
        vec3 close = billows(color, sun, az, rd.y, 5600., 2650., .154, .54, -1.52, .17);
        color = mix(color,close,smoothstep(1380.,2700.,cameraPosition.y));
        if(lightPath.z>.0) {
          vec2 uv = vec2(az*.482+.69,a*.51-.09);
          vec3 ice = texture2D(weather,uv).rgb;
          vec3 skyBlue=mix(vec3(.488,.646,.803),vec3(.094,.215,.364),smoothstep(.001,.65,a));
          skyBlue += (vec3(.92,.9,.854)-skyBlue)*(.236*ice.r+.63*ice.b);
          vec3 cool = color*vec3(.73,.935,1.09)+vec3(.020,.051,.067);
          color=mix(color,mix(cool,skyBlue,smoothstep(.07,.37,a)),lightPath.z);
        }
        // As the spray clears, the first light reaches the cloud edges.
        color += uDawn * (sun * .19 + color * vec3(.157, .132, .092) *
                          exp(-2.6*abs(az)-3.*abs(above)));
        return color;
      }
      void main(){
        float upper = layers.x+layers.y;
        float down = layers.z+layers.w;
        vec3 color = vec3(0.);
        if(upper+down<1.) color = sunrise()*max(0.,1.-upper-down);
        if(upper>.0) color += limb(screen,layers.x/upper)*upper;
        if(down>.0) color += aboveStorm(screen,layers.w/down)*down;
        // Let warm whites roll off together rather than clipping individual
        // channels at the rim of the sun.
        float peak = max(max(color.r,color.g),color.b);
        if(peak > .91) {
          float shoulder = 1. - .09*exp(-11.111*(peak-.91));
          color = shoulder*mix(color/peak,vec3(1.),smoothstep(.94,2.74,peak));
        }
        gl_FragColor = vec4(develop(color), 1.0);
      }
    `,
	})
	const mesh = new T.Mesh(geometry, material)
	mesh.frustumCulled = false
	mesh.renderOrder = 100
	return {
		mesh,
		air,
		get decoding() {
			return decoding > 0
		},
		get ready() {
			return ready
		},
		upload(renderer: T.WebGLRenderer) {
			const map = pending.shift()
			if (!map) return false
			map.needsUpdate = true
			renderer.initTexture(map)
			if (map === cloud) {
				loaded.value = 1
				ready = true
			}
			return true
		},
		update(camera: T.PerspectiveCamera, v: View, ship: T.Vector2) {
			const { time } = v
			layers.set(v.space, v.high, v.glide, v.flyby)
			lightPath.set(camera.aspect, v.drift, v.cold, v.close)
			clearing.copy(ship)
			inverse.copy(camera.projectionMatrixInverse)
			air.uTime.value = time
			air.uDawn.value = v.dawn
			air.uDip.value = Math.sqrt((2 * Math.max(0, camera.position.y + 3.2)) / 6371000)
		},
		dispose() {
			disposed = true
			for (const map of [cloud, weather, vapor]) {
				release(map.image)
				map.dispose()
			}
			geometry.dispose()
			material.dispose()
		},
	}
}
