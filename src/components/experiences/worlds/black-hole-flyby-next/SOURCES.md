# Scientific Sources & Modeling Disclosures — `black-hole-flyby-next`

## Exact General-Relativity Equations (`black-hole-physics.ts`)

1. **Schwarzschild Radius & Gravitational Radius**
   - $r_s = \frac{2GM}{c^2}$, $r_g = \frac{GM}{c^2}$ ($M$ in geometric units $G=c=1$).
2. **Kerr Event Horizons & Ergosphere**
   - Outer event horizon: $r_+/M = 1 + \sqrt{1 - a_*^2}$ (dimensionless spin $a_* = cJ / GM^2 \in [0, 0.998]$).
   - Inner Cauchy horizon: $r_-/M = 1 - \sqrt{1 - a_*^2}$.
   - Static-limit ergosphere: $r_{\text{ergo}}/M = 1 + \sqrt{1 - a_*^2 \cos^2\theta}$.
3. **Bardeen–Press–Teukolsky (1972) ISCO**
   - $Z_1 = 1 + (1 - a_*^2)^{1/3}\left[(1 + a_*)^{1/3} + (1 - a_*)^{1/3}\right]$, $Z_2 = \sqrt{3a_*^2 + Z_1^2}$.
   - $r_{\text{ISCO}}/M = 3 + Z_2 \mp \sqrt{(3 - Z_1)(3 + Z_1 + 2Z_2)}$ (`-` prograde, `+` retrograde).
   - Exact limits verified by unit test: `6.00 M` at $a_* = 0$; `1.237 M` (prograde) and `8.994 M` (retrograde) at $a_* = 0.998$.
4. **Photon Sphere & Kerr Equatorial Photon Orbits**
   - Schwarzschild: $r_{\text{ph}} = 3M = 1.5 r_s$.
   - Kerr equatorial: $r_{\text{ph}}/M = 2\left[1 + \cos\!\left(\frac{2}{3}\arccos(\mp a_*)\right)\right]$.
5. **Bardeen (1973) Equatorial Shadow Impact Parameters**
   - $\xi(r) = -\frac{r^2(r - 3) + a_*^2(r + 1)}{a_*(r - 1)}$ evaluated at $r_{\text{ph}\mp}$ gives the exact left (prograde) and right (retrograde) D-shaped shadow edges.
6. **Time Dilation**
   - Static gravitational dilation: $d\tau / dt = \sqrt{1 - r_s / r}$.
   - Combined with local speed $\beta = v/c$: $d\tau / dt = \sqrt{1 - r_s / r}\,\sqrt{1 - \beta^2}$.
7. **Novikov–Thorne Thin-Disk Profile & Relativistic Beaming**
   - Zero-torque inner boundary at $r_{\text{ISCO}}$: $F(x) \propto x^{-3}(1 - x^{-1/2})$, $x = r / r_{\text{ISCO}}$; $T(r) \propto F(r)^{1/4}$.
   - Relativistic Doppler factor: $g = g_{\text{grav}}\frac{\sqrt{1 - \beta^2}}{1 - \beta \cos\theta}$.
   - Bolometric beaming invariance: $I_{\text{obs}} / I_{\text{emit}} = g^4$ (computed exactly in `black-hole-physics.ts`).
8. **Tidal Acceleration (Spaghettification)**
   - $\Delta a = \frac{2GM\Delta L}{r^3}$ for human height $\Delta L = 1.8\,\text{m}$.
   - Evaluated at $r_s \propto M$, tidal acceleration scales strictly as $1/M^2$: Cygnus X-1 shreds a human instantly ($\gg 10^8 g$), while TON 618 is imperceptible ($\ll 10^{-4} g$).

## Astrophysical Catalog Parameters

