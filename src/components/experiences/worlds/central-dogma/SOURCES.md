# Sources & License Attribution — `central-dogma`

All macromolecular coordinates are sourced directly from the **RCSB Protein Data Bank (wwPDB)** under **CC0 1.0 Universal** (`https://www.rcsb.org/pages/usage-policy`). No "Molecule of the Month" article text or non-commercial Allen Institute assets are used.

## Structural Coordinates (PDB, CC0 1.0)

| PDB ID | Complex | Resolution / Method | Preprocessing | Primary Citation |
| --- | --- | --- | --- | --- |
| [`3J8Y`](https://www.rcsb.org/structure/3J8Y) | Kinesin-1 motor domain bound to microtubule (tubulin dimer) | 5.0 Å, cryo-EM | Model 1 Cα trace (1,191 pts; stride 1), centered on mt-interface | Shang et al. (2014), *eLife* |
| [`7PFO`](https://www.rcsb.org/structure/7PFO) | Core human replisome (CMG helicase, Pol ε, AND-1, fork protection) | 3.2 Å, cryo-EM | Model 1 Cα / P trace (8,469 pts; rendered stride 3 in WebGL) | Jones et al. (2021), *EMBO J.* 40:e108819 |
| [`1KX5`](https://www.rcsb.org/structure/1KX5) | Nucleosome core particle NCP147 | 1.94 Å, X-ray | Model 1 Cα / P trace (1,268 pts; rendered stride 2) | Davey et al. (2002), *J. Mol. Biol.* |
| [`5FLM`](https://www.rcsb.org/structure/5FLM) | Transcribing mammalian RNA Polymerase II | 3.4 Å, cryo-EM | Model 1 Cα / P trace (3,976 pts; rendered stride 2) | Bernecky et al. (2016), *Nature* |
| [`4V6X`](https://www.rcsb.org/structure/4V6X) | Human 80S ribosome (60S LSU + 40S SSU + eEF2) | 5.0 Å, cryo-EM | Model 1 Cα / P trace (9,950 pts; stride 2 offline, stride 3 WebGL) | Anger et al. (2013), *Nature* |
| [`1A3N`](https://www.rcsb.org/structure/1A3N) | Deoxy human hemoglobin (HbA tetramer) | 1.8 Å, X-ray | Model 1 Cα trace (572 pts; stride 1) + heme Fe sites | Tame & Vallone (2000), *Acta Crystallogr. D* |
| [`2HBS`](https://www.rcsb.org/structure/2HBS) | Deoxy human sickle hemoglobin (HbS octamer fiber contact) | 2.05 Å, X-ray | Model 1 Cα trace (1,148 pts; stride 1) + Val6 contact patch | Harrington et al. (1997), *J. Mol. Biol.* |

## Kinetic Parameters & Genetics References

- **Kinesin-1 step size & velocity**: 8 nm per ATP hydrolyzed, ~800 nm/s unloaded (~100 ATP/s) — Svoboda et al. (1993), *Nature* 365:721–727; Visscher et al. (1999), *Nature* 400:184–189.
- **DNA replication fork rates**: Eukaryotic ~20–50 bp/s vs bacterial ~1,000 bp/s — Alberts et al., *Molecular Biology of the Cell*.
- **RNA Pol II elongation rate**: ~20–50 nt/s in human cells — Jonkers & Lis (2015), *Nat. Rev. Mol. Cell Biol.* 16:167–177.
- **Eukaryotic ribosome translation rate**: ~5–6 aa/s — Ingolia et al. (2011), *Cell* 147:789–802; Alberts et al., *MBOC* 6th ed.
- **Sickle-cell mutation (HBB)**: `c.20A>T` (`GAG -> GTG`). Mature β-globin cleaves the initiator Met, so HGVS `p.Glu7Val` corresponds to the classic textbook `p.Glu6Val` site — Ingram (1957), *Nature* 180:326–328; Harrington et al. (1997) PDB `2HBS`.

## Visual & Physical Simplifications (Explicitly Disclosed)

1. **Idealized motion vs. thermal chaos**: Real molecules inside crowded cytoplasm experience relentless random Brownian collisions. Smooth stepping, bubble sliding, and chain folding in this visualization are idealized for clarity. An optional **Thermal Jitter** toggle approximates local bombardment.
2. **Coarse-grained backbone clouds**: Rendering uses Cα (protein) and P (nucleic acid) coordinates rather than full all-atom electron density or explicit solvent/ions.
3. **13-protofilament microtubule lattice**: The walking track is generated mathematically with true 13-protofilament B-lattice spacing (8 nm dimer repeat) to provide a continuous treadmill paired with the real `3J8Y` motor head coordinates.
4. **Live edited sequence**: DNA/mRNA/polypeptide bead animations dynamically reflect the user's edited sequence in `codonEngine.ts` (real genetic code table, antiparallel complementation, and stop-codon truncation). Folding geometry is illustrative rather than an ab initio physics solver.
5. **HbS polymerization**: The `2HBS` fiber stacks three real `2HBS` octamer units along a helical axis around the measured hydrophobic β6 Val6-H ↔ Leu88-B contact site (Cα distance 7.4 Å) to illustrate deoxy polymerization qualitatively.
