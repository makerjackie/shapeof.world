import * as T from 'three'
import { seeded, texture } from './workshop'

/**
 * A second camera reflected in the horizontal tangent plane of the puddle.
 * Only the street is visible to it. The puddle's height field distorts that
 * image in screen space, preserving parallax as the viewer orbits the car.
 */
export function makeAsphalt(surface: T.Object3D, mobile: boolean) {
  const mirror = new T.WebGLRenderTarget(1, 1, { depthBuffer: true, samples: 0 })
  const back = new T.PerspectiveCamera()
  const projection = new T.Matrix4()
  const gaze = new T.Vector3(), up = new T.Vector3()
  const random = seeded(9919)
  const grain = texture(512, 512, c => {
    const image = c.createImageData(512, 512)
    for (let i = 0; i < image.data.length; i += 4) {
      image.data[i] = random() * 255
      image.data[i + 1] = random() * 255
      image.data[i + 2] = random() * 255
      image.data[i + 3] = 255
    }
    c.putImageData(image, 0, 0)
  })
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.colorSpace = T.NoColorSpace
  grain.anisotropy = 4
  const uniforms = {
    time: { value: 0 }, depth: { value: .007 }, rain: { value: .3 },
    grain: { value: grain }, image: { value: mirror.texture },
    mirrorMatrix: { value: projection }, canReflect: { value: 0 },
    contact: { value: -3.5 }, light: { value: 1 },
  }
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 vPosition;
      varying vec2 street;
      void main() {
        vec4 wall = modelMatrix * vec4(position,1.);
        vPosition = wall.xyz;
        street = wall.xz;
        gl_Position = projectionMatrix * viewMatrix * wall;
      }
    `,
    fragmentShader: `
      uniform float time, depth, rain, canReflect, contact, light;
      uniform sampler2D image, grain;
      uniform mat4 mirrorMatrix;
      varying vec3 vPosition;
      varying vec2 street;
      float noise(vec2 v) {
        vec2 i = floor(v), f = fract(v);
        return texture2D(grain, (i + f*f*(3.-2.*f) + .5)/512.).r;
      }
      float ink(float signedDistance, float aa) { return 1.-smoothstep(-aa, aa, signedDistance); }
      float rings(vec2 p, float ts) {
        vec2 ix = floor(p);
        vec3 rnd = texture2D(grain, (ix + .5)/512.).xyz;
        vec2 q = fract(p) - .21 - .58 * rnd.xy;
        float t = fract(rnd.z + ts);
        float r = length(q);
        float a = t*.67 - r;
        return sin(69.*a)*smoothstep(-.036,.028,a)*(1.-t)*(1.-smoothstep(.03,.27,a))*(1.-smoothstep(.16,.38,r));
      }
      void main() {
        vec2 p = street;
        vec3 view = normalize(cameraPosition-vPosition);
        float h = max(.0,view.y);
        float d = distance(cameraPosition, vPosition);
        vec3 grit = texture2D(grain, p*.269).rgb;
        float grainy = noise(p*11.)*.42+grit.r*.36+noise(p*41.)*.22;
        float coarse = noise(p*1.42)*.41+noise(p*.37)*.43+noise(p*6.1)*.16;
        float puddle = length((p-vec2(.2,6.12)) / vec2(4.7,1.45))-.77-.29*coarse;
        float water = 1.-smoothstep(-.06,.12, puddle - 7.6*depth);
        float wet = mix(smoothstep(.28,.64,coarse + .11*rain),1.,water);
        float az = abs(p.y), ax = abs(p.x);
        float aa = clamp(fwidth(ax)*.57,.003,.11), bb = clamp(fwidth(az)*.57,.003,.12);
        float yellow = ink(abs(az-.133)-.056,bb)*(1.-ink(ax-2.55,aa));
        float bars = ink(ax-2.,aa)*ink(abs(mod(p.y+.407, .81)-.405)-.238,bb)*ink(az-6.22,bb);
        float line = ink(abs(az-3.25)-.062,bb)*ink(abs(mod(p.x+3.,6.)-3.)-1.55,aa)*(1.-ink(ax-3.65,aa));
        float stopbar = ink(abs(p.x+.0+sign(p.y)*3.33)-.167,aa)*ink(az-6.15,bb)*smoothstep(.12,.15,az);
        float edge = ink(abs(az-6.24)-.06,bb);
        float paint = max(max(bars, edge), max(line,stopbar));
        float wear = smoothstep(.22,.37,grainy*.82 + .18*coarse);
        vec3 streetColor = vec3(.024,.036,.05)*(.42+grainy+.29*coarse);
        streetColor *= .77+.23*smoothstep(.01,.39,abs(mod(az,.826)-.406));
        streetColor = mix(streetColor,vec3(.39,.49,.565)*(.74+.45*grainy),paint*wear);
        streetColor = mix(streetColor,vec3(.95,.54,.093),yellow*wear);
        float lx = mod(p.x-7.5+10.,20.)-10.;
        if(p.x>-22.5 && p.x< -2.5) lx = p.x+10.89;
        float lampDist = length(vec2(lx,p.y-4.6));
        float lit = mix(1.,light, 1.-smoothstep(6.,11.,abs(p.x-7.5)));
        streetColor += vec3(.25,.12,.04)*exp(-lampDist*lampDist*.077)*lit*(.4+paint);
        float drainDist = length((p - vec2(2.62,6.18))*vec2(.7,1.));
        float waves = sin(drainDist*52.+time*5.) * (1.-smoothstep(.15,.9,drainDist));
        float spray = rings(p*vec2(3.1,3.5),time*1.33)+.68*rings(p*vec2(5.1,4.7)+13.3,time*1.52);
        vec2 jitter = texture2D(grain,p*.026).rg-.5;
        vec2 rough = (.5-grit.rg)*.012 + (.5-grit.gb)*.019 + jitter*.02;
        float wake = 1.-smoothstep(.02,.8,abs(abs(p.y-4.8)-.8));
        float car = (1.-smoothstep(.0,3.7,abs(p.x-contact+1.4)))*wake;
        rough = mix(rough,(jitter*.006+vec2(spray*.008,waves*.004+spray*.015)*(.25+rain))*vec2(1.,1.4),wet*.95);
        rough += car * (grit.gb-.5)*.058 *water;
        vec4 projected = mirrorMatrix * vec4(vPosition,1.);
        vec2 uv = projected.xy/max(projected.w,.0001)*.5 + .5 + rough;
        vec3 skyColor = mix(vec3(.11,.21,.33), vec3(.31,.46,.61),1.-h);
        vec3 mirrored = skyColor;
        if (canReflect>.5) {
          vec2 b = vec2(.0007+(.002-.002*wet),.0025+(.011-.011*wet));
          mirrored = texture2D(image,uv).rgb*.46
              + texture2D(image,uv+b).rgb*.27 + texture2D(image,uv-b).rgb*.27;
        }
        float fresnel = .055+.876*pow(1.-h,3.);
        float gloss = clamp(fresnel*(.51+.55*wet) + .036*wet+.12*water,0.,.91);
        vec3 rgb = mix(streetColor, mirrored, gloss*(1.-.24*paint*(1.-water)));
        float nearby = length((p-vec2(7.5,4.31))*vec2(.93,1.));
        float spill = exp(-.173*nearby*nearby)*light;
        rgb += vec3(.25,.119,.028)*spill*(.26+.81*wet+.21*paint);
        rgb += vec3(.13,.21,.24)*max(0.,spray)*wet*(.29+rain);
        rgb += vec3(.165,.28,.32)*water*car*max(0.,grainy-.38);
        rgb *= .68+.32*smoothstep(0.,.29,6.5-az);
        rgb = mix(rgb, vec3(.09,.145,.225),smoothstep(27.,110.,d)*.48);
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const road = new T.Mesh(new T.PlaneGeometry(120, 13), mat)
  road.rotation.x = -Math.PI / 2
  road.name = 'Broken reflections on a wet crossing'
  surface.add(road)
  let reflectedAt = -10
  const hidden: boolean[] = []
  return {
    update(t: number, car: number, depth: number, wet: number, lamp: number) {
      uniforms.time.value = t; uniforms.contact.value = car; uniforms.depth.value = depth
      uniforms.rain.value = wet; uniforms.light.value = lamp
    },
    reflect(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera, level: number, omit: T.Object3D[], clock: number, moving: boolean) {
      const height = camera.position.y - level
      const px = camera.position.x
      const near = height > .04 && height < 15 && Math.abs(px) < 65 && Math.abs(camera.position.z) < 37
      uniforms.canReflect.value = near ? 1 : 0
      if (!near) { reflectedAt = -10; return }
      if (!moving && clock >= reflectedAt && clock - reflectedAt < (mobile ? 1/28 : 1/50)) return
      reflectedAt = clock
      const w = mobile ? 480 : 850
      mirror.setSize(w,Math.min(950,Math.round(w/camera.aspect)))
      camera.getWorldDirection(gaze)
      gaze.y *= -1
      up.set(0, 1, 0).applyQuaternion(camera.quaternion)
      up.y *= -1
      back.position.copy(camera.position)
      back.position.y = level - height
      back.up.copy(up)
      back.lookAt(gaze.add(back.position))
      back.projectionMatrix.copy(camera.projectionMatrix)
      back.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
      back.updateMatrixWorld()
      projection.multiplyMatrices(back.projectionMatrix, back.matrixWorldInverse)
      const dest = renderer.getRenderTarget()
      road.visible = false
      for (let i=0;i<omit.length;i++) { hidden[i] = omit[i].visible; omit[i].visible = false }
      try {
        renderer.setRenderTarget(mirror)
        renderer.render(scene,back)
      } finally {
        renderer.setRenderTarget(dest)
        road.visible = true
        for (let i=0;i<omit.length;i++) omit[i].visible = hidden[i]
      }
    },
    dispose() { mirror.dispose() },
  }
}
