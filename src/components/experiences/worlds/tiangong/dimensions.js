// Principal dimensions in metres. Wang, Zhang & Wang (2023), figures 2–4,
// https://doi.org/10.34133/space.0035 and the finer Mengtian figure at
// https://www.cmse.gov.cn/fxrw/mengtian/mtjj/202211/t20221106_51282.html
// The station drawings define envelopes, not CAD. Offsets inside those
// envelopes and silhouettes of visiting vehicles are illustrative.
export const modules=[
 {id:'tianhe',length:16.6,diameter:4.2},
 {id:'wentian',length:17.9,diameter:4.2},
 {id:'mengtian',length:17.88,diameter:4.2}
]
// Solar wing single-side dimensions refer to their full assemblies,
// including drives. An illustrative 55.48 m span satisfies "over 55 m".
// The envelope and offsets below were re-estimated from the 2023 CMSEO
// photo and figs 1, 2 and 8. Cell counts, joints and angles are visual cues.
// Offsets are in the station frame. No photogrammetric accuracy is claimed.
export const wings={
 core:12.6,coreAxis:5.61,coreSpan:28.62,coreStart:2.94,coreWidth:5.78,
 lab:27,span:55.48,axis:18.89,width:5.986,start:4.66
}
export const nodeFace=1.71
export const coreAft=modules[0].length-nodeFace
export const cargoLength=10.6
// Shenzhou-16 fly-around, 2023-10-30. See the three views linked in
// SOURCE.md. Axis = distance aft of the vehicle's docking face; chord =
// short edge of one rigid array. Both are photo estimates, in metres.
// Keep the full deployed envelopes separate from these projected lengths.
// The strong seams divide the wings into fourths and thirds respectively;
// Shenzhou also shows a finer dividing line halfway across each board.
export const visitingWings={
 shenzhou:{axis:6.8,span:17,chord:2.05,panels:4},
 tianzhou:{axis:7.9,span:14.9,chord:3,panels:3}
}
// Stowage pose suggested by the two parallel links above Wentian in
// the fly-around photos. Local +Z runs from the port toward the wing.
// The attachment points and joint angles are illustrative.
export const foldedArm=[
 [.02,2.10,2.41],[.20,2.55,2.42],[.11,2.72,2.92],
 [-.50,2.63,6.67],[-1.11,2.54,6.57],[-.51,2.62,2.82],
 [-.80,2.35,2.41],[-.70,1.98,2.37]
]
// Link centre, rotated with the berthed module, in the assembled frame.
const links=foldedArm.slice(2,6)
const centre=i=>links.reduce((s,p)=>s+p[i],0)/links.length
export const armTarget=[nodeFace+centre(2),centre(1),-centre(0)]
export const stops=[['2021.04.29','天和入轨'],['2022.07.25','问天对接'],['2022.09.30','问天转位'],['2022.11.01','梦天对接'],['2022.11.03','梦天转位'],['2023.10.30','神舟撤离']]
