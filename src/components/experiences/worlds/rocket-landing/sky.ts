import * as T from 'three'

import vaporData from './art/cloud-data.webp?url'
import cloudBank from './art/dawn.webp?url'
import { NOISE_GLSL } from './glsl'

// The sky plate stores log2(1 + 2 * radiance) / 4. Work in display space
// for the sky and distant water, including the shoulder around the rising sun.
export const AIR = /* glsl */ `
uniform float uTime;
uniform vec3 uSun;
uniform float uDip;
uniform sampler2D uCloud;
uniform float uLoaded;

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
  vec3 air = mix(vec3(.155,.148,.202),vec3(.78,.422,.315),smoothstep(.17,.60,value));
  air = mix(air,vec3(.99,.75,.50),smoothstep(.52,1.,value));
  air += (p-vec3(value))*vec3(.60,.16,.15);
  air = mix(air,high+vec3(.125,.125,.15)*(value-.29)*5.,cool*.48);
  air = mix(air,high,smoothstep(.19,.67,y)*.48);
  air *= .825+.175*exp(-3.2*abs(az));
  return mix(col, air, uLoaded);
}
vec3 scatter(float az) {
  return mix(vec3(.44,.37,.41),vec3(.98,.69,.48),exp(-2.75*abs(az)));
}
vec3 sunlight(vec3 rd) {
  float r = length(rd-uSun);
  vec3 col = vec3(1.0,0.68,0.36) * (0.47*exp(-10.*r) + 0.51*exp(-42.*r));
  col += vec3(1.0,0.83,0.50) * (0.52*exp(-99.*r) + 1.25*(1.0-smoothstep(0.0062,0.0069,r)));
  return col;
}
float grain() {
  return (rlHash12(gl_FragCoord.xy)-0.5)*0.017;
}
vec3 deepWater(float az, float y) {
  float sun = exp(-2.7*abs(az));
  vec3 color = mix(vec3(0.115,0.167,0.213),vec3(0.34,0.23,0.22),sun*0.92);
  color += vec3(0.32,0.22,0.16)*sun*exp(6.0*min(0.0,y));
  return color;
}
`

export type Atmosphere = ReturnType<typeof buildSky>['air']

export function buildSky(sun: T.Vector3, invalidate: () => void) {
	const loaded = { value: 0 }
	let ready = false
	// Even if the cloud plate is unavailable, leave the opening poster and
	// keep the simulation running with the procedural sky gradient.
	const reveal = () => {
		ready = true
		invalidate()
	}
	const vapor = new T.TextureLoader().load(vaporData, invalidate)
	const cloud = new T.TextureLoader().load(
		cloudBank,
		() => {
			loaded.value = 1
			reveal()
		},
		undefined,
		reveal,
	)
	const air = {
		uTime: { value: 0 },
		uSun: { value: sun },
		uDip: { value: 0 },
		uCloud: { value: cloud },
		uLoaded: loaded,
	}
	const inverse = new T.Matrix4()
	const geometry = new T.BufferGeometry()
	geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
	const material = new T.ShaderMaterial({
		uniforms: { ...air, uBank: { value: vapor }, inverseProjection: { value: inverse } },
		depthWrite: false,
		toneMapped: false,
		vertexShader: /* glsl */ `
      uniform mat4 inverseProjection;
      varying vec3 ray;
      void main(){
        ray = (inverseProjection * vec4(position.xy,1.,1.)).xyz * mat3(viewMatrix);
        gl_Position = vec4(position.xy,1.,1.);
      }
    `,
		fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      ${AIR}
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
        vec3 cloud = vec3(.118,.131,.19) + vec3(.14,.122,.124)*peak;
        cloud += vec3(.43,.164,.055) * peak*peak*(.19+.81*light);
        cloud += vec3(1.18,.67,.22)*glow*(.32+.68*light);
        vec3 color = mix(cloud, scatter(az),fog)+sun*(.10+.57*fog);
        return mix(behind, color, optical*.94);
      }
      void main() {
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
        gl_FragColor = vec4(color + grain(), 1.0);
      }
    `,
	})
	const mesh = new T.Mesh(geometry, material)
	mesh.frustumCulled = false
	mesh.renderOrder = 100
	return {
		mesh,
		air,
		get ready() {
			return ready
		},
		update(camera: T.PerspectiveCamera, time: number) {
			inverse.copy(camera.projectionMatrixInverse)
			air.uTime.value = time
			air.uDip.value = Math.sqrt((2 * Math.max(0, camera.position.y + 3.2)) / 6371000)
		},
		dispose() {
			cloud.dispose()
			vapor.dispose()
			geometry.dispose()
			material.dispose()
		},
	}
}
