type Run=['light'|'solid'|'bath','x'|'z',number,number,number,number,number,string?]
// Kind, axis, start, end, fixed coordinate, cut height, thickness and paint.
// Full-height openings are intentionally left out.
export const partitions:Run[]=[
  ['light','x',-5.8,-2.6,-1.25,0.98,0.1,'#ece5d8'],
  ['light','x',-2.6,-2.15,-1.25,0.98,0.1],
  ['light','x',-5.8,-2.15,1.05,0.97,0.1,'#ece4d4'],
  ['bath','x',2.6,5.9,-1.25,0.74,0.1,'#ebe5da'],
  ['solid','z',-4.4,-2.43,-2.6,1.12,0.2],
  ['light','z',-1.45,-1.3,-2.6,0.1,0.1],
  ['light','z',-4.4,-3.876,2.6,1.16,0.1],
  ['light','z',-2.88,-1.3,2.6,1.37,0.1,'#dbded1'],
  ['light','z',-1.2,-1.112,-2.15,1.02,0.1],
  ['light','z',-0.07,0.32,-2.15,1.2,0.1],
  ['light','z',0.32,1.478,-2.15,2.677,0.1,'#e5d9c6'],
  ['light','z',1.478,3.04,-2.15,1.87,0.1,'#e5d9c6'],
  ['light','z',3.99,4.3,-2.15,0.89,0.1],
  ['light','z',-1.2,-1.13,2.6,0.95,0.1],
  ['solid','z',-0.118,2.16,2.6,1.01,0.2],
  ['light','z',2.16,4.3,2.6,1.01,0.1,'#ddd4c5'],
]
