import {bilingual as t, type TeardownText} from './teardown-types'

/** Where a part's shape comes from. Shown on every part card next to the part's name. */
export type PartSource = 'cad' | 'concept' | 'procedural'
export type PartNote = {
	/** How the part works with its neighbours, in one sentence. */
	works: TeardownText
	/** Neighbouring part groups in the same system; the card links to them. */
	mates: string[]
	source: PartSource
	/** What is simplified or enlarged in this part's display. */
	limit?: TeardownText
}
const cad = 'cad' as const,
	concept = 'concept' as const,
	made = 'procedural' as const
const n = (source: PartSource, mates: string[], zh: string, en: string, limit?: TeardownText): PartNote => ({
	works: t(zh, en),
	mates,
	source,
	limit,
})
export const SOURCE_TEXT: Record<PartSource, TeardownText> = {
	cad: t('CAD 网格 · Innerscene（CC0）', 'CAD mesh · Innerscene (CC0)'),
	concept: t('CarConcept 网格（CC BY 4.0）', 'CarConcept mesh (CC BY 4.0)'),
	procedural: t('按参数生成的教学模型', 'Teaching model built from parameters'),
}

export const PART_NOTES: Record<string, PartNote> = {
	// Body: CarConcept meshes. The source is a concept-car shell, not body-in-white engineering data.
	'body-shell': n(concept, ['body-cabin', 'body-doors', 'body-hood', 'body-hatch'], '外板挂在座舱骨架外面，围出车的外形；车门、发动机盖和后舱盖装在它留出的开口里。', 'The outer panels wrap the cabin frame and give the car its shape; the doors, hood and rear hatch fill its openings.'),
	'body-roof': n(concept, ['body-cabin', 'body-glazing', 'body-shell'], '立柱把车顶撑在座舱骨架上，立柱之间的开口装风挡和侧窗。', 'The pillars carry the roof on the cabin frame; the openings between them hold the windshield and windows.'),
	'body-underside': n(concept, ['body-cabin', 'body-shell'], '遮挡底盘部件，减少路面飞溅。', 'Shields the underbody from road spray.'),
	'body-hood': n(concept, ['body-shell', 'body-lamps'], '盖住发动机舱；“打开机舱”视角里，它带着前灯绕前端转轴掀起。', 'Covers the engine bay; in the open-bay view it lifts about its front pivot, taking the headlamps with it.'),
	'body-hatch': n(concept, ['body-shell', 'body-cabin'], '盖住座椅后方的舱室；拆开时随车身外板一起升起。', 'Covers the compartment behind the seats; in the teardown it rises with the body panels.'),
	'body-doors': n(concept, ['body-shell', 'body-glazing', 'body-mirrors', 'body-seats'], '每扇门填满车身侧面的开口，内饰板朝向座舱，门上带着后视镜和侧窗。', 'Each door fills a side opening, with its trim facing the cabin; it carries the mirror and side window.'),
	'body-glazing': n(concept, ['body-roof', 'body-doors', 'body-wipers'], '前风挡、后窗和侧窗嵌在立柱与车门的开口里，靠密封条压紧；雨刮扫过前风挡。', 'The windshield, rear window and side windows sit in the pillar and door openings on gaskets; the wipers sweep the windshield.', t('画面中是半透明着色玻璃，不计折射。', 'Shown as tinted transparent glass, without refraction.')),
	'body-mirrors': n(concept, ['body-doors', 'body-glazing'], '装在车门前角，驾驶员隔着侧窗看镜面。', 'Mounted at the front corner of each door; the driver sees them through the side windows.'),
	'body-lamps': n(concept, ['body-hood', 'body-shell'], '前灯装在发动机盖上随它掀起，尾灯和转向灯嵌在车尾；电气系统经线束给它们供电。', 'The headlamps ride on the hood and lift with it; the tail and turn lamps sit in the tail. The electrical system feeds them through the harness.'),
	'body-wipers': n(concept, ['body-glazing', 'body-shell'], '底座装在前风挡下沿，刮臂贴着玻璃来回扫。', 'The base sits below the windshield and the arms sweep across the glass.'),
	'body-cabin': n(concept, ['body-seats', 'body-dashboard', 'body-pedals', 'body-underside', 'body-shell'], '骨架、地板和中通道连成座舱；座椅、仪表台和踏板都固定在上面，传动轴从中通道下方穿过。', 'The frame, floor and centre tunnel make up the cabin; seats, dashboard and pedals mount to it, and the propeller shaft runs under the tunnel.', t('原模型是概念车外壳，不是白车身结构，不代表实测材料与强度。', 'The source model is a concept-car shell, not a body-in-white structure; no measured material or strength is implied.')),
	'body-dashboard': n(concept, ['body-steering-wheel', 'body-cabin'], '仪表上的 0 km/h 是原车模型的固定贴图。回放车速显示在画面旁。', 'The 0 km/h on this dial is part of the original texture. The replay shows speed beside the model.', t('为让出纵置发动机，中央下仪表台、转向和踏板整体后移 0.48 m。', 'The central lower dashboard, steering and pedals were moved 0.48 m rearward as rigid parts to clear the longitudinal engine.')),
	'body-seats': n(concept, ['body-cabin', 'body-pedals', 'body-steering-wheel'], '座椅骨架固定在地板上。从驾驶席往下看，宽踏板管制动，窄踏板管油门。', 'Frames secure the seats to the floor. Look down from the driver’s seat to find the wide brake pedal and the narrow accelerator.'),
	'body-steering-wheel': n(concept, ['body-dashboard', 'body-seats'], '方向盘的转角经转向柱传到转向机，见“转向”系统。', 'Turning the wheel sends its angle down the column to the steering rack; see the Steering system.'),
	'body-pedals': n(concept, ['body-cabin', 'body-seats'], '制动踏板推动助力器和总泵（见“刹车”），油门踏板控制进气量。', 'The brake pedal drives the booster and master cylinder (see Brakes); the accelerator controls how much air the engine takes in.', t('原座舱只保留油门与制动踏板，演示程序控制离合器。','This cockpit shows two pedals. The demonstration operates the clutch.')),

	// Engine: Innerscene CAD parts unless noted; calculated motion.
	'ignition-coils': n(made, ['cam-cover', 'cylinder-head'], '线圈插在气门室盖的火花塞井里，下面的火花塞拧进缸盖，在压缩上止点前按 1-3-4-2 跳火。', 'The coils sit in the cam cover’s plug wells; the plugs below screw into the head and fire just before compression TDC, in the order 1-3-4-2.', t('线圈和火花塞是示意形状。', 'The coil and plug shapes are illustrative.')),
	'cam-cover': n(cad, ['cylinder-head', 'intake-camshaft', 'exhaust-camshaft', 'ignition-coils'], '一圈螺栓把它压在缸盖上，罩住两根凸轮轴；中间的井让线圈够到火花塞。', 'A ring of bolts holds it on the head over both camshafts; its wells let the coils reach the plugs.'),
	'intake-camshaft': n(made, ['timing-chain', 'valves', 'valve-springs', 'cylinder-head'], '正时链以曲轴一半的转速带动它；凸轮转到时压开进气门，弹簧再把气门推回。', 'The timing chain drives it at half crank speed; each lobe pushes an intake valve open against its spring.', t('凸轮轮廓由气门升程公式反算，不是 CAD 原件。', 'Lobe profiles are computed from the valve-lift law, not taken from the CAD.')),
	'exhaust-camshaft': n(made, ['timing-chain', 'valves', 'valve-springs', 'cylinder-head'], '和进气凸轮轴挂在同一根正时链上，在排气冲程前后打开排气门。', 'It hangs on the same timing chain and opens the exhaust valves around the exhaust stroke.', t('凸轮轮廓由气门升程公式反算，不是 CAD 原件。', 'Lobe profiles are computed from the valve-lift law, not taken from the CAD.')),
	'valve-springs': n(made, ['valves', 'intake-camshaft', 'exhaust-camshaft', 'cylinder-head'], '下座贴在缸盖上，上座卡住气门杆；凸轮转过后，弹簧把气门压回阀座。', 'The lower seat rests on the head and the retainer grips the valve stem; once the lobe passes, the spring closes the valve.', t('弹簧圈按升程实时伸缩；弹簧座和上座来自 CAD。', 'The springs compress as the valves open. The seats and retainers are CAD parts.')),
	valves: n(cad, ['cylinder-head', 'valve-springs', 'intake-camshaft', 'exhaust-camshaft'], '气门杆在缸盖导管里滑动，气门头压在燃烧室阀座上：凸轮把它推开，弹簧把它关上。', 'The stems slide in guides in the head and the heads seal on seats in the combustion chamber: the cam opens a valve, its spring closes it.'),
	'cylinder-head': n(cad, ['head-gasket', 'engine-block', 'valves', 'intake-manifold', 'exhaust-manifold', 'cam-cover'], '压在气缸垫和缸体上，构成燃烧室顶部；上面架着凸轮轴，两侧接进、排气歧管。', 'Clamped over the gasket and block, it roofs the combustion chambers; it carries the camshafts and takes both manifolds.'),
	'head-gasket': n(cad, ['engine-block', 'cylinder-head'], '夹在缸体和缸盖之间，密封每个缸的燃烧室和周围的通道。', 'Sandwiched between block and head, it seals each combustion chamber and the passages around it.'),
	'piston-assemblies': n(cad, ['engine-block', 'crankshaft', 'cylinder-head'], '活塞在缸套里上下运动，活塞销把它连到连杆小头，连杆大头套在曲轴的曲柄销上。', 'Each piston slides in a liner; the wrist pin joins it to the rod’s small end, and the big end rides on a crank pin.'),
	'engine-block': n(cad, ['piston-assemblies', 'crankshaft', 'main-bearing-caps', 'head-gasket', 'oil-pan'], '四个缸套嵌在缸体里，下方的主轴承座托住曲轴；缸盖从上面、油底壳从下面装上来。', 'It holds the four liners and its main-bearing saddles carry the crankshaft; the head bolts on from above and the sump from below.'),
	crankshaft: n(cad, ['piston-assemblies', 'main-bearing-caps', 'timing-chain', 'flywheel', 'accessory-drive'], '主轴颈在主轴承里转，四个曲柄销接连杆；前端带正时链轮和皮带轮，后端接飞轮。', 'The main journals turn in the main bearings and four crank pins take the rods; the nose drives the timing chain and pulley, the tail the flywheel.'),
	'main-bearing-caps': n(cad, ['engine-block', 'crankshaft'], '轴承盖用螺栓固定在缸体上，两者合成轴承座，主轴颈在轴瓦间转动。', 'Each cap bolts to the block to form a bearing housing. The journal turns inside the bearing shells.'),
	'oil-pan': n(cad, ['engine-block', 'oil-filter'], '用一圈螺栓封在缸体下面，收集流回的机油；最低处是放油螺塞。', 'Bolted under the block, it collects the returning oil; the drain plug sits at its lowest point.'),
	'intake-manifold': n(cad, ['cylinder-head', 'valves'], '节气门控制进气量，稳压腔把空气分给四根支管，支管的法兰接在缸盖的进气道上。', 'The throttle meters the air, the plenum shares it among four runners, and their flanges bolt to the head’s intake ports.'),
	'exhaust-manifold': n(cad, ['cylinder-head', 'valves'], '四根支管的法兰接在缸盖的排气道上，在集气管里汇成一路。', 'Four runners bolt to the head’s exhaust ports and merge in the collector.'),
	'timing-cover': n(cad, ['timing-chain', 'engine-block', 'crankshaft'], '螺栓固定在发动机前端，罩住正时链；曲轴前端从盖上穿出。', 'Bolted to the front of the engine over the timing chain; the crank nose passes through it.'),
	'timing-chain': n(made, ['crankshaft', 'intake-camshaft', 'exhaust-camshaft', 'timing-cover'], '曲轴链轮带动两个凸轮轴链轮，半径比 1 : 2，所以曲轴转两圈、凸轮轴转一圈。', 'The crank sprocket drives both cam sprockets at a 1 : 2 radius ratio: two crank turns for each cam turn.', t('链节是示意，随曲轴角同步移动。', 'The links are illustrative and move in step with the crank angle.')),
	flywheel: n(cad, ['crankshaft'], '用螺栓固定在曲轴后端；外圈齿圈供起动机啮合，离合器压在它的后端面上。', 'Bolted to the crankshaft’s rear flange; its ring gear meets the starter, and the clutch clamps against its face.'),
	'accessory-drive': n(cad, ['crankshaft', 'timing-cover'], '曲轴皮带轮用皮带带动发电机，皮带轮直径比 78 : 38，发电机约转曲轴的 2.05 倍。', 'The crank pulley drives the alternator by belt; the 78 : 38 pulley ratio turns it at about 2.05 times crank speed.', t('皮带是按两个皮带轮生成的示意带。', 'The belt is generated around the two pulleys for illustration.')),
	'oil-filter': n(cad, ['engine-block', 'oil-pan'], '拧在缸体侧面的安装座上；机油流过滤芯后再去润滑轴承。', 'It screws onto a boss on the block; oil passes through it on the way to the bearings.'),

	// Drivetrain: procedural gearbox and axle built from the stated tooth counts.
	'drive-flywheel': n(made, ['drive-disc', 'drive-pressure'], '随曲轴转动；压盘把摩擦片压在它的端面上。', 'It turns with the crankshaft; the pressure plate clamps the friction disc against its face.'),
	'drive-disc': n(made, ['drive-flywheel', 'drive-pressure', 'drive-input'], '花键套在输入轴上；被夹紧时，把发动机转矩传给输入轴。', 'Splined to the input shaft; when clamped it passes engine torque to the shaft.'),
	'drive-pressure': n(made, ['drive-disc', 'drive-release'], '膜片弹簧把压盘压向飞轮；分离轴承一推，夹紧力就松开。', 'Its diaphragm spring presses toward the flywheel; when the release bearing pushes, the clamp lets go.'),
	'drive-case-front': n(made, ['drive-case-rear', 'drive-bearings', 'drive-input'], '钟形罩接在发动机后端、罩住离合器；壳体支承输入轴和中间轴的前轴承。', 'The bell housing bolts to the back of the engine around the clutch; the case carries the front bearings.'),
	'drive-case-rear': n(made, ['drive-case-front', 'drive-output', 'drive-bearings'], '与前壳对合，支承后轴承，输出轴从它的后端伸出接传动轴。', 'It mates with the front case, carries the rear bearings, and lets the output shaft out to the propeller shaft.'),
	'drive-input': n(made, ['drive-layshaft', 'drive-sleeves', 'drive-disc'], '22 齿主动轮和中间轴的 32 齿齿轮常啮合；四挡时结合套把它直接锁到输出轴上。', 'Its 22-tooth gear is always in mesh with the layshaft’s 32-tooth gear; in fourth a sleeve locks it straight to the output shaft.'),
	'drive-layshaft': n(made, ['drive-input', 'drive-output', 'drive-idler'], '各对齿轮的齿数比不同。前进挡齿轮常啮合，四挡直连，倒挡多一道惰轮。', 'The meshing pairs have different tooth ratios. Fourth is direct. Reverse adds an idler.'),
	'drive-output': n(made, ['drive-layshaft', 'drive-sleeves', 'drive-prop'], '中间轴带着各空套齿轮转动。结合套也能直接接上输入轴，这就是四挡。', 'The layshaft turns the free gears. In fourth, the sleeve connects the two shafts directly.'),
	'drive-idler': n(made, ['drive-layshaft', 'drive-output'], '插在中间轴和输出轴的倒挡齿轮之间，多一次啮合让输出反转。', 'It sits between the layshaft and output reverse gears; the extra mesh reverses the output.'),
	'drive-sleeves': n(made, ['drive-forks', 'drive-output'], '花键套在输出轴的毂上；被拨叉推向一侧时，咬住旁边空套齿轮的齿圈。', 'Splined to hubs on the output shaft; pushed by a fork, it engages the dog teeth of the free gear beside it.', t('同步和犬齿对位按设定相位演示，特写中拨叉动作放慢四倍。', 'Synchronization and dog indexing are prescribed. The close-up slows the fork movement by a factor of four.')),
	'drive-forks': n(made, ['drive-sleeves'], '换挡时导轨移动，卡在结合套槽里的拨叉推着它走。', 'Shifting moves a rail; the fork riding in the sleeve’s groove pushes the sleeve.'),
	'drive-bearings': n(made, ['drive-case-front', 'drive-case-rear', 'drive-input', 'drive-output', 'drive-layshaft'], '内圈装在轴上，外圈装在壳体座孔里，让三根轴低摩擦转动。', 'Inner races sit on the shafts and outer races in the case, so the three shafts turn with little friction.'),
	'drive-prop': n(made, ['drive-joints', 'drive-output', 'drive-pinion'], '前端接变速箱输出轴，后端接主减速器小齿轮，两端的万向节吸收夹角。', 'It runs from the gearbox output to the final-drive pinion; universal joints at both ends take up the angles.'),
	'drive-joints': n(made, ['drive-prop'], '十字轴连接两个叉，让传动轴在弯折时照样传递转矩。', 'A cross joins two yokes so torque still passes when the shaft is angled.'),
	'drive-axle': n(made, ['drive-pinion', 'drive-ring', 'drive-differential', 'drive-halfshafts'], '两半对合，包住主减速器和差速器，并支承两根半轴。', 'The two halves enclose the final drive and differential and support both half shafts.'),
	'drive-differential': n(made, ['drive-ring', 'drive-cross', 'drive-planets', 'drive-side-gears'], '齿圈固定在壳上；壳里的十字轴带着行星齿轮一起公转。', 'The ring gear is fixed to the carrier; the cross pin inside carries the spider gears around with it.'),
	'drive-halfshafts': n(made, ['drive-side-gears', 'drive-axle'], '内端花键插在半轴齿轮里，外端带动后轮。', 'Splined into the side gears at the inner end, they drive the rear wheels.'),
	'drive-release': n(made, ['drive-pressure', 'drive-input'], '套在输入轴外的导管上；分离离合器时，推向膜片弹簧中心。', 'It slides on a sleeve around the input shaft and presses the centre of the diaphragm spring to release the clutch.'),
	'drive-pinion': n(made, ['drive-ring', 'drive-prop'], '11 齿小齿轮和 41 齿齿圈呈直角啮合，减速 3.73 倍。', 'Its 11 teeth mesh at right angles with the 41-tooth ring gear: a 3.73 : 1 reduction.'),
	'drive-ring': n(made, ['drive-pinion', 'drive-differential'], '被小齿轮带动，固定在差速器壳上一起转。', 'Driven by the pinion and fixed to the differential carrier.'),
	'drive-side-gears': n(made, ['drive-planets', 'drive-halfshafts'], '两个 16 齿半轴齿轮和行星齿轮啮合，分别带动左右半轴。', 'The two 16-tooth gears mesh with the spider gears and drive the left and right half shafts.'),
	'drive-planets': n(made, ['drive-cross', 'drive-side-gears'], '装在十字轴上：两边轮速相同时不自转，转弯时自转，让外侧轮转得更快。', 'Mounted on the cross pin: they do not spin when both wheels match, and spin in a turn so the outer wheel runs faster.'),
	'drive-cross': n(made, ['drive-differential', 'drive-planets'], '两端固定在差速器壳上，穿过两个行星齿轮。', 'Fixed in the carrier at both ends, it passes through both spider gears.'),

	// Chassis and suspension: procedural linkages; wheels and tyres are CarConcept meshes.
	'susp-subframes': n(made, ['susp-arms', 'susp-links', 'susp-stabilizers'], '摆臂和后连杆的内端都装在副车架上，副车架再经衬套接到车身。', 'The inner ends of the arms and links mount to it, and it mounts to the body through bushings.'),
	'susp-arms': n(made, ['susp-subframes', 'susp-knuckles', 'susp-ball'], '内端绕副车架衬套摆动，外端经下球头连到转向节。', 'It pivots on subframe bushings at the inner end and joins the knuckle through the lower ball joint.'),
	'susp-links': n(made, ['susp-subframes', 'susp-knuckles'], '五根连杆从副车架伸到后轮轮端，一起定住它的位置和角度。', 'Five links run from the subframe to the rear wheel carrier and together fix its position and angles.'),
	'susp-stabilizers': n(made, ['susp-drop-link', 'susp-subframes'], '中段装在副车架上，两端经连杆接左右悬架；一侧压缩时它被扭转。', 'Its middle mounts to the subframe and drop links join each end to one side; it twists when one side compresses.'),
	'susp-springs': n(made, ['susp-dampers', 'susp-top'], '弹簧承受车身重量。前悬弹簧套在支柱上，后悬弹簧与减振器分开安装。', 'It supports the body. The front spring surrounds the strut. At the rear the damper sits separately.'),
	'susp-dampers': n(made, ['susp-springs', 'susp-top', 'susp-knuckles'], '下端接转向节，上端经顶座接车身；车轮上下时活塞在油里移动，产生阻尼。', 'The lower end is on the knuckle and the upper end on the top mount; wheel travel drives the piston through oil.'),
	'susp-knuckles': n(made, ['susp-arms', 'susp-dampers', 'susp-hubs', 'susp-ball'], '摆臂、连杆、减振器和轮毂轴承都接在转向节上。', 'The arms, links, damper and hub bearing all attach to it.'),
	'susp-hubs': n(made, ['susp-knuckles', 'susp-rims'], '外圈固定在转向节里，轮辋用螺栓装在轮毂法兰上。', 'Its outer race sits in the knuckle and the rim bolts to its flange.'),
	'susp-rims': n(concept, ['susp-hubs', 'susp-tyres'], '用螺栓装在轮毂上，轮胎的胎圈卡在轮辋边缘。', 'Bolted to the hub; the tyre beads seat on its flanges.'),
	'susp-tyres': n(concept, ['susp-rims'], '胎圈装在轮辋上；路面的力经胎面和胎壁传给轮辋。', 'The beads seat on the rim; road forces pass through the tread and sidewall to the rim.'),
	'susp-top': n(made, ['susp-springs', 'susp-dampers'], '把弹簧和减振器的上端接到车身，橡胶隔开振动。', 'It joins the spring and damper tops to the body, with rubber to isolate vibration.'),
	'susp-ball': n(made, ['susp-arms', 'susp-knuckles'], '球销连接摆臂和转向节，允许转向和上下摆动。', 'Its ball stud joins the arm and knuckle and allows both steering and vertical travel.'),
	'susp-drop-link': n(made, ['susp-stabilizers', 'susp-arms'], '一端接稳定杆，另一端接悬架。', 'It joins the end of the anti-roll bar to the suspension.'),

	// Steering: procedural ideal-Ackermann linkage.
	'steer-wheel': n(made, ['steer-column'], '花键装在转向柱上端；方向盘转 15°，内侧前轮转 1°。', 'Splined to the top of the column; 15° at the wheel turns the inner front wheel by 1°.'),
	'steer-column': n(made, ['steer-wheel', 'steer-universals', 'steer-intermediate'], '上段接方向盘，下段经万向节接中间轴。', 'The upper part takes the wheel; the lower end joins the intermediate shaft through a universal joint.'),
	'steer-intermediate': n(made, ['steer-universals', 'steer-pinion', 'steer-column'], '两端各一个万向节，把转向柱接到转向小齿轮。', 'A universal joint at each end links the column to the steering pinion.'),
	'steer-universals': n(made, ['steer-column', 'steer-intermediate'], '两个节按相同夹角、正确相位安装，输出转速才均匀。', 'Two joints at equal angles and in the right phase keep the output speed even.'),
	'steer-housing': n(made, ['steer-pinion', 'steer-rackbar', 'steer-gaiters'], '横装在前副车架上，里面支承小齿轮和齿条。', 'Mounted across the front subframe, it holds the pinion and the rack.'),
	'steer-pinion': n(made, ['steer-rackbar', 'steer-intermediate', 'steer-housing'], '和齿条啮合；转一圈，齿条移动一个节圆周长。', 'It meshes with the rack; one turn moves the rack by one pitch circumference.'),
	'steer-rackbar': n(made, ['steer-pinion', 'steer-ties', 'steer-gaiters'], '两端经球铰接横拉杆；横向平移时，推一边的转向节、拉另一边。', 'Ball joints at each end take the tie rods; sliding sideways, it pushes one knuckle and pulls the other.'),
	'steer-gaiters': n(made, ['steer-housing', 'steer-ties'], '一端箍在壳体上，一端箍在横拉杆上，随齿条伸缩。', 'Clamped to the housing and the tie rod, they fold as the rack moves.'),
	'steer-ties': n(made, ['steer-rackbar', 'steer-knuckles'], '内端接齿条，外端接转向节的转向臂。', 'The inner end is on the rack and the outer end on the knuckle’s steering arm.', t('拉杆位置按理想阿克曼示意，不是完整约束的量产连杆。', 'Their poses follow ideal Ackermann for illustration, not a fully constrained production linkage.')),
	'steer-knuckles': n(made, ['steer-ties'], '绕主销方向转动，带着轮毂、制动盘和车轮一起转向。', 'It pivots about the kingpin axis and carries the hub, disc and wheel as they steer.'),
	'steer-assist': n(made, ['steer-column'], '电机经减速机构把力矩加到转向机构上，减轻手上的力。', 'A motor adds torque to the steering through a reduction gear, easing the effort at the wheel.', t('助力大小不参与本模型的计算。', 'Assist torque is not part of this model’s calculation.')),

	// Brakes: procedural floating calipers; gaps are enlarged.
	'brake-discs': n(made, ['brake-pads', 'brake-hub'], '夹在轮毂和车轮之间随车轮转动，两面被制动片夹住。', 'Clamped between hub and wheel, it turns with the wheel while the pads squeeze both faces.'),
	'brake-castings': n(made, ['brake-pistons', 'brake-guide-pins', 'brake-pads', 'brake-carriers'], '挂在两根导向销上跨过制动盘；活塞推出内片时，反力让钳体滑动、拉住外片。', 'It hangs on two guide pins across the disc; as the piston pushes the inner pad out, the reaction slides the body to pull the outer pad in.'),
	'brake-pistons': n(made, ['brake-seals', 'brake-pads', 'brake-castings', 'brake-master'], '管路液压从后面推它，前端顶住内侧制动片。', 'Line pressure pushes it from behind and its face bears on the inner pad.'),
	'brake-seals': n(made, ['brake-pistons'], '套在活塞外封住液压腔；卸压后的弹性回缩把活塞拉回一点。', 'It seals the bore around the piston; its elastic rollback retracts the piston slightly when pressure drops.'),
	'brake-pads': n(made, ['brake-discs', 'brake-pistons', 'brake-castings', 'brake-carriers'], '内片被活塞推、外片被钳体拉，两片挂在支架上，从两面夹紧制动盘。', 'The piston pushes the inner pad and the body pulls the outer one; both hang in the carrier and squeeze the disc from both sides.', t('片与盘的间隙放大 20 倍显示。', 'Pad gaps are shown 20 times larger.')),
	'brake-guide-pins': n(made, ['brake-carriers', 'brake-castings', 'brake-boots'], '拧在支架上，钳体沿它们滑动。', 'Screwed into the carrier; the caliper body slides along them.'),
	'brake-carriers': n(made, ['brake-knuckle', 'brake-pads', 'brake-guide-pins'], '螺栓固定在转向节上；制动片挂在上面，制动时的切向力由它承受。', 'Bolted to the knuckle; the pads hang in it and it takes their braking drag.'),
	'brake-pedal-group': n(made, ['brake-booster'], '杠杆比 3.5 : 1，推杆推动助力器。', 'A 3.5 : 1 lever whose pushrod drives the booster.'),
	'brake-booster': n(made, ['brake-pedal-group', 'brake-master'], '把推杆的力放大 4 倍，再推总泵活塞。', 'It multiplies the pushrod force four times onto the master-cylinder piston.'),
	'brake-master': n(made, ['brake-booster', 'brake-fluid', 'brake-abs', 'brake-pistons'], '活塞把推力变成液压，经四条管路送到四个卡钳。', 'Its piston turns the push into pressure, sent through four lines to the four calipers.'),
	'brake-fluid': n(made, ['brake-master'], '装在总泵上方，给总泵补充制动液。', 'It sits on top of the master cylinder and keeps it filled.'),
	'brake-abs': n(made, ['brake-master'], '串在总泵和卡钳之间的管路上，可以单独调节每个车轮的压力。', 'It sits in the lines between master cylinder and calipers and can adjust each wheel’s pressure.', t('不模拟 ABS 控制器，只用 1 g 附着上限表示介入。', 'No ABS controller is simulated; a 1 g grip cap marks where it would act.')),
	'brake-knuckle': n(made, ['brake-carriers', 'brake-hub'], '卡钳支架和轮毂轴承都装在它上面。', 'The caliper carrier and hub bearing both mount on it.'),
	'brake-hub': n(made, ['brake-knuckle', 'brake-discs'], '固定在转向节里，制动盘和车轮装在它的法兰上一起转。', 'Fixed in the knuckle; the disc and wheel mount on its flange and turn together.'),
	'brake-boots': n(made, ['brake-guide-pins'], '套住导向销，挡住灰尘和水，让钳体一直滑得动。', 'They cover the guide pins against dirt and water so the caliper keeps sliding freely.'),

	// Electrical: procedural placement; no current is calculated.
	'electrical-battery': n(made, ['electrical-starter', 'electrical-alternator', 'electrical-fuse'], '起动时给起动机供大电流；发动机转起来后，由发电机给它充电。', 'It feeds the starter’s heavy current; once the engine runs, the alternator recharges it.'),
	'electrical-alternator': n(made, ['electrical-battery', 'electrical-fuse'], '由曲轴皮带轮带动，输出的电经保险丝盒分给各个用电器。', 'Driven by the crank pulley, its output reaches every load through the fuse box.'),
	'electrical-starter': n(made, ['electrical-battery'], '小齿轮啮入飞轮齿圈，用电池的电带动发动机转起来。', 'Its pinion meshes with the flywheel ring gear and cranks the engine on battery power.'),
	'electrical-ecu': n(made, ['electrical-coils', 'electrical-harness'], '读取曲轴位置等传感器，按点火顺序触发点火线圈。', 'It reads sensors such as crank position and triggers the coils in firing order.', t('本模型不计算电流和控制逻辑。', 'No current or control logic is calculated in this model.')),
	'electrical-fuse': n(made, ['electrical-harness', 'electrical-battery'], '保险丝在电流过大时熔断，切断对应支路，保护线束。', 'A fuse opens an overloaded branch to protect the harness.'),
	'electrical-coils': n(made, ['electrical-ecu'], 'ECU 切断初级电流的一瞬间，次级线圈感应出高压送到火花塞。', 'When the ECU breaks the primary current, the secondary winding induces the high voltage for the plug.'),
	'electrical-headlights': n(made, ['electrical-harness', 'electrical-fuse'], '经线束和保险丝盒取电。', 'Powered through the harness and the fuse box.'),
	'electrical-taillights': n(made, ['electrical-harness'], '制动灯由刹车踏板上的开关点亮。', 'The brake lamps are switched by the brake pedal.'),
	'electrical-harness': n(made, ['electrical-battery', 'electrical-fuse', 'electrical-ecu'], '把蓄电池、保险丝盒、发动机电脑和各个用电器连起来。', 'It connects the battery, fuse box, engine ECU and every load.', t('线束走向是示意。', 'The harness routing is illustrative.')),
}
export const partNote = (id: string): PartNote | undefined => PART_NOTES[id]
