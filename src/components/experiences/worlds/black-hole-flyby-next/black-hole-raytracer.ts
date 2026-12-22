export type RaytracerParams = {
  /** Camera radial distance in Schwarzschild radii r / r_s (= r / 2M). */
  radiusRs: number
  /** Dimensionless Kerr spin a_* ∈ [0, 0.998]. */
  spin: number
  /** Orbital azimuth angle in radians. */
  yaw: number
  /** Polar elevation angle above equatorial disk in radians. */
  pitch: number
  /** Visual disk characteristic temperature in Kelvin. */
  diskTempK: number
  /** 1 = general-relativistic geodesic bending, 0 = Euclidean straight light. */
  lensing: boolean
  /** 1 = relativistic Doppler beaming + frequency shift, 0 = symmetric disk. */
  doppler: boolean
  /** EHT 1.3 mm telescope PSF blur factor ∈ [0, 1]. */
  ehtBlur: number
  /** Global exposure multiplier. */
  exposure: number
  /** Animation phase clock in seconds. */
  time: number
  /** Vertical field of view multiplier (1 = default cinema framing). */
  zoomScale?: number
  /** Optional horizontal screen offset for hero framing (fraction of viewport width). */
  centerOffsetX?: number
  /** Optional vertical screen offset for hero framing (fraction of viewport height). */
  centerOffsetY?: number
  /** Disk overall opacity multiplier. */
  diskIntensity?: number
  /** Optional camera roll angle in radians. */
  roll?: number
}

export type RaytracerDebugStats = {
  fps: number
  renderScale: number
  width: number
  height: number
  usesFloatFbo: boolean
  isSoftwareRenderer: boolean
  rendererName: string
}

const FULLSCREEN_VERTEX = `#version 300 es
precision highp float;

const vec2 VERTS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);

out vec2 vUv;

void main() {
  vec2 pos = VERTS[gl_VertexID];
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`

const GEODESIC_FRAGMENT = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform float uRadiusM;
uniform float uSpin;
uniform float uIscoM;
uniform float uHorizonM;
uniform float uYaw;
uniform float uPitch;
uniform float uRoll;
uniform float uFovRad;
uniform float uDiskTempK;
uniform float uLensing;
uniform float uDoppler;
uniform float uEhtWeight;
uniform float uDiskIntensity;
uniform float uCenterOffsetX;
uniform float uCenterOffsetY;
uniform float uEncodeHdr;
uniform int uMaxSteps;

const float DISK_OUTER_M = 28.0;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), u.x),
      mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), u.x),
      u.y
    ),
    mix(
      mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), u.x),
      mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), u.x),
      u.y
    ),
    u.z
  );
}

float fbm2(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    sum += amp * vnoise2(p);
    p = rot * p * 2.05 + vec2(11.3, 7.1);
    amp *= 0.5;
  }
  return sum;
}

float fbm3(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * vnoise3(p);
    p = p * 2.06 + vec3(5.2, -3.7, 9.1);
    amp *= 0.5;
  }
  return sum;
}

