import * as THREE from 'three'

/**
 * Drew Berry-inspired organic dark-field molecular material:
 * wrap diffuse + soft subsurface rim glow (Fresnel) + subtle cellular depth fog.
 * Works cleanly with InstancedMesh (instanceColor) for 60 FPS real PDB rendering.
 */
export function createOrganicMolecularMaterial(options?: {
  color?: string
  emissive?: string
  emissiveIntensity?: number
  roughness?: number
  metalness?: number
  transparent?: boolean
  opacity?: number
  rimColor?: string
  rimPower?: number
  rimStrength?: number
}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options?.color ?? '#d8dfe6'),
    emissive: new THREE.Color(options?.emissive ?? '#000000'),
    emissiveIntensity: options?.emissiveIntensity ?? 0,
    roughness: options?.roughness ?? 0.44,
    metalness: options?.metalness ?? 0.08,
    transparent: options?.transparent ?? false,
    opacity: options?.opacity ?? 1,
  })

  const rimColor = new THREE.Color(options?.rimColor ?? '#b4d8ea')
  const rimPower = options?.rimPower ?? 2.6
  const rimStrength = options?.rimStrength ?? 0.42

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimColor }
    shader.uniforms.uRimPower = { value: rimPower }
    shader.uniforms.uRimStrength = { value: rimStrength }

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRimColor;
        uniform float uRimPower;
        uniform float uRimStrength;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `
        vec3 vwDir = normalize(vViewPosition);
        float fres = pow(1.0 - max(dot(normalize(normal), vwDir), 0.0), uRimPower);
        gl_FragColor.rgb += uRimColor * fres * uRimStrength;
        #include <dithering_fragment>`,
      )
  }

  return mat
}

/** Soft translucent lipid vesicle membrane shader with subtle Fresnel edge luminescence. */
export function createVesicleMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color('#132430') },
      uRimColor: { value: new THREE.Color('#7ec2d8') },
      uGoldTint: { value: new THREE.Color('#ffd166') },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vObjPos;
      uniform float uTime;
      void main() {
        vObjPos = position;
        float wobble = sin(position.x * 2.4 + uTime * 1.1) * cos(position.y * 2.1 - uTime * 0.8) * 0.028;
        vec3 displaced = position + normal * wobble;
        vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vObjPos;
      uniform vec3 uCoreColor;
      uniform vec3 uRimColor;
      uniform vec3 uGoldTint;
      void main() {
        vec3 V = normalize(vViewPos);
        float ndv = max(dot(normalize(vNormalView), V), 0.0);
        float fresnel = pow(1.0 - ndv, 2.15);
        float lipidGrid = 0.5 + 0.5 * sin(vObjPos.x * 9.0) * sin(vObjPos.y * 9.0 + vObjPos.z * 7.0);
        vec3 col = mix(uCoreColor, uRimColor, fresnel * 0.92 + lipidGrid * 0.08);
        float topWarm = smoothstep(-0.4, 1.1, vObjPos.y) * fresnel;
        col += uGoldTint * topWarm * 0.34;
        float alpha = clamp(0.18 + fresnel * 0.68, 0.0, 0.88);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
}

/** Cytoplasm bokeh particle shader (depth-of-field soft discs). */
export function createBokehPointsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        vColor = aColor;
        vec3 p = position;
        p.x += sin(uTime * 0.16 + aPhase) * 0.35;
        p.y += cos(uTime * 0.14 + aPhase * 1.3) * 0.28;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(1.0, -mv.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (18.0 / dist), 1.5, 42.0);
        vAlpha = smoothstep(24.0, 8.0, dist) * (0.16 + 0.14 * sin(uTime * 0.6 + aPhase * 2.0));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float d = length(c);
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.08, d);
        float ring = smoothstep(0.48, 0.34, d) * smoothstep(0.18, 0.36, d) * 0.25;
        gl_FragColor = vec4(vColor, (soft * 0.72 + ring) * vAlpha);
      }
    `,
  })
}
