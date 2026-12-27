import * as THREE from 'three'
import { Batch } from './mesh'
import { compilePhantom, displayLayer, rasterLayer, releaseSections } from './sections'
import { heightAt, LAYER_STEP, sliceIndex, sliceRange, SLICE_COUNT } from './layers'
import type { Tissue } from './anatomy'

type LayerBounds = { value: THREE.Vector4 }
type VisibleTissue = Exclude<Tissue, 'section'>
const types: VisibleTissue[] = ['viscera', 'bone', 'lung', 'skin']

/** Local, view-dependent shading keeps the phantom distinct from the room's lighting. */
function tissueMaterial(name: VisibleTissue, bounds: LayerBounds) {
  return new THREE.ShaderMaterial({
    uniforms: { bounds },
    defines: { [name.toUpperCase()]: 1 },
    vertexColors: true,
    toneMapped: false,
    transparent: name !== 'viscera',
    depthWrite: name === 'bone' || name === 'viscera',
    vertexShader: `
      varying vec3 pigment;
      varying vec3 n;
      varying vec3 v;
      varying float height;
      varying vec3 objectPosition;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        pigment = color;
        n = normalMatrix * normal;
        v = -mv.xyz;
        height = position.y;
        objectPosition = position;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 pigment;
      varying vec3 n;
      varying vec3 v;
      varying float height;
      varying vec3 objectPosition;
      uniform vec4 bounds;

      float tissueHash(vec3 p) {
        p = fract(p * vec3(.1031,.1030,.0973));
        p += dot(p,p.zxy + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float speckle(vec3 p) {
        vec3 i = floor(p);
        vec3 u = fract(p);
        u = u*u*(3.-2.*u);
        vec2 axis = vec2(0.,1.);
        vec4 a = vec4(tissueHash(i), tissueHash(i+axis.yxx), tissueHash(i+axis.xyx), tissueHash(i+axis.yyx));
        vec4 b = vec4(tissueHash(i+axis.xxy), tissueHash(i+axis.yxy), tissueHash(i+axis.xyy), tissueHash(i+axis.yyy));
        vec4 c = mix(a,b,u.z);
        return mix(mix(c.x,c.y,u.x),mix(c.z,c.w,u.x),u.y) - .5;
      }

      void main() {
        float cut = min(height - bounds.x, bounds.y - height);
        if (cut < 0.) discard;
        vec3 N = normalize(n);
        vec3 eye = normalize(v);
        vec3 key = normalize(vec3(-.55,.72,.64));
        float rim = pow(1. - max(0., dot(N, eye)), 2.45);
        float light = max(0., dot(N, key));
        float bounce = max(0., dot(N, vec3(.644,-.438,.603)));
        float glint = pow(max(0., dot(N, normalize(key + eye))), 32.);
        vec3 teal = vec3(.21,.91,.94);
        float alpha = 1.;
        float scale = length(fwidth(objectPosition));
        float grain = (tissueHash(floor(objectPosition * 193.)) - .5) * (1. - smoothstep(.004,.011,scale));
        float localDepth = smoothstep(-.78,.69,objectPosition.z);
        float fill = .72 + .28 * localDepth;
        vec3 body = pigment * (.246 + .739 * light + .13 * bounce);
        #if defined(SKIN)
          float f = height / .036;
          float dist = abs(fract(f) - .5);
          float contour = 1. - smoothstep(.021,.092+fwidth(f)*.23, dist);
          float falloff = 1. - smoothstep(.56,1.3, fwidth(f));
          body = pigment * (.52 + rim * .91);
          alpha = .017 + .428 * rim + .03 * contour * falloff;
        #elif defined(LUNG)
          float mottling = speckle(objectPosition * 21.);
          float lobules = speckle(objectPosition * 62.);
          body *= fill * (1.05 + .46 * mottling + .19 * lobules + .071 * grain);
          body += teal * (.235 * rim + .031) + glint * .055;
          alpha = .481 + .348 * rim + .07 * lobules;
        #elif defined(BONE)
          float pores = speckle(objectPosition * 88.);
          float tint = speckle(objectPosition * 15.);
          body *= fill * (.977 + .16 * tint + .138 * pores + .037 * grain);
          body += vec3(.07,.175,.201) * rim + glint * .089;
          body += vec3(.062,.082,.093) * bounce;
          alpha = .903;
        #else
          float fibers = speckle(objectPosition * vec3(43.,16.,39.));
          body *= fill * (1.1 + .138 * fibers + .042 * grain);
          body += vec3(.134,.139,.171) * rim + glint * .126;
        #endif
        float line = 1. - smoothstep(.003, .015 + scale * .65, abs(height - bounds.z));
        float edge = (1. - smoothstep(.0,.017,cut)) * (1. - bounds.w);
        body += teal * (.47 * line + .44 * edge);
        alpha = min(1., alpha + .475 * line + .16 * edge);
        gl_FragColor = vec4(body, alpha);
        #include <colorspace_fragment>
      }
    `,
  })
}