// Linear-ish HDR Planckian blackbody color fit.
vec3 blackbodyColor(float tempK) {
  float t = clamp(tempK, 1200.0, 28000.0) * 0.01;
  vec3 c;
  if (t <= 66.0) {
    c.r = 1.0;
    c.g = clamp((99.4708 * log(max(t, 1.0)) - 161.1196) / 255.0, 0.0, 1.0);
    c.b = t <= 19.0 ? 0.0 : clamp((138.5177 * log(max(t - 10.0, 1.0)) - 305.0448) / 255.0, 0.0, 1.0);
  } else {
    c.r = clamp((329.6987 * pow(t - 60.0, -0.1332)) / 255.0, 0.0, 1.0);
    c.g = clamp((288.1222 * pow(t - 60.0, -0.0755)) / 255.0, 0.0, 1.0);
    c.b = 1.0;
  }
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

// Deep obsidian cosmic background with delicate swirling nebula wisps and jewel pinpoint stars.
vec3 sampleSky(vec3 dir) {
  vec3 d = normalize(dir);
  mat3 galRot = mat3(
    0.88, -0.43, 0.19,
    0.45,  0.88, -0.14,
   -0.11,  0.21,  0.97
  );
  vec3 g = galRot * d;

  // Velvety dark space floor so the golden accretion disk & photon ring blaze dramatically.
  vec3 col = vec3(0.00045, 0.00065, 0.0012);

  // Subtle high-contrast Milky Way dust filaments (restrained so sky never looks washed out).
  float band = exp(-abs(g.y) * 6.0);
  float wideHalo = exp(-abs(g.y) * 2.2);
  float n1 = fbm3(g * 4.6 + vec3(1.4, -0.6, 2.7));
  float n2 = fbm3(g * 10.5 + vec3(n1 * 1.6));
  float dustRift = smoothstep(0.32, 0.66, fbm3(g * 7.8 + vec3(-2.3, 0.8, 1.1)));

  vec3 warmDust = vec3(0.095, 0.075, 0.058);
  vec3 coolMist = vec3(0.032, 0.048, 0.078);
  float galCore = pow(max(0.0, dot(g, normalize(vec3(0.35, 0.02, -0.94)))), 5.0);
  vec3 mw = mix(coolMist, warmDust, smoothstep(0.30, 0.78, n1 + galCore * 0.45));
  mw *= pow(n2, 1.35) * (1.0 - 0.72 * dustRift * band);
  col += mw * (band * 0.36 + wideHalo * 0.09 + galCore * band * 0.28);

  // Crisp subtle nebula clouds that stretch cleanly into delicate Einstein arcs around the shadow.
  float wisp = fbm3(d * 3.8 + vec3(4.0, 1.7, -2.5));
  float wispMask = smoothstep(0.52, 0.86, wisp) * exp(-abs(g.y) * 1.5);
  col += vec3(0.020, 0.022, 0.028) * wispMask;

  // Dim stars & nebula in EHT 1.3 mm radio simulation mode (radio sky is dark at 230 GHz).
  float skyGain = 1.0 - 0.92 * uEhtWeight;

  // Cube-projected pinpoint stars (zero pole pinching).
  vec3 ad = abs(d);
  vec2 suv;
  float faceId;
  if (ad.x >= ad.y && ad.x >= ad.z) {
    suv = d.yz / ad.x;
    faceId = d.x > 0.0 ? 1.0 : 2.0;
  } else if (ad.y >= ad.x && ad.y >= ad.z) {
    suv = d.xz / ad.y;
    faceId = d.y > 0.0 ? 3.0 : 4.0;
  } else {
    suv = d.xy / ad.z;
    faceId = d.z > 0.0 ? 5.0 : 6.0;
  }

  for (int layer = 0; layer < 3; layer++) {
    float scale = layer == 0 ? 84.0 : (layer == 1 ? 168.0 : 300.0);
    vec2 p = suv * scale + vec2(faceId * 19.3 + float(layer) * 41.7, faceId * 11.1);
    vec2 cell = floor(p);
    vec2 f = fract(p) - 0.5;
    float rnd = hash12(cell);
    float threshold = layer == 0 ? 0.992 : (layer == 1 ? 0.985 : 0.976);
    if (rnd > threshold) {
      vec2 jitter = vec2(hash12(cell + 13.7), hash12(cell + 29.1)) - 0.5;
      float dist = length(f - jitter * 0.62);
      float bright = (rnd - threshold) / (1.0 - threshold);
      float size = layer == 0 ? 0.072 : (layer == 1 ? 0.056 : 0.044);
      float core = exp(-dist * dist / (size * size * 0.22));
      float tempPick = hash12(cell + 71.9);
      vec3 starCol = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.94, 0.84), tempPick);
      if (tempPick > 0.88) starCol = vec3(1.0, 0.72, 0.48);
      float boost = layer == 0 ? 2.4 : (layer == 1 ? 1.35 : 0.75);
      col += starCol * core * bright * bright * boost;
    }
  }

  return col * skyGain;
}

// Effective Kerr gravitational acceleration (M = 1, r_s = 2).
// Exact Schwarzschild limit at a_*=0: a = -1.5 * h^2 * x / r^5.
// Smooth Bardeen-calibrated spin coupling produces the D-shaped shadow shift.
vec3 geodesicAccel(vec3 pos, vec3 vel, float spin) {
  float r2 = dot(pos, pos);
  float r = sqrt(max(r2, 0.04));
  vec3 h = cross(pos, vel);
  float h2 = dot(h, h);

  float hLen = sqrt(max(h2, 1e-8));
  float uz = clamp(-h.y / hLen, -1.0, 1.0);
  float kKerr = clamp(1.0 - 0.44 * spin * uz - 0.08 * spin * spin * uz * uz, 0.44, 1.52);

  float invR5 = 1.0 / (r2 * r2 * r);
  vec3 accel = -1.5 * kKerr * h2 * pos * invR5;

  // Gentle Lense-Thirring frame-dragging swirl near the ergosphere (r < 12M).
  if (spin > 0.001 && r < 12.0) {
    vec3 jAxis = vec3(0.0, 1.0, 0.0);
    float invR3 = 1.0 / (r2 * r);
    vec3 lt = cross(jAxis, vel) * (0.20 * spin * invR3);
    float eqFade = smoothstep(12.0, 3.0, r);
    accel -= lt * eqFade;
  }

  return accel;
}

