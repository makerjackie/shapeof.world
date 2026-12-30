import { DESIGN } from './model'

// Shutter open for 1/24 s, with a triangular time weighting. The same
// angular exposure applies to the spinner and the fan, in revolutions.
export const turnsPerExposure = DESIGN.lowRpm / (60 * 24)

// Exact convolution of a repeating interval [0,width) with that shutter.
// This is the second primitive of the indicator: completed periods and
// the partial last period. The centred difference gives a tent filter,
// even when several blade spacings pass in one frame.
export const exposure = /* glsl */ `
  vec3 primitive(float x,vec3 width){
    float n=floor(x), f=x-n;
    vec3 end=max(vec3(0.),f-width);
    return .5*(n*width*(n+1.+2.*f-width)+f*f-end*end);
  }
  vec3 swept(float phase,vec3 width,float turns){
    float x=fract(phase), h=max(.001,.5*turns);
    return clamp((primitive(x+h,width)-2.*primitive(x,width)+primitive(x-h,width))/(h*h),0.,1.);
  }
`
