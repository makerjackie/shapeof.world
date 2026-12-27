import { ENGINE_EXPLOSION, ENGINE_GEOMETRY as C, VEHICLE_SPEC } from './vehicle-spec'

const E = VEHICLE_SPEC.engine
const G = E.geometry
const centerX = E.cylinder1X - E.cylinderSpacing * 1.5
export type EnginePartId = keyof typeof ENGINE_EXPLOSION
export type EnginePoint = [number, number, number]
export type EngineText = { zh: string; en: string }
export interface EnginePart {
	id: EnginePartId
	name: EngineText
	description: EngineText
	material: EngineText
	count: number
	data: { label: EngineText; value: string | EngineText }[]
	offset: readonly [number, number, number]
	anchor: EnginePoint
	partIds: string[]
}
const text = (zh: string, en: string): EngineText => ({ zh, en })
const numberIds = (prefix: string, count: number) =>
	Array.from({ length: count }, (_, i) => `${prefix}-${i + 1}`)
const valveIds = (prefix: string) =>
	['intake', 'exhaust'].flatMap((side) =>
		[1, 2, 3, 4].flatMap((cylinder) =>
			[1, 2].map((index) => `${prefix}-${side}-${cylinder}-${index}`),
		),
	)
const aluminum = text('铸铝合金', 'Cast aluminum')
const steel = text('机加工合金钢', 'Machined alloy steel')
const millimetres = (metres: number) => `${Number((metres * 1000).toFixed(3))} mm`
const part = (
	id: EnginePartId,
	name: EngineText,
	description: EngineText,
	material: EngineText,
	count: number,
	anchor: EnginePoint,
	partIds: string[],
	data: EnginePart['data'],
): EnginePart => ({
	id,
	name,
	description,
	material,
	count,
	anchor,
	partIds,
	data,
	offset: ENGINE_EXPLOSION[id],
})

/** Card data come from the CAD parts as installed (bounding boxes measured in the engine frame,
 * millimetres; see SOURCES.md) and from the calculated timing. Anchors are fallbacks only: the scene
 * projects each group's own meshes. */