const cols = 12, rows = 8, tileW = 160, tileH = 100

/** One small monochrome atlas contains the actual ninety-six sections. */
function atlasTexture() {
  const width = cols * tileW, height = rows * tileH
  const pixels = new Uint8Array(width * height)
  for (let i = 0; i < SLICE_COUNT; i++) {
    const layer = rasterLayer(i, tileW, tileH)
    const offset = Math.floor(i / cols) * tileH * width + i % cols * tileW
    for (let row = 0; row < tileH; row++) {
      pixels.set(layer.subarray(row * tileW, (row + 1) * tileW), offset + row * width)
    }
  }
  const atlas = new THREE.DataTexture(pixels, width, height, THREE.RedFormat)
  atlas.minFilter = atlas.magFilter = THREE.LinearFilter
  atlas.needsUpdate = true
  return atlas
}

function makePlanes(window: LayerBounds) {
  const positions = [], uvs = [], indices = [], levels = []
  for (let i = 0; i < SLICE_COUNT; i++) {
    const v = 4 * i
    const y = heightAt(i)
    positions.push(-1.6, y, -1, 1.6, y, -1, 1.6, y, 1, -1.6, y, 1)
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1)
    indices.push(v, v + 2, v + 1, v, v + 3, v + 2)
    levels.push(i, i, i, i)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('level', new THREE.Float32BufferAttribute(levels, 1))
  geometry.setIndex(indices)
  const atlas = atlasTexture()
  // Keep only the selected section at viewing resolution; the remaining thin
  // slices use one shared low-resolution atlas even when the user zooms in.
  const width = 448, height = 280, pixels = new Uint8Array(width * height)
  const highRes = new THREE.DataTexture(pixels, width, height, THREE.RedFormat)
  highRes.minFilter = highRes.magFilter = THREE.LinearFilter
  let previous = -1
  function select(index: number) {
    if (index === previous) return
    previous = index
    displayLayer(index, width, height, pixels)
    highRes.needsUpdate = true
  }
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    uniforms: {
      windowLevel: window,
      atlasGrid: { value: new THREE.Vector4(cols, rows, 1 / tileW, 1 / tileH) },
      sections: { value: atlas },
      activeSection: { value: highRes },
      phase: { value: 0 },
    },
    vertexShader: `
      uniform vec4 windowLevel;
      uniform vec4 atlasGrid;
      attribute float level;
      varying vec2 local;
      varying vec2 sampleUV;
      varying float opacity;
      varying float selected;
      varying float cap;
      void main() {
        float distanceToCut = min(level - windowLevel.x, windowLevel.y - level);
        selected = 1. - step(.5, abs(level - windowLevel.z));
        cap = float(level == windowLevel.y) - float(level == windowLevel.x);
        float dissolve = smoothstep(.08, .71, windowLevel.w);
        opacity = mix(.244,.051,dissolve) * (1. - smoothstep(0.,6.,distanceToCut))
          * (1. - smoothstep(.8, 1., windowLevel.w));
        local = uv;
        vec2 tile = vec2(mod(level, atlasGrid.x), floor(level / atlasGrid.x));
        // Texture starts with anterior rows. Positive z faces towards the observer.
        sampleUV = (tile + mix(atlasGrid.zw * .5, vec2(1.) - atlasGrid.zw * .5, vec2(uv.x, 1. - uv.y))) / atlasGrid.xy;
        if (distanceToCut < 0. || (selected < .5 && opacity < .008)) {
          gl_Position = vec4(2., 2., 2., 1.);
        } else {
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      }
    `,
    fragmentShader: `
      uniform sampler2D sections;
      uniform sampler2D activeSection;
      uniform vec4 windowLevel;
      uniform float phase;
      varying vec2 local;
      varying vec2 sampleUV;
      varying float opacity;
      varying float selected;
      varying float cap;
      void main() {
        float tone = selected < .5 ? texture2D(sections, sampleUV).r
          : texture2D(activeSection, vec2(local.x, 1. - local.y)).r;
        vec3 teal = vec3(.21,.96,.87);
        vec3 radiograph = vec3(.811,.944,1.) * pow(tone, 1.913);
        vec2 edge = min(local, 1. - local) * vec2(3.2, 2.);
        float nearest = min(edge.x, edge.y);
        float antialias = min(.026, fwidth(nearest));
        float frame = 1. - smoothstep(.002,.006 + antialias,nearest);
        float corner = (1. - smoothstep(.009,.017 + antialias,nearest)) * (1. - smoothstep(.089,.103,max(edge.x,edge.y)));
        float mask = smoothstep(.0, .1, tone);
        if (selected < .5) {
          float top = cap * (gl_FrontFacing ? 1. : -1.);
          float showCap = max(0.,top) * (1. - smoothstep(.61,.957,windowLevel.w));
          vec3 c = radiograph * vec3(.55,.91,1.) + (.12 + .45 * showCap) * teal * frame;
          float capAlpha = showCap * (.271 * mask + .269 * frame);
          gl_FragColor = vec4(c, opacity * (.048 + .952 * mask) + .085 * frame + capAlpha);
        } else {
          float initial = 1. - smoothstep(.0,.24,windowLevel.w);
          float stroke = max(corner,frame*.79);
          float pulse = .84 + .14 * sin(phase * 2.8);
          vec3 c = mix(radiograph, teal * pulse, stroke);
          float alpha = mix(.039 + .157 * mask, .83 + .17 * mask, initial);
          gl_FragColor = vec4(c, max(alpha, stroke));
        }
        #include <colorspace_fragment>
      }
    `,
  })
  const planes = new THREE.Mesh(geometry, material)
  planes.name = 'Axial image stack'
  planes.renderOrder = 9
  function dispose() {
    atlas.dispose()
    highRes.dispose()
    releaseSections()
  }
  return { planes, select, dispose }
}

