import * as T from 'three'
import { FixtureMeshes, type Fittings } from './CombustionFittings'
import { VEHICLE_SPEC as S } from './vehicle-spec'

/** Open U-frame. Cross-members sit clear of the sump and the tunnel. */
function frameRails(p: Fittings) {
	const rear = S.dimensions.rearAxleX
	for (const side of [-1, 1]) {
		p.span('steel', [1.12, 0.19, side * 0.36], [1.98, 0.19, side * 0.36], 0.025)
		p.span('steel', [1.25, 0.24, side * 0.48], [1.12, 0.19, side * 0.36], 0.025)
		p.span('steel', [1.65, 0.24, side * 0.48], [1.98, 0.19, side * 0.36], 0.025)
		for (const x of [1.37, 1.75]) p.span('steel', [x, 0.22, side * 0.145], [x, 0.2, side * 0.36], 0.025)
		p.span('steel', [rear - 0.28, 0.19, side * 0.36], [rear + 0.28, 0.19, side * 0.36], 0.025)
	}
	for (const x of [1.12, 1.98, rear - 0.28, rear + 0.28]) p.span('steel', [x, 0.19, -0.36], [x, 0.19, 0.36], 0.025)
}

export function MountingFrames() {
	return (
		<group name="engine-and-suspension-mounting-frames">
			<FixtureMeshes make={frameRails} />
		</group>
	)
}

function bulkhead(p: Fittings) {
	p.box('boot', [1.22, 0.64, 0], [0.018, 0.28, 0.86], 0.006)
	p.box('rubber', [1.224, 0.775, 0], [0.032, 0.023, 0.89], 0.008)
	p.box('cover', [1.234, 0.626, 0], [0.01, 0.182, 0.392], 0.004)
	p.box('boot', [1.24, 0.63, 0], [0.003, 0.15, 0.364], 0.001)
	for (const side of [-1, 1]) {
		p.box('boot', [1.22, 0.29, side * 0.3], [0.018, 0.42, 0.27], 0.005)
		p.box('cover', [1.236, 0.4, side * 0.363], [0.018, 0.261, 0.112], 0.008)
		p.box('rubber', [1.231, 0.349, side * 0.168], [0.028, 0.302, 0.018], 0.008)
		p.span('steel', [1.238, 0.535, side * 0.176], [1.238, 0.716, side * 0.235], 0.009)
		for (const dz of [0.248, 0.344, 0.404]) for (const y of [0.535, 0.744]) p.cap('steel', [1.232, y, side * dz], 'x', 0.006, 0.008, 6)
		for (const dx of [0.042, 0.081, 0.12, 0.159]) p.box('cover', [1.243, 0.63, side * dx], [0.006, 0.112, 0.012], 0.003)
		// The pressed inner wing carries the fluid equipment and intake box.
		p.box('boot', [1.61, 0.398, side * 0.502], [0.767, 0.385, 0.029], 0.013)
		p.box('rubber', [1.62, 0.591, side * 0.495], [0.78, 0.026, 0.046], 0.012)
		p.box('cover', [1.62, 0.308, side * 0.402], [0.766, 0.026, 0.202], 0.011)
		for (const x of [1.296, 1.541, 1.722, 1.943]) {
			p.box('cover', [x, 0.43, side * 0.482], [0.041, 0.255, 0.019], 0.008)
			p.cap('steel', [x, 0.576, side * 0.486], 'y', 0.009, 0.018, 6)
		}
		for (const x of [1.37, 1.75]) {
			p.span('steel', [x, 0.25, side * 0.296], [x, 0.19, side * 0.36], 0.029)
			p.span('steel', [x, 0.246, side * 0.3], [x, 0.215, side * 0.192], 0.021)
			p.cap('boot', [x, 0.243, side * 0.225], 'y', 0.032, 0.027)
			p.cap('cast', [x, 0.262, side * 0.225], 'y', 0.035, 0.012)
			p.cap('alloy', [x, 0.271, side * 0.225], 'y', 0.012, 0.012, 6)
		}
	}
	// Bulkhead conduit, grommets, coil harness and fuel feed. The two
	// forward ends meet the CAD-frame loom at (-.21,.414,-.094) and rail.
	for (const y of [0.734, 0.751]) {
		p.hose(
			'rubber',
			[
				[1.225, y, 0.385],
				[1.249, y, 0.292],
				[1.247, y, 0],
				[1.249, y, -0.292],
				[1.225, y, -0.384],
			],
			0.007,
		)
		for (const z of [-0.18, 0, 0.18]) p.cap('steel', [1.248, y, z], 'z', 0.0083, 0.009)
	}
	p.hose(
		'rubber',
		[
			[1.244, 0.733, -0.095],
			[1.277, 0.734, -0.09],
			[1.315, 0.718, -0.094],
			[1.354, 0.717, -0.094],
		],
		0.008,
		8,
	)
	p.hose(
		'boot',
		[
			[1.226, 0.591, -0.089],
			[1.274, 0.606, -0.089],
			[1.319, 0.669, -0.141],
			[1.38, 0.675, -0.141],
		],
		0.005,
	)
	p.cap('steel', [1.236, 0.591, -0.089], 'x', 0.012, 0.019)
	p.cap('bronze', [1.349, 0.674, -0.141], 'x', 0.007, 0.014, 6)
}

