export function random(seed:number) {
  let n=seed>>>0
  return () => ((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
}
