import {Matrix3,Matrix4,Quaternion,Vector3} from 'three'

// Reference views for uncropped images in the gallery. Fit a perspective
// camera to visible contours only. The rotations are local viewing aids,
// never attitude records or recovered flight-camera intrinsics.
function frame(eye,aim,vertical,width,height,focal){
 const axes=new Matrix4().lookAt(new Vector3(...eye),new Vector3(...aim),new Vector3(...vertical))
 return {
  eye,axes,up:new Vector3(0,1,0).transformDirection(axes).toArray(),
  yaw:0,pitch:0,aspect:width/height,fov:360/Math.PI*Math.atan(height/(2*focal))
 }
}
export const referenceViews={
 // Tianhe, Wentian and Mengtian arrival frames. The camera fits visible
 // edges of portals, monitors and stowage. The source videos use wider,
 // sometimes distorted lenses, so this is not a pixel registration.
 room0:frame([-0.10482,0.59035,5.198],[-0.15983,-0.33039,2.34332],[-0.05826,0.95043,-0.30543],1366,768,640.73),
 room1:frame([0.03955,0.47797,-2.39155],[-0.00015,-0.44724,0.46194],[0.01569,0.95107,0.30859],680,369,501.36),
 room2:frame([0.14765,0.339,0.98135],[0.19041,-0.14772,3.94129],[0.04141,0.986,0.16154],430,376,261.43),
 // Figure 17 is a portrait of the rack, not a shot of the installed bay.
 // Fit the front plate seams in the separate +Z-facing inspection view.
 technology:frame([.0252,.315,1.7436],[.0275,.0107,0],[-.00143,.98510,-.17196],453,660,649.1),
 // CMSEO Wentian solar array. Roots, tips, transverse bands and the canister.
 array:frame([15.394,5.465,-3.177],[18.836,-2.177,-9],[.852,.501,-.153],1500,712,725.5),
 // CNS Mengtian footage. Door frame, circular window and low stowage.
 freight:frame([-.172,.428,-1.157],[-.064,-.142,-4.06],[.001,.981,-.193],927,556,289.7)
}
// Only the angle of Earth's limb is taken from the wing photo.
// In the main scene +Y remains zenith. Neither view locates the spacecraft.
const down=new Vector3(-.746,-.659,.099).normalize()
const turn=new Quaternion().setFromUnitVectors(down,new Vector3(0,-1,0))
export const wingLight={
 skyRotation:new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(turn)),
 sun:[.81,.87,-.063],skyCloud:.72
}

// Match the photograph's contain fit, zoom and pan with an off-centre
// frustum. Keep the eye and the model fixed. Differences remain visible.
export function cropProjection(fov,aspect,width,height,zoom,dx,dy){
 const imageHeight=Math.min(height,width/aspect)*zoom
 return {
  fov:360/Math.PI*Math.atan(Math.tan(Math.PI*fov/360)*height/imageHeight),
  shift:zoom-1+2*dx/width,rise:1-zoom-2*dy/height
 }
}