// Volumetric + thin-sheet accretion disk emission at position pos for ray moving along rayDir.
vec4 evaluateDisk(vec3 pos, vec3 rayDir, float isThinCrossing, float orderBoost) {
  float r = length(pos.xz);
  float rIn = uIscoM;
  // In EHT 1.3 mm mode, synchrotron emission concentrates closer to the photon ring (r ~ 3-9M).
  float rOut = mix(DISK_OUTER_M, 10.2, uEhtWeight);

  float innerEdge = smoothstep(rIn * 0.88, rIn * 1.18, r);
  float outerEdge = 1.0 - smoothstep(rOut * 0.42, rOut, r);
  float radialMask = innerEdge * outerEdge;
  if (radialMask <= 0.001) return vec4(0.0);

  // Flared vertical thickness profile.
  float diskH = 0.085 + 0.024 * r * (1.0 - smoothstep(rOut * 0.45, rOut, r));
  float yNorm = abs(pos.y) / max(diskH, 0.02);
  float vertMask = isThinCrossing > 0.5 ? 1.0 : exp(-yNorm * yNorm * 2.1);
  if (vertMask <= 0.004) return vec4(0.0);

  // Normalized Novikov-Thorne radial emissivity F(r) peaking just outside r_ISCO.
  float x = max(r / max(rIn, 1.05), 1.001);
  float ntRaw = pow(x, -2.6) * (1.0 - 0.84 * inversesqrt(x));
  float ntFlux = clamp(ntRaw * 5.0, 0.0, 1.75);
  float hotRim = exp(-max(0.0, r - rIn * 1.06) * 0.48) * smoothstep(rIn * 0.90, rIn * 1.10, r);

  // Differential Keplerian shear spiral coordinates (seamless sin/cos, zero atan seam).
  float omega = 1.0 / (pow(max(r, 1.0), 1.45) + uSpin);
  float phi = atan(pos.z, pos.x);
  float speedVis = 2.6;
  float twist = phi - omega * uTime * speedVis * 2.8 - 2.35 * log(max(r, 0.5));
  float twist2 = phi - omega * uTime * speedVis * 1.75 - 4.8 * log(max(r, 0.5));

  vec2 uv1 = vec2(cos(twist), sin(twist)) * (1.55 + r * 0.16);
  vec2 uv2 = vec2(cos(twist2 * 2.0), sin(twist2 * 2.0)) * (2.6 + r * 0.24);
  float nA = fbm2(uv1 + vec2(r * 0.22, -uTime * 0.032));
  float nB = fbm2(uv2 + vec2(nA * 0.95, r * 0.42));

  // Rich glowing plasma striations with crisp dark magnetorotational gaps.
  float ringFreq = 3.25 * r - uTime * 0.24 + nA * 2.8;
  float fineRings = 0.48 + 0.52 * sin(ringFreq);
  float fineRings2 = 0.62 + 0.38 * sin(ringFreq * 2.15 + nB * 3.1);

  float filaments = smoothstep(0.22, 0.86, nA * 0.60 + nB * 0.54);
  float density = (0.24 + 1.12 * filaments) * (0.50 + 0.58 * fineRings) * (0.72 + 0.36 * fineRings2);
  float outerFalloff = pow(max(0.0, 1.0 - (r - rIn) / max(rOut - rIn, 1.0)), 1.55);
  density *= mix(0.55, 1.28, outerFalloff);

  // Prograde velocity tangent: left side (-x) moves toward +z camera -> blue-white Doppler boost.
  vec3 vDir = normalize(vec3(pos.z, 0.0, -pos.x));
  float beta = clamp(1.0 / (sqrt(max(r, 1.25)) + 0.25 * uSpin), 0.0, 0.68);
  float gammaInv = sqrt(max(0.08, 1.0 - beta * beta));
  float cosTheta = dot(vDir, -normalize(rayDir));

  float gravShift = sqrt(max(0.16, 1.0 - 1.85 / max(r, 1.95)));
  float g = uDoppler > 0.5
    ? gravShift * (gammaInv / max(0.22, 1.0 - beta * cosTheta))
    : gravShift * 0.94;

  // Molten gold -> fiery orange-amber -> deep crimson palette with incandescent inner peak.
  float baseTemp = uDiskTempK * mix(0.42, 1.32, clamp(pow(ntFlux, 0.30), 0.0, 1.0));
  baseTemp += uDiskTempK * 0.28 * hotRim;
  float obsTemp = baseTemp * mix(1.0, pow(max(g, 0.22), 0.96), uDoppler > 0.5 ? 1.0 : 0.0);
  vec3 plasmaCol = blackbodyColor(obsTemp);

  if (uDoppler > 0.5) {
    // Rich golden-white approaching highlight (with crisp electric cyan tint only on hotter Cyg X-1!).
    float hotBoost = smoothstep(1.18, 1.85, g);
    vec3 peakTint = uDiskTempK > 7500.0 ? vec3(0.76, 0.89, 1.0) : vec3(1.0, 0.91, 0.72);
    plasmaCol = mix(plasmaCol, peakTint, hotBoost * 0.45);
    // Warm amber saturation in mid-disk so gold stays molten instead of milky beige.
    plasmaCol = mix(plasmaCol, vec3(1.0, 0.48, 0.09), smoothstep(0.65, 1.18, g) * 0.26 * (1.0 - hotBoost * 0.7));
    // Deep crimson ember on receding right limb.
    float redShift = smoothstep(0.92, 0.42, g);
    plasmaCol = mix(plasmaCol, vec3(0.92, 0.16, 0.03), redShift * 0.56);
  } else {
    plasmaCol = mix(vec3(0.98, 0.28, 0.04), vec3(1.0, 0.82, 0.46), clamp(ntFlux * 0.62 + hotRim * 0.42, 0.0, 1.0));
  }

  // Beaming radiance ~ g^2.95 (physically g^4 softly compressed so molten filaments remain crisp).
  float beaming = uDoppler > 0.5 ? pow(clamp(g, 0.24, 1.85), 2.95) : 0.90;
  float radiance = (ntFlux * 0.88 + hotRim * 1.45) * density * beaming * orderBoost;
  vec3 emission = plasmaCol * radiance * radialMask * vertMask * uDiskIntensity;

  float alpha = clamp(density * radialMask * vertMask * (isThinCrossing > 0.5 ? 0.50 : 0.22), 0.0, 0.88);
  return vec4(emission, alpha);
}

