import * as THREE from 'three'

/**
 * Drew Berry-inspired organic dark-field molecular material:
 * wrap diffuse + soft subsurface rim glow (Fresnel) + subtle cellular depth fog.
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
  const rimPower = options?.rimPower ?? 2.4
  const rimStrength = options?.rimStrength ?? 0.48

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
        float ndv = max(dot(normalize(normal), vwDir), 0.0);
        float fres = pow(1.0 - ndv, uRimPower);
        float sss = pow(1.0 - ndv, 1.35) * 0.14;
        gl_FragColor.rgb += uRimColor * (fres * uRimStrength + sss);
        #include <dithering_fragment>`,
      )
  }

  return mat
}

/** Atmospheric backlit cytoplasmic abyss dome (eliminates flat pure-black void). */
export function createCytoplasmBackdropMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uTime;
      void main() {
        // Subtle off-axis teal-slate glow + warm lower-right cytoplasmic scatter
        float h = vDir.y * 0.5 + 0.5;
        float glowCore = exp(-length((vDir.xy - vec2(-0.08, 0.14)) * vec2(1.4, 1.7)) * 2.1);
        float glowWarm = exp(-length((vDir.xy - vec2(0.32, -0.18)) * vec2(1.8, 2.2)) * 2.4);
        float caust = 0.5 + 0.5 * sin(vDir.x * 7.0 + uTime * 0.12) * cos(vDir.y * 6.0 - uTime * 0.09);
        vec3 base = vec3(0.027, 0.036, 0.047); // #07090b lifted slightly in abyss
        vec3 teal = vec3(0.068, 0.145, 0.195);
        vec3 warm = vec3(0.145, 0.112, 0.065);
        vec3 col = base
          + teal * (glowCore * 0.85 + smoothstep(0.9, 0.15, h) * 0.22 + caust * 0.04)
          + warm * glowWarm * 0.28;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/** Soft luminous lipid vesicle bilayer shader with volumetric feathered rim & warm inner haze. */
export function createVesicleMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color('#0d2230') },
      uRimColor: { value: new THREE.Color('#7ecae0') },
      uGoldTint: { value: new THREE.Color('#ffd166') },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vObjPos;
      uniform float uTime;
      void main() {
        vObjPos = position;
        float wobble = sin(position.x * 2.2 + uTime * 1.15) * cos(position.y * 2.0 - uTime * 0.85) * 0.032;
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
      uniform float uTime;
      void main() {
        vec3 V = normalize(vViewPos);
        float ndv = max(dot(normalize(vNormalView), V), 0.0);
        // Feathered double-layer membrane shimmer
        float fresnelOuter = pow(1.0 - ndv, 1.75);
        float fresnelEdge = pow(1.0 - ndv, 4.2);
        float innerMist = pow(ndv, 1.6) * 0.18;
        float lipid = 0.5 + 0.5 * sin(vObjPos.x * 11.0 + uTime * 0.25) * cos(vObjPos.y * 11.0 - vObjPos.z * 9.0);
        vec3 col = mix(uCoreColor, uRimColor, fresnelOuter * 0.78 + lipid * 0.08 + innerMist);
        float topKey = smoothstep(-0.3, 1.0, vObjPos.y + vObjPos.x * 0.3);
        float botBounce = smoothstep(0.0, -1.1, vObjPos.y) * fresnelOuter;
        col += uGoldTint * (topKey * fresnelEdge * 0.52 + botBounce * 0.42);
        col += vec3(0.42, 0.76, 0.88) * fresnelOuter * 0.26;
        // Soften outer silhouette slightly so it reads as an organic bilayer, never a hard soap bubble
        float alpha = clamp(0.16 + fresnelOuter * 0.58 - fresnelEdge * 0.12 + innerMist * 0.4, 0.0, 0.82);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
}

/** Cytoplasm bokeh particle shader (soft out-of-focus depth-of-field discs). */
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
        p.x += sin(uTime * 0.14 + aPhase) * 0.45;
        p.y += cos(uTime * 0.12 + aPhase * 1.25) * 0.32;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(1.0, -mv.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (26.0 / dist), 2.0, 74.0);
        float farFade = smoothstep(28.0, 10.0, dist);
        float nearFade = smoothstep(1.5, 4.5, dist);
        vAlpha = farFade * nearFade * (0.20 + 0.14 * sin(uTime * 0.55 + aPhase * 2.0));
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
        float core = smoothstep(0.5, 0.04, d);
        float apertureRing = smoothstep(0.49, 0.36, d) * smoothstep(0.22, 0.36, d) * 0.28;
        gl_FragColor = vec4(vColor, (core * 0.66 + apertureRing) * vAlpha);
      }
    `,
  })
}
