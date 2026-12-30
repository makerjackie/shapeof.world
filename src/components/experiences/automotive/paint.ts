import * as T from 'three'

// The clear layer sees a higher-resolution version of the photographic set
// than the diffuse PMREM. Evaluate the long sources analytically to keep
// their edges sharp in close-up and integrate their footprint at a distance.
const studio = `
float strip(float d, float radius, float softness) {
  float w = max(softness, .67*fwidth(d));
  float energy = min(1.,1.42*radius/w);
  return energy*(1.-smoothstep(radius-w,radius+w,abs(d)));
}
float studioRay(vec3 p, vec3 r) {
  // The curved backdrop joins the two side strips around the end of
  // the car. Camera and surface height both affect the apparent horizon.
  float elevation = r.y + .067*(p.y-.8);
  float wall = smoothstep(-.024,.42,r.z);
  float west = p.y+(p.z+4.2)*r.y/max(.024,-r.z);
  float edge = (strip(west-2.79,.083,.139)*1.09+strip(west-3.42,.28,.41)*.47)
    *smoothstep(.12,.43,-r.z);
  float band = strip(elevation-.481,.111,.083);
  float line = strip(elevation-.424,.039,.026);
  float bounce = strip(elevation-.18,.061,.066);
  // Overhead box with a separate diffuser, long axis parallel to the car.
  vec3 top = p + (4.85-p.y)*r/max(.025,r.y);
  float cover = strip(top.x+.43,6.4,1.54)*smoothstep(.18,.53,r.y);
  float key = strip(top.z+.88,.281,.171);
  float rim = strip(top.z-1.61,.102,.113);
  return (.04+.96*wall)*(band*1.41+line*12.8) + .24*bounce+edge + cover*(6.79*key+3.61*rim);
}
`

export function coated(color: string, glass = false) {
	const material = new T.MeshPhysicalMaterial({
		color,
		metalness: glass ? 0.13 : 0.59,
		roughness: glass ? 0.106 : 0.325,
		side: T.DoubleSide,
		clearcoat: 1,
		clearcoatRoughness: glass ? 0.084 : 0.102,
		...(glass ? { transparent: true, opacity: 0.58, depthWrite: false } : {}),
	})
	material.forceSinglePass = true
	material.customProgramCacheKey = () => (glass ? 'studio-windscreen' : 'studio-basecoat')
	material.onBeforeCompile = (shader) => {
		const varying = 'varying vec3 panelPosition;\n'
		shader.vertexShader =
			varying + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npanelPosition = position;')
		shader.fragmentShader =
			varying +
			studio +
			shader.fragmentShader
				.replace(
					'#include <color_fragment>',
					glass
						? '#include <color_fragment>'
						: `
          float shut = 0.;
          #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
            // Red carries contact occlusion. Green encodes the distance
            // in metres to the nearest returned edge, up to 130 mm.
            diffuseColor.rgb *= vColor.r;
            float distanceToEdge = .13*vColor.g;
            float kernel = clamp(fwidth(distanceToEdge), .0001, .021);
            shut = (1.-smoothstep(0., .0007+.92*kernel, distanceToEdge))
              * mix(.28,.72,smoothstep(.001,.008,kernel));
          #endif
        `,
				)
				.replace(
					'#include <roughnessmap_fragment>',
					`
        #include <roughnessmap_fragment>
        ${
					glass
						? ''
						: `
        // Micron-scale inclusions resolve into a satin lobe at a distance.
        vec3 flake = fract(floor(panelPosition*1250.) * vec3(.1031,.1030,.0973));
        flake += dot(flake,flake.yzx+33.33);
        float micro = (fract((flake.x+flake.y)*flake.z)-.5) *
          (1.-smoothstep(.0005,.0035,length(fwidth(panelPosition))));
        roughnessFactor += .094 * micro;
        diffuseColor.rgb *= 1. + .17*micro;`
				}
        `,
				)
				.replace(
					'#include <lights_fragment_maps>',
					`
          #include <lights_fragment_maps>
          #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
            radiance *= ${glass ? '.54' : '.21'};
            #ifdef USE_CLEARCOAT
              clearcoatRadiance *= ${glass ? '.42' : '.082'};
            #endif
          #endif
        `,
				)
				.replace(
					'#include <opaque_fragment>',
					`
          vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float VdotN = clamp(dot(normalize(vViewPosition),normal),0.,1.);
          vec3 p = cameraPosition - inverseTransformDirection(vViewPosition,viewMatrix)*length(vViewPosition);
          float fresnel = .038 + .962*pow(1.-VdotN,5.);
          float band = studioRay(p,r);
          ${
						glass
							? `
            diffuseColor.a = min(.92, .625 + .35*fresnel+.048*band) * (opacity/.58);
            outgoingLight += vec3(.93,.964,1.) * min(.34,(.55*band+.075)*fresnel);`
							: `
            float floorLight = smoothstep(.238,.616,-r.y)*(1.-.68*smoothstep(.627,.889,-r.y));
            float sky = smoothstep(-.12,.64,r.y);
            float flag = 1.-smoothstep(.015,.16,abs(r.y+.091));
            float peak = max(max(outgoingLight.r,outgoingLight.b)-.52,0.);
            outgoingLight /= 1.+.91*peak*peak/(.145+peak);
            outgoingLight *= .65+.66*sky-.344*flag+.23*floorLight;
            outgoingLight += diffuse.rgb*(.32*sky+.596*floorLight+.015*band)*(1.-fresnel);
            vec3 paper = vec3(1.,.971,.938);
            outgoingLight += paper*min(.73,(band+floorLight*1.28+.18*sky)*fresnel);
            outgoingLight *= 1.-shut;`
					}
          #include <opaque_fragment>
        `,
				)
	}
	return material
}
