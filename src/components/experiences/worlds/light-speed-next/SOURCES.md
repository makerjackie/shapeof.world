# Sources & Physics Notes — `light-speed-next`

## Core Literature

1. **Einstein, A. (1905)** — *Zur Elektrodynamik bewegter Körper* (*On the Electrodynamics of Moving Bodies*), Annalen der Physik 17, 891–921.
   - Establishes relativistic aberration, the Lorentz transformation, time dilation ($\gamma = (1-\beta^2)^{-1/2}$), and the longitudinal/transverse relativistic Doppler effect.
2. **Terrell, J. (1959)** — *Invisibility of the Lorentz Contraction*, Physical Review 116(4), 1041–1045.
3. **Penrose, R. (1959)** — *The Apparent Shape of a Relativistically Moving Sphere*, Mathematical Proceedings of the Cambridge Philosophical Society 55(1), 137–139.
   - Demonstrates that a passing object photographed at a single instant by simultaneous light arrival appears optically rotated by $\alpha = \arcsin(\beta)$ rather than simply flattened, exposing its trailing face (`-Z_three` in this simulator).
4. **Weisskopf, V. F. (1960)** — *The Visual Appearance of Rapidly Moving Objects*, Physics Today 13(9), 24–27.
5. **MIT Game Lab — OpenRelativity** (Kortemeyer et al., 2013, *A Slower Speed of Light*, Am. J. Phys. 81, 443):
   - **Algorithm comparison**: OpenRelativity transforms world vertices by solving retarded-time intersection in the player's instantaneous rest frame (`lorentz` + quadratic light-cone check) and shifts RGB textures in HSV/spectrum space. Here, `light-speed-next` uses the algebraically equivalent exact Lorentz boost of the world-frame light-cone event $(x, y, z_{\text{three}}, -r) \mapsto (x, y, \gamma(z_{\text{three}}-\beta r), -\gamma(r-\beta z_{\text{three}}))$ (equivalently in physics coordinates where forward is $+z = -z_{\text{three}}$: $z' = \gamma(z+\beta r)$, $ct' = -\gamma(r+\beta z)$) directly inside GLSL vertex shaders across subdivided `16×16` cube faces, paired with exact Planckian blackbody temperature scaling $T' = D T$ and smooth UV/IR visibility roll-off.
6. **Ashby, N. (2003)** — *Relativity in the Global Positioning System*, Living Reviews in Relativity 6, 1.
   - Kinematic SR offset ($\approx -7.2\ \mu\text{s/day}$) + gravitational GR offset relative to the WGS-84 geoid ($\Phi_0 = -6.2636856\times 10^7\ \text{m}^2/\text{s}^2$, $\approx +45.8\ \mu\text{s/day}$) $\Rightarrow$ net $\approx +38.6\ \mu\text{s/day}$ (literature often rounds Ashby 2003 to $+45.9 / +38.7\ \mu\text{s/day}$) ($\approx 11.6\ \text{km/day}$ range error if uncorrected).
7. **Rossi, B. & Hall, D. B. (1941)**, Phys. Rev. 59, 223; **Frisch, D. H. & Smith, J. H. (1963)** — *Measurement of the Relativistic Time Dilation Using μ-Mesons*, Am. J. Phys. 31, 342–355.
   - Rest lifetime $\tau_0 = 2.1969811\ \mu\text{s}$. At $\beta = 0.994$ ($\gamma \approx 9.14$) over $15\ \text{km}$, Earth-frame dilated lifetime is $\gamma\tau_0 \approx 20.09\ \mu\text{s}$ and muon-frame contracted atmosphere is $d' \approx 1.64\ \text{km}$; both frames predict the identical survival fraction $P \approx 8.16\%$ versus Newtonian $P \approx 1.1\times 10^{-10}$ (over $7\times 10^8\times$ enhancement). At $\beta = 0.999$, survival exceeds $36\%$.

## Starfield Licensing Disclosure

- All 8,800 celestial stars and 650 galactic-plane nebula wisps are generated **procedurally** via a deterministic Mulberry32 PRNG following an approximate Harvard O–M blackbody temperature distribution (`2,700 K–42,000 K`) and a tilted Milky Way density band.
- **Zero** external Gaia (NC) or HYG (CC-BY-SA) star catalogs are bundled or referenced.

## Explicit Simplifications & Model Boundaries

- **HDR beaming compression**: True bolometric radiance scales strictly as $D^3$ (and bolometric flux as $D^4$). In sRGB display rendering, the shader compresses extreme peak luminance via a soft power-law shoulder (`pow(D³, 0.42)`) so forward-cone beacons sparkle without clipping the entire frame flat white, and retains a minimum visibility floor (`0.14`) so extreme IR/UV stars remain faintly legible.
- **Twin Paradox turnaround**: Uses the standard idealized constant-speed outbound/inbound voyage with instantaneous velocity reversal at the destination (`Δt_jump = 2βd`). Realistic finite-acceleration rockets produce the same qualitative age gap and smooth out the simultaneity sweep across the burn phase.
- **GPS orbit**: Models a circular MEO orbit at `r = 26,560 km` against the WGS-84 geoid potential, omitting small periodic orbital eccentricity corrections and atmospheric signal delays.
- **Muon propagation**: Models mono-energetic muons at fixed altitude without energy loss (`dE/dx`) or secondary cascade regeneration inside the lower atmosphere.
