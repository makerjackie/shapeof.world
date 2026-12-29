// From the repository root: node scripts/sewing-machine/build.mjs
// Each programme packs one rigid assembly, then clears the shared moulds.
await import('./casting.mjs')
await import('./fittings.mjs')
await import('./wheel.mjs')
await import('./bed.mjs')
