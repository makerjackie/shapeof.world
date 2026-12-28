import {bilingual as t, type TeardownDefinition, type TeardownText} from './teardown-types'

/** Body inspection groups for the CarConcept coupe, matched to the asset's own node names.
 * The source states no materials, so cards describe finishes rather than metallurgy. */
export type ConceptBodyGroup = TeardownDefinition & {nodes: RegExp}
const painted = t('涂装面板（原模型未注明材质）', 'Painted panel (the model states no material)')
const g = (
	id: string,
	name: TeardownText,
	description: TeardownText,
	material: TeardownText,
	count: number,
	anchor: [number, number, number],
	partIds: string[],
	nodes: RegExp,
	data: TeardownDefinition['data'],
): ConceptBodyGroup => ({id, name, description, material, count, offset: [0, 0, 0], anchor, partIds, nodes, data})
const d = (zh: string, en: string, value: string | TeardownText) => ({label: t(zh, en), value})

export const CONCEPT_BODY_GROUPS: readonly ConceptBodyGroup[] = [
	g('body-shell', t('车身外板', 'Body panels'), t('包住座舱和机构，决定车的外形和气流。', 'Wraps the cabin and mechanisms and gives the car its shape.'), painted, 1, [-0.9, 0.85, 0.95], ['body-shell'], /^Body(RearPanelsColor1|PanelsColor2)$/, [d('外形尺寸', 'Envelope', t('4.36 × 2.54 × 1.15 m（宽度含后视镜）', '4.36 × 2.54 × 1.15 m (width includes mirrors)'))]),
	g('body-roof', t('车顶与立柱', 'Roof and pillars'), t('立柱撑起车顶，围出风挡和侧窗的开口。', 'The pillars hold up the roof and frame the window openings.'), painted, 1, [-0.3, 1.1, 0], ['roof'], /^Body(RoofPanel|Pillars)$/, [d('网格', 'Meshes', '2')]),
	g('body-underside', t('底板', 'Underside'), t('封住车底，减少气流和泥水进入。', 'Closes the underside against airflow and road spray.'), t('底板面板（原模型未注明材质）', 'Underbody panel (the model states no material)'), 1, [0, 0.2, 0], ['body-underside'], /^BodyUnderside$/, [d('网格', 'Meshes', '1')]),
	g('body-hood', t('发动机盖', 'Hood'), t('盖住发动机舱；内板加强外板。', 'Covers the engine bay; an inner panel stiffens the skin.'), painted, 1, [1.65, 0.95, 0], ['body-hood'], /^BodyHood/, [d('开启方式', 'Opening', t('绕前端转轴掀起（本模型）', 'Lifts about a front pivot (this model)'))]),
	g('body-hatch', t('后舱盖', 'Rear hatch'), t('盖住座椅后方的舱室。', 'Covers the compartment behind the seats.'), painted, 1, [-1.2, 1.0, 0], ['rear-hatch'], /^InteriorRearHatch$/, [d('网格', 'Meshes', '1')]),
	g('body-doors', t('车门', 'Doors'), t('双门车身，每侧一扇；门里有内饰板、门把手和车窗。', 'Two doors, one per side, each with trim, handles and a window.'), painted, 2, [0.15, 0.75, 1.0], ['door-left', 'door-right'], /^(BodyDoor[LR](Color[12]|Handle0[12])|InteriorDoor[LR]0\d)$/, [d('拆解方式', 'Teardown move', t('向两侧平移 0.55 m（展示排布）', 'Slides 0.55 m sideways (display layout)'))]),
	g('body-glazing', t('车窗玻璃', 'Glazing'), t('前风挡、后窗和侧窗保留视野、挡住气流。', 'The windshield, rear and side windows keep the view and block the airflow.'), t('玻璃（着色示意）', 'Glass (tinted for display)'), 5, [0.55, 1.05, 0], ['cabin-glazing'], /^(BodyWindshield|BodyWindshieldGasket|BodyWindowsRearSides|BodyRearwindow|BodyDoor[LR]Window|BodyDoor[LR]WindowGasket)$/, [d('玻璃块数', 'Panes', '5')]),
	g('body-mirrors', t('后视镜', 'Mirrors'), t('扩大驾驶员向后的视野。', 'Extend the driver’s view to the rear.'), t('镜面与涂装外壳', 'Mirror glass in a painted housing'), 2, [0.75, 0.95, 1.15], ['mirror-left', 'mirror-right'], /^BodyDoor[LR]Mirror/, [d('计入宽度', 'In the width', t('是：2.54 m 含后视镜', 'Yes: 2.54 m includes them'))]),
	g('body-lamps', t('前灯与尾灯', 'Lamps'), t('前灯照亮道路，尾灯和转向灯向后方示意。', 'Headlamps light the road; tail and turn lamps signal to traffic behind.'), t('灯罩与发光件（外观）', 'Lenses and emitters (appearance)'), 4, [2.0, 0.75, 0.7], ['headlight-left', 'headlight-right', 'taillight-left', 'taillight-right'], /^(BodyHeadlights|BodyTaillights|BodyTaillightsPanels|BodyTurnsignalsRear)$/, [d('网格', 'Meshes', '4')]),
	g('body-wipers', t('雨刮', 'Wipers'), t('刮臂扫开前风挡上的雨水。', 'The arms sweep rain off the windshield.'), t('金属刮臂与底座（外观）', 'Metal arms and base (appearance)'), 2, [1.0, 0.9, 0.3], ['wipers'], /^BodyWindshieldWipers(Base)?$/, [d('网格', 'Meshes', '2')]),
	g('body-cabin', t('座舱骨架与地板', 'Cabin frame and floor'), t('围出乘员空间，承托座椅、仪表台和踏板。', 'Encloses the occupants and carries the seats, dashboard and pedals.'), t('内饰面板（原模型未注明材质）', 'Interior panels (the model states no material)'), 1, [-0.4, 0.45, 0.5], ['body-floor', 'cabin-cage'], /^Interior(Cage|Floor|Floormats|Pillar|Mid|RearPanels)$/, [d('网格', 'Meshes', '6')]),
	g('body-dashboard', t('仪表台', 'Dashboard'), t('容纳仪表，转向柱从中间穿出。', 'Holds the instruments; the steering column passes through it.'), t('内饰件（外观）', 'Interior trim (appearance)'), 1, [0.35, 0.75, 0], ['dashboard'], /^Interior(DashMid|DashSides|SteeringDash)$/, [d('后移', 'Moved back', '0.48 m')]),
	g('body-seats', t('座椅', 'Seats'), t('四张座椅前后错开，驾驶席正对中置方向盘。', 'Four staggered seats surround the centre line. The driver sits directly behind the wheel.'), t('织物与骨架（外观）', 'Fabric over a frame (appearance)'), 4, [-.22, .59, 0], ['seat-driver', 'seat-front-left', 'seat-front-right', 'seat-rear'], /^InteriorSeats/, [d('驾驶席', 'Driver', t('前排中央', 'Front centre'))]),
	g('body-steering-wheel', t('方向盘与柱罩', 'Steering wheel and column trim'), t('这辆概念车的方向盘位于座舱中央，正对仪表。', 'The wheel sits in the centre of this concept car, in front of the instruments.'), t('内饰件（外观）', 'Interior trim (appearance)'), 1, [.365, .65, 0], ['cabin-steering-wheel'], /^InteriorSteering(Base|Cylinder|Wheel0\d|DashColumn|Handle[LR])$/, [d('模型宽度', 'Model width', '≈ 340 mm'), d('转向实验范围', 'Steering rig', '±540°')]),
	g('body-pedals', t('踏板', 'Pedals'), t('宽的是制动踏板，窄而长的是油门踏板。', 'The wider pad operates the brakes. The narrow, taller pad is the accelerator.'), t('金属臂与橡胶面（外观）', 'Metal arms with rubber pads (appearance)'), 2, [.95, .235, -.08], ['pedals'], /^InteriorPedal/, [d('制动踏板宽度', 'Brake pedal width', '≈ 160 mm')]),
]
export const CONCEPT_BODY_TEARDOWN: readonly TeardownDefinition[] = CONCEPT_BODY_GROUPS
export function conceptBodyGroupOf(nodeName: string) {
	return CONCEPT_BODY_GROUPS.find((group) => group.nodes.test(nodeName))?.id ?? null
}
