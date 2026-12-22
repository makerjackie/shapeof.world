# Sources & Scientific Methodology — `three-body-next`

All numerical initial conditions, orbital parameters, and physical equations in this world are scientific facts drawn from peer-reviewed literature and preprints. The visualization, shaders, integrators, and interface are original to Shape of the World.

## Published Three-Body Periodic Orbits

1. **Šuvakov & Dmitrašinović (2013)** — *"Three Classes of Newtonian Three-Body Planar Periodic Orbits"*, *Phys. Rev. Lett.* **110**, 114301 (`arXiv:1303.0181`). Named zero-angular-momentum planar orbits (`butterfly`, `moth`, `dragonfly`, `goggles`, `bumblebee`, `yarn`, `yin-yang`).
2. **Li & Liao (2017)** — *"More than six hundred new families of Newtonian periodic planar collisionless three-body orbits"*, *Sci. China Phys. Mech. Astron.* **60**, 129511 (`arXiv:1705.00527`). 695 equal-mass planar periodic families.
3. **Li, Jing & Liao (2018)** — *"Over a thousand new periodic orbits of a planar three-body system with unequal masses"*, *PASJ* **70**, 64 (`arXiv:1709.04775`). 1,349 unequal-mass (`m₃ ≠ 1`) planar periodic families.
4. **Li & Liao (2025)** — *"Discovery of 10,059 new three-dimensional periodic orbits of general three-body problem"* (`arXiv:2508.08568`, CC BY 4.0). Curated subset of 2,416 spatial periodic orbits (stable, piano-trio, and shortest per mass).
5. **Moore (1993); Chenciner & Montgomery (2000)** — Figure-eight choreography, *Ann. of Math.* **152**, 881–901.
6. **Euler (1767) & Lagrange (1772)** — Classical rigid collinear and equilateral configurations.
7. **Poincaré (1890)** — *"Sur le problème des trois corps et les équations de la dynamique"*, *Acta Math.* **13**, 1–270.

## Real Hierarchical Trinary Parameters (Alpha Centauri)

8. **Kervella, Mignard, Mérand & Thévenin (2016)** — *"Close stellar conjunctions of α Centauri A and B until 2050"*, *A&A* **594**, A107.
9. **Pourbaix & Boffin (2016)** — *"Parallax and masses of α Centauri revisited"*, *A&A* **586**, A90.
   - Inner binary (classic Thévenin/Kervella parameters satisfying `23.4³ / 79.9² = 2.007 = M_A + M_B`): `M_A = 1.10 M☉`, `M_B = 0.907 M☉`, `a_in = 23.4 AU`, `e_in = 0.52`, `P_in = 79.9 yr`. (Pourbaix & Boffin 2016 report revised slightly higher masses ~`1.13 / 0.97 M☉`.)
10. **Kervella, Thévenin & Lovis (2017)** — *"Proxima's orbit around α Centauri"*, *A&A* **598**, L7.
    - Outer companion: `M_Proxima = 0.1221 M☉`, `a_out ≈ 8,700 AU`, `e_out ≈ 0.50`, `P_out ≈ 547,000 yr`.

## Numerical Integrator & Error Disclosure

- **Dual-Universe Chaos (`chaos`) & Planet Sky (`planet-sky`)**: Adaptive **Dormand-Prince RK4(5)** embedded Runge-Kutta integrator with local error tolerance `1e-10` (chaos) / `1e-8` (planet sky).
- Live relative Hamiltonian energy error `|ΔE/E₀|` (evaluated with the same softening parameter `ε` used in the acceleration kernel) is displayed in the telemetry overlay.
  - On the unsoftened/near-unsoftened Figure-8 orbit, `|ΔE/E₀| < 1e-5` over a full period (`T = 6.3259`).
  - Close gravitational encounters in chaotic presets use small Plummer softening (`ε = 0.015` for Chaotic Drop; `ε = 1e-7` for Butterfly I and Figure-8) to prevent IEEE-754 floating-point divergence during rapid passes.
- **Planet-Surface Radiative Equilibrium (`planet-sky`)**: Uses inverse-square irradiance `S_i = L_i / d_i²` combined with the Stefan-Boltzmann radiative-equilibrium formula `T_eq = [(1 - A) S_eff / (4 ε_eff σ)]^(1/4)` (`A = 0.28`, `ε_eff = 0.66`, `σ = 5.670374419e-8 W m⁻² K⁻⁴`) and first-order thermal inertia relaxation. It is an idealized toy climate model (no atmospheric circulation, clouds, or ocean heat transport).
- **Atlas (`atlas`/`watch`/`perturb`)**: Adaptive 3D RK4 integrator (`three-body-model.ts`). Periodic mode reseeds published initial conditions after one period and breaks trail segments to avoid artificial chords.

## Intellectual Property Note

This experience presents pure celestial mechanics, chaos theory, and observational astronomy. No copyrighted text, characters, quotations, or invented terminology from any novel or television adaptation are included.
