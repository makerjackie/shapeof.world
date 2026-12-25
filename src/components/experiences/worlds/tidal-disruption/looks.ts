/** Shader pieces that several pictures share: the eye, noise and the colours of hot gas. */
export const NOISE = 64

export const eyeGlsl = /* glsl */`
uniform vec3 uEye, uF, uR, uU; uniform vec2 uTan, uShift;
/** Place on the picture, −1 to 1, and the depth. */
vec3 project(vec3 p) { vec3 d = p - uEye; float z = dot(d, uF); return vec3(vec2(dot(d, uR), dot(d, uU)) / (max(z, 1e-3) * uTan) + uShift, z); }
vec3 rayAt(vec2 at) { return normalize(uF + (at.x - uShift.x) * uTan.x * uR + (at.y - uShift.y) * uTan.y * uU); }
`

export const noiseGlsl = /* glsl */`
uniform sampler3D uNoise;
float noise(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return texture(uNoise, (i + f + .5) / ${NOISE}.).r; }
float fb(vec3 p) { float a = noise(p); p = p.zxy * 2.07 + 13.2; a += .54 * noise(p); p = p.zxy * 2.11 + 23.3; a += .28 * noise(p); p = p.zxy * 2.04 + 33.6; a += .15 * noise(p); p = p.zxy * 2.23 + 7.6; return (a + .076 * noise(p)) * .49; }
float fb3(vec3 p) { float a = noise(p); p = p.zxy * 2.07 + 13.2; a += .54 * noise(p); p = p.zxy * 2.11 + 23.3; return (a + .28 * noise(p)) * .55; }
float hash(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`

/** From deep red through gold to white. Chosen to be read easily: real gas this hot shines mostly in ultraviolet and X-rays. */
export const fireGlsl = /* glsl */`
vec3 fire(float t) { return mix(vec3(.18, .005, .0001), vec3(1.92, .29, .012), smoothstep(.04, .46, t)) + vec3(2.85, 1.25, .176) * smoothstep(.37, .76, t) + vec3(2.1, 2.29, 1.47) * smoothstep(.69, .99, t); }
`