export function createVolume() {
  const root = new THREE.Group()
  root.name = 'Thorax reconstruction'
  const batches = { skin: new Batch(), bone: new Batch(), lung: new Batch(), viscera: new Batch() }
  const bounds = { value: new THREE.Vector4() }, layers = { value: new THREE.Vector4() }
  compilePhantom((part, tissue, tint) => {
    if (tissue !== 'section') batches[tissue].add(part, tint)
  })
  const tissue = new THREE.Group()
  root.add(tissue)
  types.forEach((key, i) => {
    const mesh = batches[key].mount(tissue, tissueMaterial(key, bounds), key)
    mesh.renderOrder = i + 1
  })
  const { planes, select, dispose } = makePlanes(layers)
  root.add(planes)
  function update(t: number, stack: number, layer: number) {
    const [first, last] = sliceRange(stack, layer)
    const active = sliceIndex(layer), fraction = (last - first) / (SLICE_COUNT - 1)
    const lower = heightAt(first) - LAYER_STEP / 2
    const upper = heightAt(last) + LAYER_STEP / 2
    select(active)
    tissue.visible = first !== last
    bounds.value.set(lower, upper, heightAt(active), fraction)
    layers.value.set(first, last, active, fraction)
    planes.material.uniforms.phase.value = t
  }
  update(0, 0, .5)
  return { root, update, dispose }
}