function brakeHydraulics(p: Fittings) {
	// Brake booster, master cylinder and hard lines to the valve body.
	p.cap('rubber', [1.266, 0.636, 0.345], 'x', 0.084, 0.073, 32)
	p.ring('steel', [1.275, 0.636, 0.345], 'x', 0.084, 0.005, 36)
	p.cap('boot', [1.302, 0.636, 0.345], 'x', 0.067, 0.009, 32)
	p.cap('steel', [1.307, 0.636, 0.345], 'x', 0.036, 0.008, 32)
	p.cap('cast', [1.384, 0.636, 0.345], 'x', 0.023, 0.153, 22)
	p.cap('steel', [1.457, 0.636, 0.345], 'x', 0.019, 0.014, 12)
	for (const x of [1.347, 1.409]) {
		p.cap('cast', [x, 0.636, 0.345], 'x', 0.027, 0.014)
		p.cap('rubber', [x, 0.661, 0.345], 'y', 0.012, 0.023)
	}
	p.box('porcelain', [1.378, 0.694, 0.345], [0.114, 0.054, 0.069], 0.016)
	p.box('cast', [1.378, 0.69, 0.345], [0.115, 0.003, 0.071], 0.001)
	p.cap('rubber', [1.4, 0.728, 0.345], 'y', 0.023, 0.018, 24)
	p.ring('amber', [1.4, 0.737, 0.345], 'y', 0.013, 0.0017)
	p.box('cast', [1.477, 0.437, 0.42], [0.127, 0.092, 0.087], 0.007)
	p.box('rubber', [1.477, 0.437, 0.468], [0.142, 0.096, 0.036], 0.007)
	p.cap('boot', [1.477, 0.437, 0.346], 'z', 0.037, 0.064, 24)
	p.cap('steel', [1.477, 0.437, 0.316], 'z', 0.032, 0.004, 24)
	p.hose(
		'rubber',
		[
			[1.283, 0.674, 0.401],
			[1.314, 0.672, 0.448],
			[1.381, 0.582, 0.457],
			[1.452, 0.464, 0.464],
		],
		0.006,
	)
	for (let i = 0; i < 2; i++) {
		const x = 1.347 + 0.062 * i
		p.cap('bronze', [x, 0.636, 0.376], 'z', 0.007, 0.013, 6)
		p.hose(
			'steel',
			[
				[x, 0.636, 0.379],
				[x, 0.627, 0.405 + i * 0.015],
				[x + 0.01, 0.545, 0.403 + i * 0.017],
				[1.44 + 0.02 * i, 0.519, 0.412],
				[1.44 + 0.02 * i, 0.484, 0.412],
			],
			0.003,
		)
	}
	for (let i = 0; i < 5; i++) {
		const x = 1.44 + i * 0.02
		p.cap('bronze', [x, 0.489, 0.412], 'y', 0.007, 0.014, 6)
		if (i > 1)
			p.hose(
				'steel',
				[
					[x, 0.492, 0.412],
					[x, 0.52, 0.435],
					[x + 0.006, 0.521, 0.452],
					[x + 0.033, 0.483, 0.493],
				],
				0.003,
			)
	}
}