void main() {
  vec2 ndc = (vUv - 0.5) * 2.0;
  ndc.x -= uCenterOffsetX * 2.0;
  ndc.y -= uCenterOffsetY * 2.0;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  float tanHalfFov = tan(uFovRad * 0.5);

  float cp = cos(uPitch);
  float sp = sin(uPitch);
  float cy = cos(uYaw);
  float sy = sin(uYaw);
  vec3 camPos = uRadiusM * vec3(cp * sy, sp, cp * cy);

  vec3 forward = normalize(-camPos);
  vec3 worldUp = vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(forward, worldUp));
  vec3 up = normalize(cross(right, forward));

  if (abs(uRoll) > 0.0001) {
    float cr = cos(uRoll);
    float sr = sin(uRoll);
    vec3 r2 = right * cr + up * sr;
    vec3 u2 = -right * sr + up * cr;
    right = r2;
    up = u2;
  }

  vec3 rayDir = normalize(
    forward
    + right * (ndc.x * aspect * tanHalfFov)
    + up * (ndc.y * tanHalfFov)
  );

  vec3 pos = camPos;
  vec3 vel = rayDir;
  vec3 accum = vec3(0.0);
  float transmittance = 1.0;
  bool captured = false;

  float minR = 1e6;
  int diskCrossings = 0;
  float totalBend = 0.0;
  vec3 prevDir = vel;
  float escapeR = max(72.0, uRadiusM + 40.0);

  if (uLensing < 0.5) {
    float b = dot(camPos, rayDir);
    float c = dot(camPos, camPos) - uHorizonM * uHorizonM;
    float disc = b * b - c;
    float tHit = 1e9;
    if (disc >= 0.0) {
      float sq = sqrt(disc);
      float t0 = -b - sq;
      if (t0 > 0.0) {
        tHit = t0;
        captured = true;
      }
    }

    if (abs(rayDir.y) > 1e-5) {
      float tDisk = -camPos.y / rayDir.y;
      if (tDisk > 0.0 && tDisk < tHit) {
        vec3 hit = camPos + rayDir * tDisk;
        vec4 d = evaluateDisk(hit, rayDir, 1.0, 1.12);
        accum += d.rgb * 1.4;
        transmittance *= (1.0 - d.a * 0.90);
      }
    }

    if (!captured) {
      accum += sampleSky(rayDir) * transmittance;
    }
  } else {
    // High-budget adaptive RK2 null-geodesic integration so secondary/far disk arches NEVER truncate!
    for (int i = 0; i < 240; i++) {
      if (i >= uMaxSteps) break;
      float r = length(pos);
      minR = min(minR, r);

      if (r <= uHorizonM * 1.005) {
        captured = true;
        break;
      }
      if (r > escapeR && dot(pos, vel) > 0.0) {
        break;
      }

      // Balanced adaptive step: razor-sharp near photon sphere & smooth traversal across full far disk.
      float dt = clamp(r * 0.095, 0.072, 2.2);
      if (r < 6.4) {
        dt = min(dt, clamp(r * 0.072, 0.055, 0.44));
      }
      float eqDist = abs(pos.y);
      if (r < DISK_OUTER_M + 3.0 && eqDist < 2.2) {
        dt = min(dt, clamp(0.14 + eqDist * 0.22, 0.075, 0.62));
      }

      vec3 a1 = geodesicAccel(pos, vel, uSpin);
      vec3 midPos = pos + vel * (0.5 * dt);
      vec3 midVel = vel + a1 * (0.5 * dt);
      vec3 a2 = geodesicAccel(midPos, midVel, uSpin);

      vec3 nextPos = pos + midVel * dt;
      vec3 nextVel = normalize(vel + a2 * dt);

      totalBend += acos(clamp(dot(prevDir, nextVel), -1.0, 1.0));
      prevDir = nextVel;

      // Smooth equatorial plane crossings (soft continuous gain avoids hard step seams!).
      if ((pos.y > 0.0 && nextPos.y <= 0.0) || (pos.y < 0.0 && nextPos.y >= 0.0)) {
        float frac = abs(pos.y) / max(abs(pos.y) + abs(nextPos.y), 1e-6);
        vec3 crossPos = mix(pos, nextPos, frac);
        vec3 crossVel = normalize(mix(vel, nextVel, frac));
        float crossR = length(crossPos.xz);

        if (crossR > uHorizonM * 1.01 && crossR < DISK_OUTER_M) {
          diskCrossings += 1;
          float orderBoost = diskCrossings == 1 ? 1.0 : (diskCrossings == 2 ? 1.18 : 1.55);
          vec4 d = evaluateDisk(crossPos, crossVel, 1.0, orderBoost);
          accum += transmittance * d.rgb * 1.18;
          transmittance *= (1.0 - d.a * 0.56);
        }
      }

      // Soft volumetric halo slab for lush glowing thickness on grazing angles.
      float midR = length(midPos.xz);
      float diskH = 0.10 + 0.025 * midR;
      if (midR > uIscoM * 0.88 && midR < DISK_OUTER_M && abs(midPos.y) < diskH * 2.6) {
        vec4 vol = evaluateDisk(midPos, nextVel, 0.0, 1.0);
        float slabWeight = clamp(dt * 0.72, 0.0, 0.52);
        accum += transmittance * vol.rgb * slabWeight;
        transmittance *= exp(-vol.a * slabWeight * 0.62);
      }

      pos = nextPos;
      vel = nextVel;
      if (transmittance < 0.012) break;
    }

    // Razor-thin luminous photon ring hugging the exact critical shadow rim.
    if (!captured) {
      float ringSignal = smoothstep(2.05, 4.75, totalBend) * smoothstep(2.8, 0.15, minR - uHorizonM);
      if (ringSignal > 0.002) {
        float ringSide = 1.0;
        if (uDoppler > 0.5) {
          vec3 ringCross = cross(vec3(0.0, 1.0, 0.0), pos);
          vec3 ringDir = length(ringCross) > 1e-4 ? normalize(ringCross) : vec3(1.0, 0.0, 0.0);
          float ringCos = dot(ringDir, -vel);
          ringSide = mix(0.65, 1.78, smoothstep(-0.75, 0.75, ringCos));
        }
        vec3 ringColor = mix(vec3(1.0, 0.54, 0.14), vec3(1.0, 0.92, 0.76), clamp(ringSignal, 0.0, 1.0));
        if (uDiskTempK > 7500.0) {
          ringColor = mix(ringColor, vec3(0.76, 0.90, 1.0), 0.45);
        }
        float ehtBoost = 1.0 + 1.35 * uEhtWeight;
        accum += transmittance * ringColor * pow(ringSignal, 1.25) * 1.55 * ringSide * ehtBoost * uDiskIntensity;
      }

      accum += sampleSky(vel) * transmittance;
    }
  }

  vec3 hdr = max(accum, vec3(0.0));
  if (any(isnan(hdr)) || any(isinf(hdr))) hdr = vec3(0.0);

  if (uEncodeHdr > 0.5) {
    hdr = hdr / (1.0 + hdr);
  }
  fragColor = vec4(hdr, 1.0);
}
`

const BLUR_FRAGMENT = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uTexelSize;
uniform vec2 uDirection;
uniform float uSpread;
uniform float uThreshold;
uniform float uDecodeHdr;
uniform float uEncodeHdr;

const float WEIGHTS[7] = float[7](
  0.1964825501511404,
  0.1746672753256898,
  0.12098536225957168,
  0.06559061657891678,
  0.02783468420877355,
  0.009244726045217508,
  0.0024027181938840387
);

vec3 readSample(vec2 uv) {
  vec3 c = texture(uTex, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
  if (uDecodeHdr > 0.5) {
    c = c / max(vec3(0.012), 1.0 - c);
  }
  if (uThreshold > 0.0) {
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float soft = clamp((luma - uThreshold) / max(luma, 0.001), 0.0, 1.0);
    c *= soft;
  }
  return max(c, vec3(0.0));
}

void main() {
  vec2 stepUv = uTexelSize * uDirection * uSpread;
  vec3 acc = readSample(vUv) * WEIGHTS[0];
  for (int i = 1; i <= 6; i++) {
    vec2 off = stepUv * float(i);
    acc += (readSample(vUv + off) + readSample(vUv - off)) * WEIGHTS[i];
  }
  if (uEncodeHdr > 0.5) {
    acc = acc / (1.0 + acc);
  }
  fragColor = vec4(acc, 1.0);
}
`

