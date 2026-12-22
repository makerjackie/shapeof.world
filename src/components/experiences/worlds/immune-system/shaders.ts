import * as THREE from 'three'

/**
 * Dark-field electron microscopy / medical-photography Fresnel rim material.
 * Supports optional organic vertex displacement so macrophages, dendritic cells,
 * and lymphocytes read as continuous living membranes rather than rigid primitives.
 */
export function createFresnelBioMaterial(opts: {
  coreColor: string
  rimColor: string
  power?: number
  intensity?: number
  opacity?: number
  transparent?: boolean
  depthWrite?: boolean
  pulseSpeed?: number
  pulseAmp?: number
  deformAmp?: number
  deformFreq?: number
  deformSpeed?: number
  lobeAmp?: number
  lobeBiasDir?: [number, number, number]
}): THREE.ShaderMaterial {
  const bias = opts.lobeBiasDir ?? [1, 0, 0]
  return new THREE.ShaderMaterial({
    transparent: opts.transparent ?? true,
    depthWrite: opts.depthWrite ?? false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uCore: { value: new THREE.Color(opts.coreColor) },
      uRim: { value: new THREE.Color(opts.rimColor) },
      uPower: { value: opts.power ?? 2.35 },
      uIntensity: { value: opts.intensity ?? 1.25 },
      uOpacity: { value: opts.opacity ?? 0.9 },
      uTime: { value: 0 },
      uPulseSpeed: { value: opts.pulseSpeed ?? 0 },
      uPulseAmp: { value: opts.pulseAmp ?? 0 },
      uDeformAmp: { value: opts.deformAmp ?? 0 },
      uDeformFreq: { value: opts.deformFreq ?? 3.0 },
      uDeformSpeed: { value: opts.deformSpeed ?? 0.85 },
      uLobeAmp: { value: opts.lobeAmp ?? 0 },
      uLobeBiasDir: { value: new THREE.Vector3(bias[0], bias[1], bias[2]).normalize() },
      uReach: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uDeformAmp;
      uniform float uDeformFreq;
      uniform float uDeformSpeed;
      uniform float uLobeAmp;
      uniform vec3 uLobeBiasDir;
      uniform float uReach;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      varying float vDisp;

      float organicDisp(vec3 dir, float t) {
        float w1 = sin(dir.x * uDeformFreq + t * uDeformSpeed) * cos(dir.y * (uDeformFreq + 0.7) - t * uDeformSpeed * 0.8);
        float w2 = sin(dir.z * (uDeformFreq * 1.45) + t * uDeformSpeed * 0.6) * sin((dir.x + dir.y) * uDeformFreq * 0.9);
        float lobes = pow(max(0.0, sin(dir.x * 3.1 + 0.3) * cos(dir.y * 2.9 - 0.2) * sin(dir.z * 3.2 + 0.5)), 2.0);
        // Phagocytic pseudopod arms reaching toward uLobeBiasDir
        float align = dot(dir, uLobeBiasDir);
        float cupRim = exp(-pow((align - 0.72) * 4.5, 2.0)) * uReach * 0.72;
        float pocket = -exp(-pow((align - 0.98) * 5.2, 2.0)) * uReach * 0.38;
        return uDeformAmp * (0.65 * w1 + 0.35 * w2) + uLobeAmp * lobes + cupRim + pocket;
      }

      void main() {
        vec3 dir = normalize(position);
        float baseR = length(position);
        float disp = (uDeformAmp > 0.0001 || uLobeAmp > 0.0001 || uReach > 0.001) ? organicDisp(dir, uTime) : 0.0;
        vec3 displaced = dir * (baseR + disp);

        // Approximate displaced normal via tangent finite differences
        vec3 ref = abs(dir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 t1 = normalize(cross(dir, ref));
        vec3 t2 = normalize(cross(dir, t1));
        float eps = 0.04;
        vec3 p1 = normalize(dir + t1 * eps);
        vec3 p2 = normalize(dir + t2 * eps);
        vec3 pos1 = p1 * (baseR + ((uDeformAmp > 0.0001 || uLobeAmp > 0.0001 || uReach > 0.001) ? organicDisp(p1, uTime) : 0.0));
        vec3 pos2 = p2 * (baseR + ((uDeformAmp > 0.0001 || uLobeAmp > 0.0001 || uReach > 0.001) ? organicDisp(p2, uTime) : 0.0));
        vec3 nLocal = normalize(cross(pos1 - displaced, pos2 - displaced));
        if (dot(nLocal, dir) < 0.0) nLocal = -nLocal;

        vLocalPos = displaced;
        vDisp = disp;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * nLocal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCore;
      uniform vec3 uRim;
      uniform float uPower;
      uniform float uIntensity;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uPulseSpeed;
      uniform float uPulseAmp;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      varying float vDisp;
      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewPos);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, uPower);
        float light = clamp(dot(N, normalize(vec3(0.45, 0.72, 0.58))) * 0.5 + 0.5, 0.0, 1.0);
        float backLight = clamp(dot(N, normalize(vec3(-0.6, -0.3, -0.7))) * 0.5 + 0.5, 0.0, 1.0);
        float grain = 0.90 + 0.10 * sin(vLocalPos.x * 16.0 + uTime * 0.5) * cos(vLocalPos.y * 14.0 - uTime * 0.4) * sin(vLocalPos.z * 13.0);
        float pulse = 1.0 + uPulseAmp * sin(uTime * uPulseSpeed);
        float tipBoost = smoothstep(0.05, 0.35, vDisp) * 0.32;
        vec3 col = uCore * (0.48 + 0.78 * light) * grain;
        col += uRim * (uIntensity * pulse * clamp(fresnel * 1.2 + tipBoost, 0.0, 1.25));
        col += uRim * 0.16 * pow(backLight, 2.2);
        float alpha = clamp(uOpacity * (0.66 + 0.34 * fresnel + 0.12 * tipBoost), 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
}

export function createBokehFieldMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute float aScale;
      attribute float aPhase;
      attribute vec3 aTint;
      varying float vAlpha;
      varying vec3 vTint;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        vTint = aTint;
        vec3 pos = position;
        pos.y += sin(uTime * 0.25 + aPhase) * 0.22;
        pos.x += cos(uTime * 0.19 + aPhase * 1.3) * 0.18;
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        float dist = max(1.5, -mvPos.z);
        gl_PointSize = clamp(aScale * uPixelRatio * 56.0 / dist, 1.8, 22.0);
        vAlpha = smoothstep(28.0, 3.5, dist) * (0.16 + 0.14 * sin(uTime * 0.75 + aPhase));
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying vec3 vTint;
      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = length(d);
        if (r > 0.5) discard;
        float falloff = smoothstep(0.5, 0.06, r);
        gl_FragColor = vec4(vTint, vAlpha * falloff * falloff);
      }
    `,
  })
}
