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
export const stops=[['2021.04.29','天和入轨'],['2022.07.25','问天对接'],['2022.09.30','问天转位'],['2022.11.01','梦天对接'],['2022.11.03','梦天转位'],['2023.10.30','神舟撤离']]