const cad = (zh: string, en: string, value: string | EngineText) => ({ label: text(zh, en), value })
export const ENGINE_PARTS: readonly EnginePart[] = [
	part(
		'ignition-coils',
		text('点火线圈与火花塞', 'Ignition coils & spark plugs'),
		text(
			'线圈升高电压，火花塞按 1–3–4–2 的顺序跳火。',
			'Coils raise the voltage. Plugs fire in the order 1–3–4–2.',
		),
		text('铜、陶瓷与钢', 'Copper, ceramic and steel'),
		8,
		[E.cylinder1X, G.camY + G.coilHeight, 0],
		[...numberIds('ignition-coil', 4), ...numberIds('spark-plug', 4)],
		[{ label: text('点火顺序', 'Firing order'), value: '1 — 3 — 4 — 2' }],
	),
	part(
		'cam-cover',
		text('气门室盖', 'Cam cover'),
		text(
			'盖住两根凸轮轴，中间留有四个火花塞井。',
			'The cover encloses both camshafts and leaves four wells for the spark plugs.',
		),
		text('铝合金与橡胶密封', 'Aluminum with rubber seals'),
		1,
		[centerX, C.coverValleyY + C.coverLobeHeight, 0],
		['cam-cover'],
		[cad('盖体长 × 宽', 'Length × width', '447 × 231 mm'), cad('固定螺栓', 'Bolts', '10')],
	),
	part(
		'intake-camshaft',
		text('进气凸轮轴', 'Intake camshaft'),
		text(
			'八个凸轮按升程曲线推开进气门。',
			'Eight lobes open the intake valves with the prescribed lift law.',
		),
		steel,
		1,
		[centerX, G.camY, -G.camZ],
		['intake-camshaft'],
		[
			{ label: text('最大升程', 'Maximum lift'), value: '9.5 mm' },
			{ label: text('转速 / 曲轴', 'Speed / crankshaft'), value: '1 : 2' },
		],
	),
	part(
		'exhaust-camshaft',
		text('排气凸轮轴', 'Exhaust camshaft'),
		text(
			'八个凸轮在排气冲程前后开启排气门。',
			'Eight lobes open the exhaust valves around the exhaust stroke.',
		),
		steel,
		1,
		[centerX, G.camY, G.camZ],
		['exhaust-camshaft'],
		[
			{ label: text('最大升程', 'Maximum lift'), value: '9.0 mm' },
			{ label: text('持续角', 'Duration'), value: '240°' },
		],
	),
	part(
		'valve-springs',
		text('气门弹簧', 'Valve springs'),
		text(
			'弹簧让气门持续跟随凸轮并回到阀座。',
			'The springs keep the valves following their cams and returning to their seats.',
		),
		text('弹簧钢', 'Spring steel'),
		16,
		[centerX, G.camY - E.timing.camBaseRadius, G.camZ],
		valveIds('valve-spring'),
		[
			cad('弹簧（示意）', 'Spring (illustrative)', text('6 圈 · 中径 15 mm · 线径 2 mm', '6 turns · mean Ø15 mm · 2 mm wire')),
			cad('气门关闭时高度', 'Height at zero lift', '25 mm'),
		],
	),
	part(
		'valves',
		text('进排气门', 'Intake & exhaust valves'),
		text(
			'每缸两进两排，控制气体进出。',
			'Two intake and two exhaust valves control each cylinder.',
		),
		text('耐热钢', 'Heat-resistant steel'),
		16,
		[centerX, G.valveSeatY + G.valveStemLength / 2, G.valveZOffset],
		valveIds('valve'),
		[cad('气门重叠', 'Valve overlap', '20°'), cad('气门头直径', 'Valve head diameter', '23 mm')],
	),
	part(
		'cylinder-head',
		text('缸盖', 'Cylinder head'),
		text(
			'燃烧室、进排气道和凸轮轴座铸在同一壳体里。',
			'Combustion chambers, ports and cam bearings share one casting.',
		),
		aluminum,
		1,
		[centerX, G.deckY + G.headHeight / 2, G.headWidth / 2],
		['cylinder-head'],
		[{ label: text('结构', 'Layout'), value: 'DOHC · 16V' }, cad('缸盖高', 'Head height', '96.5 mm')],
	),
	part(
		'head-gasket',
		text('气缸垫', 'Head gasket'),
		text(
			'薄金属垫隔开燃烧室、水套和润滑油道。',
			'The thin gasket seals combustion, coolant and oil passages.',
		),
		text('多层钢片', 'Multi-layer steel'),
		1,
		[centerX, G.deckY, 0],
		['head-gasket'],
		[cad('垫片厚度', 'Gasket thickness', '1.5 mm')],
	),
	part(
		'piston-assemblies',
		text('活塞连杆组', 'Piston & rod assemblies'),
		text(
			'活塞的直线运动通过连杆传给曲轴。',
			'The rods transmit each piston’s linear motion to the crankshaft.',
		),
		text('铝活塞与锻钢连杆', 'Aluminum pistons, forged steel rods'),
		E.cylinders,
		[centerX, E.crankY + E.rodLength, 0],
		[
			...numberIds('piston', 4),
			...numberIds('piston-rings', 4),
			...numberIds('piston-pin', 4),
			...numberIds('connecting-rod', 4),
		],
		[
			cad('缸径 × 行程', 'Bore × stroke', '89 × 100 mm'),
			cad('连杆中心距', 'Rod centres', '175 mm'),
			cad('活塞直径 × 高', 'Piston diameter × height', '88 × 54 mm'),
		],
	),
	part(
		'engine-block',
		text('缸体', 'Cylinder block'),
		text(
			'四个缸孔外是水套，下方裙部支撑五道主轴承。',
			'Coolant jackets surround four bores; the skirt supports five main bearings.',
		),
		aluminum,
		1,
		[centerX, G.blockBottom + E.bore / 2, G.blockWidth / 2],
		['engine-block'],
		[
			cad('排量', 'Displacement', '2,488 cc'),
			{ label: text('压缩比', 'Compression ratio'), value: text('10.5 : 1（代表值）', '10.5 : 1 (representative)') },
			cad('缸体长 × 高 × 宽', 'Block length × height × width', '456 × 385 × 244 mm'),
		],
	),
	part(
		'crankshaft',
		text('曲轴', 'Crankshaft'),
		text(
			'四个曲拐把连杆往复运动变成旋转。',
			'Four throws turn the rods’ reciprocating motion into rotation.',
		),
		text('锻造合金钢', 'Forged alloy steel'),
		1,
		[centerX, E.crankY, 0],
		['crankshaft'],
		[cad('曲柄半径', 'Crank throw', '50 mm'), cad('总长', 'Length', '588 mm')],
	),
	part(
		'main-bearing-caps',
		text('主轴承盖', 'Main bearing caps'),
		text(
			'五个轴承盖与缸体隔板一起夹住主轴颈。',
			'Five caps close the block’s bearing saddles around the main journals.',
		),
		aluminum,
		5,
		[centerX, E.crankY - G.crankMainRadius, 0],
		numberIds('main-bearing', 5),
		[cad('螺栓', 'Bolts', '2 × 5')],
	),
	part(
		'oil-pan',
		text('油底壳', 'Oil pan'),
		text('下方的深集油槽储存回流润滑油。', 'The deep sump collects returning lubricating oil.'),
		aluminum,
		1,
		[centerX + C.sumpOffsetX, C.skirtBottomY - C.sumpDepth, 0],
		['oil-pan'],
		[cad('深度 × 长度', 'Depth × length', '≈ 100 × 468 mm'), cad('法兰螺栓', 'Flange bolts', '14')],
	),
	part(
		'intake-manifold',
		text('进气歧管与节气门', 'Intake manifold & throttle'),
		text(
			'节气门后的稳压腔通过四根弯管分配空气。',
			'The plenum distributes air from the throttle through four curved runners.',
		),
		text('增强塑料与铝合金', 'Reinforced polymer and aluminum'),
		2,
		[centerX, C.intakePlenumY, C.intakePlenumZ],
		['intake-manifold', 'throttle-body'],
		[cad('稳压腔', 'Plenum', 'Ø72 × 384 mm'), cad('支管外径', 'Runner outside diameter', '40 mm')],
	),
	part(
		'exhaust-manifold',
		text('四合一排气歧管', 'Four-into-one exhaust manifold'),
		text(
			'四根独立排气管汇入同一个集气口。',
			'Four separate exhaust runners merge into one collector.',
		),
		text('耐热铸钢', 'Heat-resistant cast steel'),
		1,
		[C.exhaustCollectorX, C.exhaustCollectorY, C.exhaustCollectorZ],
		['exhaust-manifold'],
		[cad('支管外径', 'Runner outside diameter', '40 mm'), { label: text('汇集方式', 'Collector layout'), value: `${E.cylinders} → 1` }],
	),
	part(
		'timing-cover',
		text('正时罩', 'Timing cover'),
		text('贴着链轮轮廓的薄壳封住正时链。', 'The contoured front shell seals the timing chain.'),
		aluminum,
		1,
		[G.timingFrontX + C.timingCoverDepth, (G.camY + E.crankY) / 2, 0],
		['timing-cover'],
		[cad('端盖厚度', 'Cover thickness', '18 mm'), cad('螺栓', 'Bolts', '6')],
	),
	part(
		'timing-chain',
		text('正时链与链轮', 'Timing chain & sprockets'),
		text(
			'曲轴链轮带动两个半径大一倍的凸轮轴链轮。',
			'The crank sprocket drives two cam sprockets of twice its radius.',
		),
		steel,
		4,
		[G.timingFrontX, G.camY, 0],
		['timing-chain', 'crank-sprocket', 'intake-sprocket', 'exhaust-sprocket'],
		[cad('链轮半径', 'Sprocket radii', '10.5 / 21 mm'), cad('链节（示意）', 'Links (illustrative)', '260')],
	),
	part(
		'flywheel',
		text('飞轮', 'Flywheel'),
		text(
			'转动惯量平滑每次做功之间的转速起伏。',
			'Rotational inertia smooths speed changes between power strokes.',
		),
		steel,
		1,
		[centerX - G.blockLength / 2 - G.shaftEnd / 2, E.crankY, 0],
		['flywheel'],
		[cad('外径', 'Outside diameter', '246 mm'), cad('厚度', 'Thickness', '24 mm')],
	),
	part(
		'accessory-drive',
		text('附件皮带与发电机', 'Accessory belt & alternator'),
		text('曲轴前端的皮带轮用皮带带动发电机。', 'The pulley on the crank nose drives the alternator by belt.'),
		text('铝皮带轮、橡胶皮带与发电机壳', 'Aluminum pulleys, rubber belt, alternator housing'),
		3,
		[G.timingFrontX, E.crankY + 0.115, -0.17],
		['accessory-belt-drive'],
		[cad('皮带轮半径', 'Pulley radii', '78 / 38 mm'), cad('发电机转速', 'Alternator speed', '≈ 2.05 × rpm')],
	),
	part(
		'oil-filter',
		text('机油滤清器', 'Oil filter'),
		text('滤掉机油里的颗粒，再送去润滑轴承。', 'Cleans particles out of the oil before it reaches the bearings.'),
		text('钢壳与滤纸', 'Steel canister with a paper element'),
		1,
		[centerX - 0.155, E.crankY + 0.095, 0.19],
		['oil-filter'],
		[cad('安装', 'Mounting', text('斜置安装座', 'Angled boss'))],
	),
]

export function enginePartOffset(id: string, amount: number): EnginePoint {
	const offset = ENGINE_EXPLOSION[id as EnginePartId]
	const t = Math.max(0, Math.min(1, amount))
	return offset ? (offset.map((value) => value * t) as EnginePoint) : [0, 0, 0]
}

export function enginePartAnchor(id: string, amount: number): EnginePoint {
	const part = ENGINE_PARTS.find((candidate) => candidate.id === id)
	if (!part) return [centerX, E.crankY, 0]
	const offset = enginePartOffset(id, amount)
	return part.anchor.map((value, index) => value + offset[index]) as EnginePoint
}
