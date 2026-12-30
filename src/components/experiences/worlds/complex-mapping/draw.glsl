uniform vec2 travel; // distance to clear the right and bottom of the view
void main() {
  vec2 board=(gl_FragCoord.xy-view.xy)/view.z;
  float px=1./view.z;
  vec3 wood=woodAt(board);
  vec3 colour=wood;
  bool mapOnTop=globe>0. && opening>=1.;
  float slip=mapOnTop ? 0. : globe*(1.21-.21*globe);
  vec2 shift=vec2(travel.x,.29)*slip;
  if(globe<1.) {
    vec2 at=board;
    float pixel=px;
    float size=mix(1.,magnifierSize,lens.z);
    vec2 local=along(board-lens.xy,handle)/size;
    bool onGlass=lens.w>.001 && abs(local.y)<.53 && local.x>-.54 && local.x<1.4;
    if(onGlass && length(local)<.282) {
      vec2 source=throughGlass(local,mix(.056,glass.w,lens.z)*lens.w,pixel);
      at=mix(board,lens.xy+size*mat2(handle,vec2(-handle.y,handle.x))*source,lens.w);
      colour=woodAt(at);
    }
    colour=paperAt(at-shift,colour,pixel);
    if(onGlass) colour=readingGlass(colour,local,px/size);
    if(snipping>.001) {
      vec2 p=rotate2(board-shift,-angle-axis);
      colour=tailings(colour,p,px,snipping);
      float s=axis>0.?.614:.765;
      vec2 point=(p+vec2((1.-incision)*1.048,0.))/s+vec2(.422,0.);
      colour=shears(colour,point,incision,px/s,snipping);
    }
  }
  if(globe>.0) {
    float loose=1.-globe;
    vec2 offset=mapOnTop ? vec2(travel.x,-.41)*loose : vec2(-.172,-travel.y)*pow(loose,1.34);
    colour=atlasAt(rotate2(board-offset,mapOnTop ? .082*loose : 0.),colour,px);
  }
  fragColor=vec4(colour,1.);
}
