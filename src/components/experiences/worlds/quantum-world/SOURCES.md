# quantum-world — Sources, Equations & Verification

## 1. Governing Equation (2D TDSE)

Natural units are used throughout (`ħ = 1`, `m = 1`, `a₀ = 1`):

$$i \frac{\partial \psi(x, y, t)}{\partial t} = \left[-\frac{1}{2}\nabla^2 + V(x, y)\right] \psi(x, y, t)$$

The spatial domain is discretized on a uniform `160 × 128` grid (`Δx = Δy = 0.25`, covering `[-19.875, 19.875] × [-15.875, 15.875]`) using the 5-point finite-difference Laplacian:

$$(\nabla^2 f)_{i,j} \approx \frac{f_{i+1,j} + f_{i-1,j} + f_{i,j+1} + f_{i,j-1} - 4 f_{i,j}}{\Delta x^2}$$

## 2. Numerical Integrator — Visscher Staggered-Time Leapfrog

Following P. B. Visscher (1991), the real part `R(t)` is defined at integer steps `t_n = n Δt` and the imaginary part `I(t)` at half-integer steps `t_{n+1/2} = (n + 1/2) Δt`:

$$R^{n+1} = R^n + \Delta t \, \hat{H} I^{n+1/2}$$
$$I^{n+3/2} = I^{n+1/2} - \Delta t \, \hat{H} R^{n+1}$$

- **Stability condition**: `Δt < 2 / (V_max + 4 / Δx²)` for the 2D 5-point stencil. Our solver enforces the stricter bound `Δt ≤ 0.9 / (V_max + 2 / Δx²)` (and caps `Δt ≤ 0.015`).
- **Staggered probability norm**: `ρ_{i,j}(t_n) = R_{i,j}(t_n)² + I_{i,j}(t_{n-1/2}) I_{i,j}(t_{n+1/2})` is conserved up to floating-point precision in closed domains (`absorbEdges = false`, e.g., `well` preset).
- **Absorbing boundary**: Open scattering modes (`double-slit`, `single-slit`, `tunneling`) apply a smooth cubic sponge layer along the outer rim so waves exit without spurious box reflections.

## 3. Exact Analytical Reference Formulas

1. **Free Gaussian wavepacket spreading**:
   $$\sigma(t) = \sigma_0 \sqrt{1 + \left(\frac{\hbar t}{2 m \sigma_0^2}\right)^2}$$
2. **1D rectangular barrier transmission** (energy `E`, height `V₀`, width `a`):
   - `V₀ > E`: `κ = √(2m(V₀ - E))/ħ`, `T = [1 + V₀² sinh²(κa) / (4 E (V₀ - E))]⁻¹`
   - `V₀ = E`: `T = [1 + m V₀ a² / (2 ħ²)]⁻¹`
   - `V₀ < E`: `k₂ = √(2m(E - V₀))/ħ`, `T = [1 + V₀² sin²(k₂a) / (4 E (E - V₀))]⁻¹`
   - Note: this exact formula assumes a **1D monochromatic plane wave** of fixed energy `E`. Our live 2D Gaussian wavepacket carries a finite momentum spread `Δk`, so its integrated right-side transmission differs slightly from the single-energy curve (most noticeably near `V₀/E ≈ 1`).
3. **2D infinite square well eigenvalues**:
   $$E_{n_x, n_y} = \frac{\pi^2 \hbar^2}{2 m} \left(\frac{n_x^2}{L_x^2} + \frac{n_y^2}{L_y^2}\right)$$
4. **Hydrogen stationary orbitals** (`a₀ = 1`, Hartree energy `E_n = -1 / (2 n²)`):
   $$\psi_{n\ell m}(r, \theta, \phi) = R_{n\ell}(r) Y_{\ell m}(\theta, \phi)$$
   - `1s` radial probability `P_{10}(r) = r² |R_{10}(r)|² = 4 r² e^{-2r}` peaks at `r = a₀`.
   - `2s` has a radial node at `r = 2 a₀`.
   - Volumetric shader evaluates exact `1s`, `2s`, `2p₀`, `3d₀`, `4f₀`, oscillating dipole `(1s + 2p₀ e^{-iωt})/√2`, and swirling azimuthal probability current `(2p₁ + 3d₂ e^{-iωt})/√2` directly per ray-march step.

## 4. Standard References

- D. J. Griffiths & D. F. Schroeter, *Introduction to Quantum Mechanics* (3rd ed., Cambridge University Press, 2018).
- P. B. Visscher, "A fast explicit algorithm for the time-dependent Schrödinger equation," *Computers in Physics* **5**, 596–598 (1991).
- C. Cohen-Tannoudji, B. Diu & F. Laloë, *Quantum Mechanics* (Wiley-VCH, 2019).

## 5. Anti-Misconception Note

This lab computes the unitary evolution of the wavefunction `ψ` according to the Schrödinger equation. It deliberately separates the **verified mathematical formalism** from **interpretations of measurement**: Copenhagen collapse, Everett many-worlds, and de Broglie–Bohm pilot-wave accounts all agree on the Born probability distribution `|ψ|²` predicted here. Quantum measurement depends on physical interaction and decoherence with measuring apparatus — **never** on human consciousness.