function airFilter(p: Fittings) {
	const z = -0.399
	p.box('rubber', [1.752, 0.513, z], [0.264, 0.154, 0.181], 0.022)
	p.box('boot', [1.752, 0.613, z], [0.27, 0.077, 0.191], 0.016)
	p.box('steel', [1.752, 0.58, z], [0.277, 0.008, 0.194], 0.004)
	p.box('rubber', [1.738, 0.652, z], [0.217, 0.007, 0.159], 0.003)
	for (let i = 0; i < 8; i++) p.box('boot', [1.651 + 0.025 * i, 0.66, z], [0.011, 0.013, 0.143], 0.004)
	for (const x of [1.65, 1.852])
		for (const dz of [-0.096, 0.096]) {
			p.box('steel', [x, 0.581, z + dz], [0.019, 0.035, 0.004], 0.002)
			p.span('alloy', [x - 0.008, 0.594, z + dz], [x + 0.008, 0.594, z + dz], 0.0036)
		}
	for (const x of [1.665, 1.813]) {
		p.cap('boot', [x, 0.378, z], 'y', 0.031, 0.116)
		p.ring('steel', [x, 0.33, z], 'y', 0.031, 0.003)
	}
	// Intake hose around the back of the plenum. Leave room for the
	// firewall at x=1.229 and the coolant hose at the front of the engine.
	p.hose(
		'rubber',
		[
			[1.319, 0.655, -0.233],
			[1.284, 0.655, -0.233],
			[1.268, 0.648, -0.25],
			[1.27, 0.625, -0.322],
			[1.316, 0.604, z],
			[1.398, 0.598, z],
		],
		0.03,
		0,
		32,
	)
	p.hose(
		'boot',
		[
			[1.391, 0.598, z],
			[1.445, 0.598, z],
			[1.55, 0.598, z],
		],
		0.034,
		14,
	)
	p.cap('rubber', [1.588, 0.598, z], 'x', 0.034, 0.082, 24)
	for (const x of [1.39, 1.557, 1.612]) p.cap('alloy', [x, 0.598, z], 'x', 0.036, 0.01, 24)
	p.cap('steel', [1.311, 0.655, -0.233], 'x', 0.033, 0.012, 28)
	p.box('boot', [1.582, 0.631, z], [0.036, 0.031, 0.037], 0.006)
	p.hose(
		'rubber',
		[
			[1.582, 0.637, z],
			[1.558, 0.651, -0.434],
			[1.448, 0.622, -0.454],
			[1.376, 0.559, -0.461],
			[1.23, 0.55, -0.403],
		],
		0.0046,
	)
	p.hose(
		'boot',
		[
			[1.867, 0.532, z],
			[1.951, 0.532, z],
			[2.05, 0.512, -0.361],
			[2.089, 0.512, -0.361],
		],
		0.042,
	)
	p.box('rubber', [2.083, 0.512, -0.361], [0.02, 0.095, 0.112], 0.008)
	p.box('boot', [2.094, 0.512, -0.361], [0.008, 0.077, 0.091], 0.004)
	for (const y of [0.49, 0.512, 0.534]) p.box('rubber', [2.099, y, -0.361], [0.007, 0.01, 0.085], 0.002)
}

function outlet(p: Fittings) {
	// The hot pipe drops behind the collector, then bends inboard through
	// the tunnel opening above the rear cross-member.
	p.hose(
		'heat',
		[
			[1.318, 0.52, 0.233],
			[1.285, 0.52, 0.233],
			[1.266, 0.493, 0.248],
			[1.264, 0.414, 0.26],
			[1.275, 0.354, 0.254],
			[1.268, 0.273, 0.183],
			[1.218, 0.264, 0.122],
			[1.07, 0.264, 0.118],
		],
		0.0255,
		0,
		40,
	)
	p.ring('steel', [1.309, 0.52, 0.233], 'x', 0.027, 0.004, 28)
	p.cap('heat', [1.265, 0.435, 0.257], 'y', 0.03, 0.073, 24)
	for (let i = 0; i < 7; i++) p.ring('steel', [1.265, 0.407 + i * 0.009, 0.257], 'y', 0.03, 0.002, 24)
	p.cap('steel', [1.269, 0.383, 0.258], 'y', 0.028, 0.012, 22)
	p.hose(
		'boot',
		[
			[1.357, 0.575, 0.233],
			[1.351, 0.59, 0.22],
			[1.281, 0.593, 0.212],
			[1.233, 0.574, 0.21],
		],
		0.003,
	)
	p.cap('rubber', [1.231, 0.574, 0.21], 'x', 0.009, 0.01)
}

