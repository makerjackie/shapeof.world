import * as T from 'three'

/** Small tree studies in the far court. These sit on the paving, in
 * tower coordinates, with their cast shadows projected to the west.
 * Per-tree cutouts keep the canopy out of the geometry budget. */
export function courtTrees(texture: T.Texture, opacity: T.IUniform<number>, observer: T.IUniform<T.Vector3>) {
	const position: number[] = [],
		data: number[] = [],
		index: number[] = []
	let seed = 27988
	const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
	function crown(x: number, z: number, height: number, species: number, shade = 1) {
		const h = height * (0.81 + 0.36 * rand()),
			w = h * (species < 3 ? 0.504 + 0.29 * rand() : 1.05 + 0.22 * rand())
		const k = position.length / 3
		for (const ground of [0, 1]) {
			for (let i = 0; i < 4; i++) {
				position.push(x, -8, z)
				data.push(((i % 2) - 0.5) * w, Math.floor(i / 2) * h, species + ground * 6, shade)
			}
		}
		for (const j of [k, k + 4]) index.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
	}
	for (const sign of [-1, 1]) {
		for (let i = 0; i < 43; i++) {
			const z = i * 3940 - 83120
			crown(sign * (53400 + rand() * 26600), z, 9800 + rand() * 9600, Math.floor(6 * rand()), 0.78)
		}
		for (let i = 0; i < 9; i++) {
			const x = sign * (29510 + 5630 * rand())
			const z = -39500 + 7840 * i + 1650 * rand()
			crown(x, z, 5540 + 3890 * rand(), Math.floor(5 * rand()), 0.78 + rand() * 0.26)
		}
		for (let i = 0; i < 22; i++) {
			const z = sign * (57781 + rand() * 16110)
			const x = -49627 + 4690 * i
			if (sign === 1 && x > -11620 && x < 47900) continue
			crown(x, z, 8600 + 5641 * rand(), Math.floor(rand() * 6), 1.25)
		}
	}
	// Two low clusters frame the end of the approach.
	crown(-23600, 39881, 15000, 4, 0.66)
	crown(-28730, 32291, 11730, 1, 0.64)
	crown(-36270, 46090, 14930, 2, 0.54)
	crown(41310, 26016, 11530, 0)
	crown(44870, 31367, 9120, 5)
	const geo = new T.BufferGeometry()
	geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
	geo.setAttribute('leaf', new T.Float32BufferAttribute(data, 4))
	geo.setIndex(index)
	const mat = new T.ShaderMaterial({
		uniforms: { opacity, observer, trees: { value: texture } },
		transparent: true,
		depthWrite: false,
		side: T.DoubleSide,
		vertexShader: `attribute vec4 leaf;
		uniform vec3 observer;
		varying vec2 sampleAt;
		varying vec4 light;
		void main(){
			float ground=step(5.5,leaf.z);
			float tree=leaf.z-ground*6.;
			vec3 side=normalize(vec3(observer.z-position.z,0.,position.x-observer.x));
			vec3 p=position;
			if(ground>.5)p+=vec3(-leaf.y*3.6,5.,leaf.x-leaf.y*.61);
			else p+=side*leaf.x+vec3(0.,leaf.y,0.);
			sampleAt=(vec2(mod(tree,3.),1.-floor(tree/3.))+
					vec2(step(0.,leaf.x),step(.01,leaf.y)))/vec2(3.,2.);
			light=vec4(ground,smoothstep(30500.,106000.,length(position.xz)),leaf.w,distance(observer.xz,position.xz));
			gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
		}`,
		fragmentShader: `uniform sampler2D trees;
		uniform float opacity;
		varying vec2 sampleAt;
		varying vec4 light;
		void main(){
			vec4 leaf=texture2D(trees,sampleAt);
			float a=smoothstep(.15,.82,leaf.a)*opacity;
			a*=smoothstep(24200.,53000.,light.a);
			if(a<.01)discard;
			vec3 tone=mix(leaf.rgb*light.z,vec3(.362,.289,.261),light.y*.93);
			if(light.x>.5)gl_FragColor=vec4(.035,.028,.061,a*.34);
			else gl_FragColor=vec4(tone,a);
		}`,
	})
	const mesh = new T.Mesh(geo, mat)
	mesh.name = 'garden'
	mesh.frustumCulled = false
	mesh.renderOrder = 1
	return mesh
}