- **Cygnus X-1**: $21.2\,M_\odot$, high prograde spin ($a_* \approx 0.99$, Miller-Jones et al. 2021, *Science* 371, 1046).
- **Sgr A***: $4.297 \times 10^6\,M_\odot$, distance $\approx 26{,}700\,\text{ly}$ (GRAVITY Collaboration 2022; EHT Collaboration 2022).
- **M87***: $6.5 \times 10^9\,M_\odot$, distance $\approx 53.5\,\text{Mly}$ (EHT Collaboration 2019, *ApJL* 875, L1).
- **TON 618**: $4.07 \times 10^{10}\,M_\odot$, quasar black hole mass estimate (Shemmer et al. 2004, *ApJ* 614, 547).

## Real-Time Raytracer Approximations (Honest Disclosure)

`black-hole-raytracer.ts` is a **100% original native WebGL2 null-geodesic raytracer** (no external textures, no vendored shaders, no copied EHT imagery). To run smoothly at 60 FPS on consumer GPUs and responsively on mobile:

1. **Exact Schwarzschild Limit, Effective Kerr Spin Approximation**:
   - At $a_* = 0$, the raytracer integrates the exact Schwarzschild null-geodesic Cartesian acceleration $\ddot{\mathbf{x}} = -\frac{3 h^2}{2 r^5}\mathbf{x}$ with RK2 (midpoint) integration and adaptive step size near the photon sphere and equatorial plane.
   - For $a_* > 0$, instead of a full 4D Boyer–Lindquist Carter-equation geodesic integrator, the shader uses an **effective spin-coupled deflection strength** $k(u_z) = 1 - 0.44 a_* u_z - 0.08 a_*^2 u_z^2$ calibrated to match Bardeen's (1973) equatorial critical impact parameters (flattened D-shaped prograde edge, expanded retrograde edge, preserved polar height), combined with a smooth Lense–Thirring frame-dragging swirl near the ergosphere ($r < 14M$). The exact horizon $r_+$ and exact Bardeen–Press–Teukolsky $r_{\text{ISCO}}(a_*)$ drive the inner disk edge and shadow boundary.
2. **Visual Dynamic Range Adjustments**:
   - Bolometric beaming is computed with $g^{3.05}$ (softened from exact $g^4$) plus ACES filmic tone mapping so both the blazing approaching limb and the dim crimson receding limb remain simultaneously legible.
   - Disk temperatures shown in the renderer are compressed to a human-readable visible blackbody scale (4,900–9,200 K) rather than raw extreme-UV/X-ray temperatures (e.g., $10^7$ K for Cygnus X-1).
   - EHT 1.3 mm mode simulates the telescope's diffraction-limited ~20 µas resolution purely via a **multi-pass circular Gaussian PSF blur + warm synchrotron false-color ramp** applied to our own live raytraced scene. Zero EHT photograph pixels are embedded or copied.
3. **Procedural Sky**:
   - The Milky Way dust band and multi-scale starfield are synthesized procedurally in GLSL (not a real astronomical sky survey catalog).

## Key References

- Bardeen, J. M., Press, W. H., & Teukolsky, S. A. (1972). *Rotating Black Holes: Locally Nonrotating Frames, Energy Extraction, and Scalar Synchrotron Radiation*. ApJ, 178, 347.
- Bardeen, J. M. (1973). *Timelike and Null Geodesics in the Kerr Metric*. In *Black Holes* (Les Houches).
- Luminet, J.-P. (1979). *Image of a spherical black hole with thin accretion disk*. A&A, 75, 228–235.
- James, O., von Tunzelmann, E., Franklin, P., & Thorne, K. S. (2015). *Gravitational lensing by spinning black holes in astrophysics, and in the movie Interstellar*. Classical and Quantum Gravity, 32, 065001.
- Event Horizon Telescope Collaboration (2019). *First M87 Event Horizon Telescope Results. I. The Shadow of the Supermassive Black Hole*. ApJL, 875, L1.
- Event Horizon Telescope Collaboration (2022). *First Sagittarius A* Event Horizon Telescope Results. I. The Shadow of the Supermassive Black Hole in the Center of the Milky Way*. ApJL, 930, L12.