const COMPOSITE_FRAGMENT = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform sampler2D uEhtTex;
uniform float uExposure;
uniform float uEhtBlur;
uniform float uDecodeHdr;

vec3 decode(vec3 c) {
  return uDecodeHdr > 0.5 ? (c / max(vec3(0.012), 1.0 - c)) : c;
}

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Warm synchrotron 1.3 mm radio false-color ramp (pure computed PSF convolution).
vec3 ehtPalette(float intensity) {
  float x = clamp(intensity, 0.0, 1.0);
  vec3 c0 = vec3(0.0, 0.0, 0.0);
  vec3 c1 = vec3(0.30, 0.03, 0.0);
  vec3 c2 = vec3(0.88, 0.28, 0.02);
  vec3 c3 = vec3(1.0, 0.72, 0.16);
  vec3 c4 = vec3(1.0, 0.96, 0.78);
  if (x < 0.22) return mix(c0, c1, x / 0.22);
  if (x < 0.56) return mix(c1, c2, (x - 0.22) / 0.34);
  if (x < 0.85) return mix(c2, c3, (x - 0.56) / 0.29);
  return mix(c3, c4, (x - 0.85) / 0.15);
}

void main() {
  vec3 sharp = decode(texture(uSceneTex, vUv).rgb);
  vec3 bloom = decode(texture(uBloomTex, vUv).rgb);
  vec3 ehtRaw = decode(texture(uEhtTex, vUv).rgb);

  // Delicate optical bloom around incandescent crescent & photon ring.
  vec3 crisp = sharp + bloom * 0.52;

  if (uEhtBlur > 0.001) {
    float ehtLuma = dot(ehtRaw, vec3(0.299, 0.587, 0.114));
    // Crisp dark central shadow contrast matching ~20 µas VLBI resolution.
    float mappedEht = pow(clamp(1.0 - exp(-ehtLuma * 1.15 * uExposure), 0.0, 1.0), 1.18);
    vec3 ehtCol = ehtPalette(mappedEht);
    vec3 crispMapped = acesToneMap(crisp * uExposure);
    vec3 blended = mix(crispMapped, ehtCol, smoothstep(0.0, 1.0, uEhtBlur));
    vec3 srgb = pow(max(blended, vec3(0.0)), vec3(1.0 / 2.2));
    float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    fragColor = vec4(clamp(srgb + dither, 0.0, 1.0), 1.0);
    return;
  }

  vec3 mapped = acesToneMap(crisp * uExposure);
  // Subtle micro-contrast curve preserving velvety blacks and blazing golden highlights.
  mapped = pow(max(mapped, vec3(0.0)), vec3(1.06));

  vec2 centered = vUv - 0.5;
  float vig = 1.0 - dot(centered, centered) * 0.42;
  mapped *= clamp(vig, 0.66, 1.0);

  vec3 srgb = pow(max(mapped, vec3(0.0)), vec3(1.0 / 2.2));
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  fragColor = vec4(clamp(srgb + dither, 0.0, 1.0), 1.0);
}
`

type RenderTarget = {
  fbo: WebGLFramebuffer
  tex: WebGLTexture
  width: number
  height: number
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Failed to create shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) ?? 'Unknown shader error'
    gl.deleteShader(shader)
    throw new Error(`Shader compile error: ${info}`)
  }
  return shader
}

function createProgram(gl: WebGL2RenderingContext, vsSource: string, fsSource: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource)
  const program = gl.createProgram()
  if (!program) throw new Error('Failed to create program')
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) ?? 'Unknown link error'
    gl.deleteProgram(program)
    throw new Error(`Program link error: ${info}`)
  }
  return program
}

function kerrHorizonM(spin: number): number {
  const a = Math.max(0, Math.min(0.998, spin))
  return 1 + Math.sqrt(Math.max(0, 1 - a * a))
}

function kerrIscoM(spin: number): number {
  const a = Math.max(0, Math.min(0.998, spin))
  const oneMinusA2 = Math.max(0, 1 - a * a)
  const z1 = 1 + Math.cbrt(oneMinusA2) * (Math.cbrt(1 + a) + Math.cbrt(1 - a))
  const z2 = Math.sqrt(3 * a * a + z1 * z1)
  const root = Math.sqrt(Math.max(0, (3 - z1) * (3 + z1 + 2 * z2)))
  return 3 + z2 - root
}

export class BlackHoleRaytracer {
  private readonly canvas: HTMLCanvasElement
  private readonly gl: WebGL2RenderingContext
  private readonly vao: WebGLVertexArrayObject
  private readonly sceneProgram: WebGLProgram
  private readonly blurProgram: WebGLProgram
  private readonly compositeProgram: WebGLProgram

  private usesFloatFbo: boolean
  private readonly isSoftwareRenderer: boolean
  private readonly rendererName: string

  private sceneRt: RenderTarget | null = null
  private bloomRtA: RenderTarget | null = null
  private bloomRtB: RenderTarget | null = null
  private ehtRtA: RenderTarget | null = null
  private ehtRtB: RenderTarget | null = null

  private renderWidth = 0
  private renderHeight = 0
  private renderScale = 1
  private smoothedFrameMs = 16.6
  private lastParams: RaytracerParams | null = null
  private disposed = false

  private readonly uScene: Record<string, WebGLUniformLocation | null>
  private readonly uBlur: Record<string, WebGLUniformLocation | null>
  private readonly uComp: Record<string, WebGLUniformLocation | null>

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    })
    if (!gl) {
      throw new Error('WebGL2 is not supported on this device')
    }
    this.gl = gl

    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
    const rendererName = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '')
      : ''
    this.rendererName = rendererName
    this.isSoftwareRenderer = /swiftshader|llvmpipe|software|angle.*warp/i.test(rendererName)

    const extFloat = gl.getExtension('EXT_color_buffer_float')
    const extHalf = gl.getExtension('EXT_color_buffer_half_float')
    gl.getExtension('OES_texture_half_float_linear')
    this.usesFloatFbo = Boolean(extFloat || extHalf)

    const vao = gl.createVertexArray()
    if (!vao) throw new Error('Failed to create VAO')
    this.vao = vao

    this.sceneProgram = createProgram(gl, FULLSCREEN_VERTEX, GEODESIC_FRAGMENT)
    this.blurProgram = createProgram(gl, FULLSCREEN_VERTEX, BLUR_FRAGMENT)
    this.compositeProgram = createProgram(gl, FULLSCREEN_VERTEX, COMPOSITE_FRAGMENT)

    const grab = (program: WebGLProgram, names: string[]) => {
      const out: Record<string, WebGLUniformLocation | null> = {}
      for (const name of names) out[name] = gl.getUniformLocation(program, name)
      return out
    }

    this.uScene = grab(this.sceneProgram, [
      'uResolution', 'uTime', 'uRadiusM', 'uSpin', 'uIscoM', 'uHorizonM',
      'uYaw', 'uPitch', 'uRoll', 'uFovRad', 'uDiskTempK', 'uLensing',
      'uDoppler', 'uEhtWeight', 'uDiskIntensity', 'uCenterOffsetX', 'uCenterOffsetY',
      'uEncodeHdr', 'uMaxSteps',
    ])
    this.uBlur = grab(this.blurProgram, [
      'uTex', 'uTexelSize', 'uDirection', 'uSpread', 'uThreshold',
      'uDecodeHdr', 'uEncodeHdr',
    ])
    this.uComp = grab(this.compositeProgram, [
      'uSceneTex', 'uBloomTex', 'uEhtTex', 'uExposure', 'uEhtBlur', 'uDecodeHdr',
    ])
  }

  private createRt(width: number, height: number): RenderTarget {
    const gl = this.gl
    const tex = gl.createTexture()
    const fbo = gl.createFramebuffer()
    if (!tex || !fbo) throw new Error('Failed to create render target')

    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

    if (this.usesFloatFbo) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null)
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
    if (status !== gl.FRAMEBUFFER_COMPLETE && this.usesFloatFbo) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
      this.usesFloatFbo = false
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, null)
    return { fbo, tex, width, height }
  }

  private destroyRt(rt: RenderTarget | null): void {
    if (!rt) return
    this.gl.deleteFramebuffer(rt.fbo)
    this.gl.deleteTexture(rt.tex)
  }

  private ensureTargets(displayW: number, displayH: number): void {
    const scale = this.isSoftwareRenderer ? 1 : this.renderScale
    const maxDim = this.isSoftwareRenderer ? 1920 : 1800
    let w = Math.max(120, Math.round(displayW * scale))
    let h = Math.max(120, Math.round(displayH * scale))
    if (w > maxDim || h > maxDim) {
      const k = maxDim / Math.max(w, h)
      w = Math.round(w * k)
      h = Math.round(h * k)
    }
    if (w === this.renderWidth && h === this.renderHeight && this.sceneRt) return

    this.destroyRt(this.sceneRt)
    this.destroyRt(this.bloomRtA)
    this.destroyRt(this.bloomRtB)
    this.destroyRt(this.ehtRtA)
    this.destroyRt(this.ehtRtB)

    const bw = Math.max(60, Math.round(w * 0.5))
    const bh = Math.max(60, Math.round(h * 0.5))
    const ew = Math.max(48, Math.round(w * 0.25))
    const eh = Math.max(48, Math.round(h * 0.25))

    this.sceneRt = this.createRt(w, h)
    this.bloomRtA = this.createRt(bw, bh)
    this.bloomRtB = this.createRt(bw, bh)
    this.ehtRtA = this.createRt(ew, eh)
    this.ehtRtB = this.createRt(ew, eh)
    this.renderWidth = w
    this.renderHeight = h
  }

  resize(): void {
    if (this.disposed) return
    const rect = this.canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, this.isSoftwareRenderer ? 1 : 1.75)
    const displayW = Math.max(1, Math.round(rect.width * dpr))
    const displayH = Math.max(1, Math.round(rect.height * dpr))
    if (this.canvas.width !== displayW || this.canvas.height !== displayH) {
      this.canvas.width = displayW
      this.canvas.height = displayH
    }
    this.ensureTargets(displayW, displayH)
  }

  updateFrameBudget(frameDeltaMs: number): void {
    if (this.isSoftwareRenderer || frameDeltaMs <= 0 || frameDeltaMs > 250) return
    this.smoothedFrameMs = this.smoothedFrameMs * 0.9 + frameDeltaMs * 0.1
    if (this.smoothedFrameMs > 24 && this.renderScale > 0.68) {
      this.renderScale = Math.max(0.68, this.renderScale - 0.04)
    } else if (this.smoothedFrameMs < 14 && this.renderScale < 1.0) {
      this.renderScale = Math.min(1.0, this.renderScale + 0.02)
    }
  }

  render(params: RaytracerParams): void {
    if (this.disposed) return
    this.lastParams = params
    this.resize()
    if (!this.sceneRt || !this.bloomRtA || !this.bloomRtB || !this.ehtRtA || !this.ehtRtB) return

    const gl = this.gl
    const encodeFlag = this.usesFloatFbo ? 0 : 1
    const spin = Math.max(0, Math.min(0.998, params.spin))
    const horizonM = kerrHorizonM(spin)
    const iscoM = kerrIscoM(spin)
    const rawRadiusM = params.radiusRs * 2
    const radiusM = Math.max(horizonM + 0.55, rawRadiusM)
    const plungeT = Math.max(0, Math.min(1, (8 - rawRadiusM) / 6))
    const eht = Math.max(0, Math.min(1, params.ehtBlur))
    const baseFovDeg = (48 + plungeT * 24) / Math.max(0.45, params.zoomScale ?? 1)
    const fovRad = (Math.min(108, Math.max(22, baseFovDeg)) * Math.PI) / 180
    const isMobile = this.canvas.width < 600
    const maxSteps = this.isSoftwareRenderer ? 220 : (isMobile ? 150 : 200)

    // Smoothly pitch closer to polar view when simulating EHT 1.3 mm M87* crescent ring.
    const effectivePitch = params.pitch + eht * 0.24

    gl.bindVertexArray(this.vao)

    // Pass 1: HDR Geodesic Raytracing.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneRt.fbo)
    gl.viewport(0, 0, this.sceneRt.width, this.sceneRt.height)
    gl.useProgram(this.sceneProgram)
    gl.uniform2f(this.uScene.uResolution, this.sceneRt.width, this.sceneRt.height)
    gl.uniform1f(this.uScene.uTime, params.time)
    gl.uniform1f(this.uScene.uRadiusM, radiusM)
    gl.uniform1f(this.uScene.uSpin, spin)
    gl.uniform1f(this.uScene.uIscoM, iscoM)
    gl.uniform1f(this.uScene.uHorizonM, horizonM)
    gl.uniform1f(this.uScene.uYaw, params.yaw)
    gl.uniform1f(this.uScene.uPitch, effectivePitch)
    gl.uniform1f(this.uScene.uRoll, params.roll ?? 0)
    gl.uniform1f(this.uScene.uFovRad, fovRad)
    gl.uniform1f(this.uScene.uDiskTempK, params.diskTempK)
    gl.uniform1f(this.uScene.uLensing, params.lensing ? 1 : 0)
    gl.uniform1f(this.uScene.uDoppler, params.doppler ? 1 : 0)
    gl.uniform1f(this.uScene.uEhtWeight, eht)
    gl.uniform1f(this.uScene.uDiskIntensity, params.diskIntensity ?? 1)
    gl.uniform1f(this.uScene.uCenterOffsetX, params.centerOffsetX ?? 0)
    gl.uniform1f(this.uScene.uCenterOffsetY, params.centerOffsetY ?? 0)
    gl.uniform1f(this.uScene.uEncodeHdr, encodeFlag)
    gl.uniform1i(this.uScene.uMaxSteps, maxSteps)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    // Pass 2: Separable optical bloom (bright-pass H -> V).
    gl.useProgram(this.blurProgram)
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform1i(this.uBlur.uTex, 0)
    gl.uniform1f(this.uBlur.uDecodeHdr, encodeFlag)
    gl.uniform1f(this.uBlur.uEncodeHdr, encodeFlag)

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomRtA.fbo)
    gl.viewport(0, 0, this.bloomRtA.width, this.bloomRtA.height)
    gl.bindTexture(gl.TEXTURE_2D, this.sceneRt.tex)
    gl.uniform2f(this.uBlur.uTexelSize, 1 / this.bloomRtA.width, 1 / this.bloomRtA.height)
    gl.uniform2f(this.uBlur.uDirection, 1, 0)
    gl.uniform1f(this.uBlur.uSpread, 1.9)
    gl.uniform1f(this.uBlur.uThreshold, 0.42)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomRtB.fbo)
    gl.viewport(0, 0, this.bloomRtB.width, this.bloomRtB.height)
    gl.bindTexture(gl.TEXTURE_2D, this.bloomRtA.tex)
    gl.uniform2f(this.uBlur.uDirection, 0, 1)
    gl.uniform1f(this.uBlur.uSpread, 1.9)
    gl.uniform1f(this.uBlur.uThreshold, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    // Pass 3: Circular Gaussian PSF matching ~20 µas EHT 1.3 mm telescope resolution.
    if (eht > 0.001) {
      const spread = 0.85 + eht * 1.45
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.ehtRtA.fbo)
      gl.viewport(0, 0, this.ehtRtA.width, this.ehtRtA.height)
      gl.bindTexture(gl.TEXTURE_2D, this.sceneRt.tex)
      gl.uniform2f(this.uBlur.uTexelSize, 1 / this.ehtRtA.width, 1 / this.ehtRtA.height)
      gl.uniform2f(this.uBlur.uDirection, 1, 0)
      gl.uniform1f(this.uBlur.uSpread, spread)
      gl.uniform1f(this.uBlur.uThreshold, 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.ehtRtB.fbo)
      gl.viewport(0, 0, this.ehtRtB.width, this.ehtRtB.height)
      gl.bindTexture(gl.TEXTURE_2D, this.ehtRtA.tex)
      gl.uniform2f(this.uBlur.uDirection, 0, 1)
      gl.uniform1f(this.uBlur.uSpread, spread)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.ehtRtA.fbo)
      gl.bindTexture(gl.TEXTURE_2D, this.ehtRtB.tex)
      gl.uniform2f(this.uBlur.uDirection, 1, 0)
      gl.uniform1f(this.uBlur.uSpread, spread * 0.72)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.ehtRtB.fbo)
      gl.bindTexture(gl.TEXTURE_2D, this.ehtRtA.tex)
      gl.uniform2f(this.uBlur.uDirection, 0, 1)
      gl.uniform1f(this.uBlur.uSpread, spread * 0.72)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    // Pass 4: ACES filmic composite.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.useProgram(this.compositeProgram)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.sceneRt.tex)
    gl.uniform1i(this.uComp.uSceneTex, 0)

    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.bloomRtB.tex)
    gl.uniform1i(this.uComp.uBloomTex, 1)

    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, this.ehtRtB.tex)
    gl.uniform1i(this.uComp.uEhtTex, 2)

    gl.uniform1f(this.uComp.uExposure, params.exposure)
    gl.uniform1f(this.uComp.uEhtBlur, eht)
    gl.uniform1f(this.uComp.uDecodeHdr, encodeFlag)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.bindVertexArray(null)
  }

  captureDataUrl(): string | null {
    if (this.disposed || !this.lastParams) return null
    try {
      this.render(this.lastParams)
      return this.canvas.toDataURL('image/jpeg', 0.92)
    } catch {
      return null
    }
  }

  getDebugStats(): RaytracerDebugStats {
    return {
      fps: this.smoothedFrameMs > 0 ? Math.round(1000 / this.smoothedFrameMs) : 0,
      renderScale: Number(this.renderScale.toFixed(2)),
      width: this.renderWidth,
      height: this.renderHeight,
      usesFloatFbo: this.usesFloatFbo,
      isSoftwareRenderer: this.isSoftwareRenderer,
      rendererName: this.rendererName,
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    const gl = this.gl
    this.destroyRt(this.sceneRt)
    this.destroyRt(this.bloomRtA)
    this.destroyRt(this.bloomRtB)
    this.destroyRt(this.ehtRtA)
    this.destroyRt(this.ehtRtB)
    gl.deleteProgram(this.sceneProgram)
    gl.deleteProgram(this.blurProgram)
    gl.deleteProgram(this.compositeProgram)
    gl.deleteVertexArray(this.vao)
  }
}