function cooling(p: Fittings) {
	p.box('rubber', [2.07, 0.47, 0], [0.045, 0.25, 0.57], 0.009)
	p.box('boot', [2.094, 0.47, 0], [0.006, 0.222, 0.518], 0.003)
	for (let i = 0; i < 27; i++) p.box('steel', [2.098, 0.366 + i * 0.008, 0], [0.003, 0.003, 0.51])
	for (let i = -10; i <= 10; i++) p.box('boot', [2.099, 0.47, i * 0.024], [0.003, 0.219, 0.0028])
	for (const side of [-1, 1]) {
		p.box('boot', [2.07, 0.47, 0.273 * side], [0.066, 0.257, 0.041], 0.009)
		p.box('steel', [2.07, 0.59, 0.273 * side], [0.07, 0.012, 0.043], 0.004)
		p.span('steel', [1.975, 0.19, 0.297 * side], [2.066, 0.349, 0.273 * side], 0.017)
		p.span('steel', [1.944, 0.557, 0.491 * side], [2.067, 0.565, 0.279 * side], 0.014)
		p.cap('alloy', [2.067, 0.6, 0.273 * side], 'y', 0.009, 0.009, 6)
		const z = 0.11 * side
		p.ring('boot', [2.029, 0.46, z], 'x', 0.081, 0.006, 40)
		p.cap('boot', [2.028, 0.46, z], 'x', 0.021, 0.031, 24)
		for (let i = 0; i < 7; i++) {
			const a = (2 * Math.PI * i) / 7
			p.add('rubber', new T.BoxGeometry(0.004, 0.061, 0.02).rotateY(0.48).translate(0, 0.047, 0).rotateX(a).translate(2.031, 0.46, z))
		}
	}
	p.span('cover', [2.063, 0.593, -0.261], [2.063, 0.593, 0.261], 0.01)
	p.cap('cast', [2.067, 0.604, 0.181], 'y', 0.021, 0.014)
	p.cap('boot', [2.067, 0.617, 0.181], 'y', 0.024, 0.014, 12)
	p.cap('amber', [2.067, 0.625, 0.181], 'y', 0.011, 0.002)
	// Molded overflow tank with a level indicator and two connections.
	p.box('boot', [1.82, 0.402, 0.42], [0.153, 0.024, 0.144], 0.008)
	p.box('porcelain', [1.82, 0.491, 0.42], [0.14, 0.158, 0.128], 0.019)
	p.box('coolant', [1.891, 0.469, 0.418], [0.004, 0.066, 0.038], 0.002)
	p.box('cast', [1.82, 0.509, 0.42], [0.146, 0.006, 0.134], 0.003)
	for (const y of [0.457, 0.477, 0.497]) p.box('porcelain', [1.893, y, 0.424], [0.003, 0.003, 0.023])
	p.cap('cast', [1.82, 0.571, 0.42], 'y', 0.023, 0.01)
	p.cap('rubber', [1.82, 0.582, 0.42], 'y', 0.026, 0.014, 16)
	p.ring('amber', [1.82, 0.589, 0.42], 'y', 0.015, 0.002)
	p.cap('amber', [1.82, 0.59, 0.42], 'y', 0.004, 0.002, 3)
	for (const x of [1.769, 1.871]) p.cap('steel', [x, 0.36, 0.42], 'y', 0.012, 0.08)
	p.hose(
		'rubber',
		[
			[1.88, 0.546, 0.421],
			[1.925, 0.546, 0.421],
			[1.972, 0.537, 0.333],
			[2.033, 0.541, 0.272],
		],
		0.007,
	)
	p.hose(
		'rubber',
		[
			[1.875, 0.444, 0.4],
			[1.935, 0.425, 0.374],
			[1.969, 0.354, 0.264],
			[2.032, 0.366, 0.226],
			[2.054, 0.366, 0.22],
		],
		0.011,
	)
	p.cap('alloy', [1.899, 0.546, 0.421], 'x', 0.008, 0.01)
	p.cap('alloy', [2.036, 0.366, 0.225], 'x', 0.012, 0.011)
}

/** The longitudinal engine sits forward of the cowl. A sealed plenum
 * bridges the gap from the base of the windscreen to the rear of the bay. */
function cowl(p: Fittings) {
	p.box('boot',[1.584,.079,0], [1.119,.015,1.042], .005)
	p.box('boot', [.923,.647,0], [.556,.16,1.036], .028)
	p.box('cover', [.931,.751,0], [.54,.077,.931], .018)
	p.box('rubber', [1.197,.757,0], [.033,.049,.966], .012)
	p.box('boot', [.738,.787,0], [.102,.028,.85], .008)
	for(const side of [-1,1]) {
		p.box('rubber', [.949,.782,side*.28], [.221,.034,.326], .016)
		for(let i=0;i<12;i++)
			p.box('boot', [.852+i*.017,.799,side*.28], [.009,.011,.278],.003)
		for(const z of [.085,.449]) {
			p.cap('steel',[1.098,.792,side*z],'y',.012,.012,6)
			p.cap('boot',[1.098,.799,side*z],'y',.006,.002,6)
		}
		p.span('rubber',[1.123,.74,.44*side],[1.215,.649,.42*side],.016)
	}
}

function bayEquipment(p: Fittings) {
	cowl(p)
	bulkhead(p)
	brakeHydraulics(p)
	airFilter(p)
	outlet(p)
	cooling(p)
}

/** Equipment stays with the body when the isolated engine moves to the bench. */
export function EngineBayHardware() {
	return (
		<group name="engine-bay-hardware">
			<MountingFrames />
			<FixtureMeshes make={bayEquipment} />
		</group>
	)
}
