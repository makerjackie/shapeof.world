import type { Piece, Spot } from './inventory'

// Studio floor, in the same metre coordinates as the chassis. A third
// component turns the part through whole quarters about the floor normal.
export const wide: Record<Piece, Spot> = {
	flankL:[0,-1.62], flankR:[0,1.62], rear:[-2.73,0], front:[2.81,0],
	doorL:[0,-2.59], doorR:[0,2.59], glassL:[0,-3.31], glassR:[0,3.31],
	wheelFL:[1.40,-2.59], wheelFR:[1.40,2.59], wheelRL:[-1.40,-2.59], wheelRR:[-1.40,2.59],
	nutsFL:[1.4,-3.17], nutsFR:[1.4,3.17], nutsRL:[-1.4,-3.17], nutsRR:[-1.4,3.17],
	mirrorL:[.88,-3.30], mirrorR:[.88,3.30], quarterL:[-.95,-3.30], quarterR:[-.95,3.30],
	rotorFL:[2.10,-2.39], rotorFR:[2.10,2.39], rotorRL:[-2.10,-2.39], rotorRR:[-2.10,2.39],
	caliperFL:[2.10,-2.83,1], caliperFR:[2.10,2.83,1], caliperRL:[-2.10,-2.83,1], caliperRR:[-2.10,2.83,1],
	hood:[4.03,0], cooler:[5.33,0], hatch:[-3.35,0], dash:[-5.32,0],
	driver:[-4.30,-.78], seatL:[-4.30,-.25], seatR:[-4.30,.27], back:[-4.30,.75],
	roof:[4.22,-1.85], tub:[-4.20,1.85], steering:[-4.90,-1.85],
	backlight:[-3.56,-1.85], diff:[-2.73,-1.85], screen:[5.03,1.85],
	lampRL:[-2.64,1.48], lampRR:[-2.64,2.24],
	wiperL:[2.64,-1.48], wiperR:[2.64,-2.26],
	engine:[3.95,1.45], gearbox:[3.95,2.11], airbox:[2.93,1.32], battery:[2.74,1.79],
	handwheel:[2.79,2.26], gas:[3.14,2.30,1], pedal:[3.33,2.30],
	loom:[-2.95,-3.24], shaft:[-2.78,3.17],
	linerFL:[5.07,-3.08], linerFR:[5.07,3.08], linerRL:[-5.07,-3.08], linerRR:[-5.07,3.08],
	strutFL:[4.24,-3.08], strutFR:[4.24,3.08],
	strutRL:[-4.22,-3.08], strutRR:[-4.22,3.08],
	lampFL:[3.41,-3.08,1], lampFR:[3.41,3.08,1],
}
// The camera looks along +X down the page. The seats form a row at
// the rear, glazing flanks the sheet metal and drive parts face the nose.
export const tall: Record<Piece, Spot> = {
	flankL:[0,-1.61], flankR:[0,1.61], rear:[-2.83,0], front:[2.81,0],
	doorL:[0,-2.55], doorR:[0,2.55], glassL:[-5.18,-2.97], glassR:[-5.18,2.97],
	wheelFL:[1.4,-2.55], wheelFR:[1.4,2.55], wheelRL:[-1.4,-2.55], wheelRR:[-1.4,2.55],
	nutsFL:[1.4,-3.10], nutsFR:[1.4,3.10], nutsRL:[-1.4,-3.10], nutsRR:[-1.4,3.10],
	mirrorL:[.52,-3.15], mirrorR:[.52,3.15], quarterL:[-.43,-3.15], quarterR:[-.43,3.15],
	rotorFL:[2.10,-2.45], rotorFR:[2.10,2.45], rotorRL:[-2.10,-2.45], rotorRR:[-2.10,2.45],
	caliperFL:[2.10,-2.88,1], caliperFR:[2.10,2.88,1], caliperRL:[-2.10,-2.88,1], caliperRR:[-2.10,2.88,1],
	hood:[4.65,0], cooler:[3.38,0], hatch:[-3.47,0], tub:[-5.09,0],
	driver:[-5.74,-2.44], seatL:[-5.74,-1.95], seatR:[-5.74,-1.46], back:[-5.74,-1.02],
	roof:[3.85,-1.82], steering:[3.26,1.85], screen:[4.62,1.86], backlight:[-4.66,1.88],
	lampRL:[-3.00,-1.43], lampRR:[-3.00,1.43], diff:[-4.68,-1.85],
	dash:[-5.88,1.89], wiperL:[4.67,-2.94,1], wiperR:[4.67,2.94,1],
	engine:[5.85,1.49], gearbox:[5.85,2.18], airbox:[5.79,-1.36], battery:[5.93,-1.87],
	handwheel:[5.53,-1.93], gas:[5.91,-2.32,1], pedal:[5.60,-2.34],
	loom:[6.17,0,1], shaft:[5.67,0,1],
	linerFL:[3.11,-3.00], linerFR:[3.11,3.00], linerRL:[-2.91,-2.23], linerRR:[-2.91,2.23],
	strutFL:[3.95,-2.97], strutFR:[3.95,2.97], strutRL:[-3.72,-2.23], strutRR:[-3.72,2.23],
	lampFL:[5.91,-2.95,1], lampFR:[5.91,2.95,1],
}
