import type {WorldExperience} from '../../types'

export default {
	id: 'rocket-landing',
	publication: 'making',
	title: '火箭回收',
	poster: '/assets/posters/rocket-landing.webp',
	posterMobile: '/assets/posters/mobile/rocket-landing.webp',
	posterDesktop: '/assets/posters/desktop/rocket-landing.webp',
	posterTitle: '一枚火箭，自己飞回来站住',
	posterHook: '在 60 千米高处掉头，落向海上平台，最后三十秒只点一次火，让速度和高度一起到零。',
	posterSource: '按公开尺寸的教学模型 · 自写飞行模拟 · 1976 年美国标准大气',
	posterPosition: '50% 50%',
	question: '一枚四十多米高的火箭，怎么自己飞回来站住？',
	hook: '从海上平台的最后二十秒看起：一台发动机托着快空的箭体落下，腿张开，火焰铺满甲板。时间轴还能拖回去，看整个飞行：起飞、分离、翻转、返航点火、再入点火、栅格舵、着陆点火、落腿。',
	payoff: '发动机开到最小，推力也大于快空的箭体受到的重力，所以它悬停不了，只能一次烧到底，让速度和高度同时到零。油门能调，所以点火有一个窗口，早几秒晚几秒都行，但每个时刻要的油门不一样，制导要边烧边算。在“你来点火”里可以自己试。',
	topicLabel: '火箭回收',
	translations: {
		en: {
			title: 'Rocket landing',
			posterTitle: 'A rocket that flies itself home and stands up',
			posterHook: 'It turns around 60 km up, falls toward a platform at sea and lands on one burn that brings speed and height to zero together.',
			posterSource: 'Teaching model from public dimensions · Own flight simulation · U.S. Standard Atmosphere 1976',
			question: 'How does a rocket more than 40 metres tall fly itself back and stand up?',
			hook: 'Start with the last twenty seconds over the droneship: one engine holds up a nearly empty stage, the legs swing out and the flame spreads across the deck. Drag the timeline back to see the whole flight: liftoff, separation, the flip, boostback, entry burn, grid fins, landing burn and legs.',
			payoff:
				'Even at its lowest setting the engine pushes harder than the nearly empty stage weighs, so it cannot hover: one burn has to bring speed and height to zero together. The throttle moves, so there is a window of several seconds either way to light it, but each moment needs its own throttle, and the guidance keeps working it out as it burns. Try it yourself in “You light it”.',
			topicLabel: 'Rocket recovery',
		},
	},
	primaryCategoryId: 'machines-mechanisms',
	runtime: 'scene-3d',
	difficulty: 'standard',
	lane: 'time',
	renderer: 'rocket-landing',
	experiencePolicy: {entryMode: 'direct', shellMode: 'minimal'},
	duration: 600,
	evidence: 'modeled',
	accent: '#f2a65a',
	related: [],
	sources: [
		{
			label: 'SpaceX · Falcon 用户手册（2025-05-09）',
			labelEn: "SpaceX · Falcon Payload User's Guide (2025-05-09)",
			url: 'https://www.spacex.com/assets/media/falcon-users-guide-2025-05-09.pdf',
			note: '一级直径与总高、九台发动机的八加一布局、海平面推力和节流范围、栅格舵与着陆腿、示例任务时序。',
			noteEn: 'First-stage diameter and overall height, the eight-around-one layout of nine engines, sea-level thrust and throttle range, grid fins and legs, sample mission timelines.',
		},
		{
			label: 'NOAA / NASA / 美国空军 · 1976 年美国标准大气',
			labelEn: 'NOAA / NASA / USAF · U.S. Standard Atmosphere, 1976',
			url: 'https://ntrs.nasa.gov/citations/19770009539',
			note: '0 到 86 千米的温度、气压、密度和声速，是飞行模拟里的空气。',
			noteEn: 'Temperature, pressure, density and speed of sound from 0 to 86 km: the air in the flight simulation.',
		},
		{
			label: 'shahar603 · 猎鹰九号直播遥测数据（公有领域）',
			labelEn: 'shahar603 · Falcon 9 webcast telemetry (public domain)',
			url: 'https://github.com/shahar603/Telemetry-Data',
			note: '从直播画面读出的高度和速度。SAOCOM 1A（2018 年，那次落在陆上的 LZ-4）的着陆点火从 5.0 千米、每秒 314 米开始，烧了 31 秒；这里借用它来定海上平台剖面的点火高度。海上回收 Iridium NEXT 8 的返航点火只减速、没有掉头。',
			noteEn: 'Altitude and speed read off the webcasts. On SAOCOM 1A (2018, a landing on land at LZ-4) the landing burn started at 5.0 km and 314 m/s and lasted 31 s; the droneship profile here borrows that ignition height. On the droneship flight Iridium NEXT 8 the boostback only slowed the stage, without turning it back.',
		},
		{
			label: 'TechCrunch · 马斯克谈海上回收平台的尺寸（2014）',
			labelEn: 'TechCrunch · Musk on the size of the landing platform (2014)',
			url: 'https://techcrunch.com/2014/11/22/space-x-x-wing-rocket-drone-landing-pads/',
			note: '平台底座 300 × 100 英尺，两翼展开宽 170 英尺：甲板 91 × 52 米、船体宽 30 米。',
			noteEn: 'Base 300 x 100 ft, wings extending the width to 170 ft: a 91 x 52 m deck on a 30 m hull.',
		},
		{
			label: 'NASA · 超声速反推综述（NTRS 20170008725）',
			labelEn: 'NASA · Advancing supersonic retropropulsion (NTRS 20170008725)',
			url: 'https://ntrs.nasa.gov/api/citations/20170008725/downloads/20170008725.pdf',
			note: '逆着气流点火时，羽流把激波推离箭体、改变气动力。模型据此在反推时只保留一部分阻力（比例是示意）。',
			noteEn: 'Firing into the airflow pushes the shock away from the vehicle and changes the aerodynamic forces. The model keeps only part of the drag during retro burns (the share is illustrative).',
		},
		{
			label: 'FAA · 肯尼迪航天中心和卡纳维拉尔角空军站猎鹰发射的最终环境评估与无重大影响结论（2020 年 7 月）',
			labelEn:
				'FAA · Final Environmental Assessment and Finding of No Significant Impact for SpaceX Falcon Launches at Kennedy Space Center and Cape Canaveral Air Force Station (July 2020)',
			url: 'https://www.faa.gov/sites/faa.gov/files/space/environmental/nepa_docs/SpaceX_Falcon_Program_Final_EA_and_FONSI.pdf',
			note: '再入（反推）点火重新点燃九台里的三台；最后一次点火用一到三台把速度降到零；海上平台靠四个推进器定位，由一台遥控机器人固定落下的箭体。返航点火点几台，原文没有单独写。',
			noteEn: 'Three of the nine engines restart for the reentry (retrograde) burn; a final burn of one to three engines slows the booster to zero; the droneship holds position with four thrusters and a remote-controlled robot secures the stage. The text does not say how many engines the boostback uses.',
		},
		{
			label: 'xeroxzen · falcon-9-simulator（MIT）',
			labelEn: 'xeroxzen · falcon-9-simulator (MIT)',
			url: 'https://github.com/xeroxzen/falcon-9-simulator',
			note: '用两次飞行拟合的下降段阻力系数，模拟里落回大气时的阻力取这组数（只取数，不用代码）。',
			noteEn: 'Descent drag coefficients fitted to two flights; the simulation uses these numbers for the fall through the air (numbers only, no code).',
		},
		{
			label: 'Takram · three-geospatial 大气渲染',
			labelEn: 'Takram · three-geospatial atmosphere',
			url: 'https://github.com/takram-design-engineering/three-geospatial',
			note: 'MIT 许可，基于 Eric Bruneton 的预计算大气散射（BSD-3）。天空、太阳、地球弧线和空气透视。',
			noteEn: "MIT licence, built on Eric Bruneton's precomputed atmospheric scattering (BSD-3). Sky, sun, Earth's limb and aerial perspective.",
		},
	],
	fieldNotes: [
		{
			label: '这是什么',
			labelEn: 'What this is',
			body: '一枚按公开尺寸自建的一级火箭教学模型，直径 3.66 米，九台发动机，四片栅格舵，四条着陆腿，只有中性的工程标记，没有任何厂商标志。飞行是自己写的质点模拟：推力随节流和气压变化，质量随燃料减少，重力随高度变化，空气用 1976 年美国标准大气。画面里的高度、速度、油门、推力和各个力都由模拟算出。“受力”面板把每个力分成竖直和水平两行，每一行加起来就是合力，合力 ÷ 质量就是加速度；落地后多出甲板通过着陆腿的支持力。“点火窗口”面板用同一套物理算出：油门在 60% 到 100% 之间调时，提前和推迟多少秒点火还能落稳，每个时刻要多大油门；也能看油门不调时，差一两秒会怎样。“你来点火”把最后一段做成可以玩的：第一关只能点一次火、油门不调；第二关点火后能调油门；最后看参考制导怎么做，和你的那次画在同一张高度-速度图上。着陆腿按设定的时刻展开（示意）。',
			bodyEn:
				'A teaching model of a first stage built from public dimensions: 3.66 m across, nine engines, four grid fins and four landing legs, with neutral engineering markings and no manufacturer marks. The flight is our own point-mass simulation: thrust changes with throttle and air pressure, mass falls as propellant burns, gravity weakens with height, and the air is the U.S. Standard Atmosphere, 1976. Altitude, speed, throttle, thrust and the forces on screen all come from the simulation. The Forces panel splits every force into a vertical and a horizontal row; each row adds up to the net force, and net force ÷ mass is the acceleration. After touchdown the deck pushes up through the legs. The Ignition window panel uses the same physics to work out how many seconds early or late the engine can light and still land with the throttle between 60% and 100%, and what throttle each moment needs; it also shows what a second or two does when the throttle is held still. “You light it” makes the last part playable: in level 1 you get one press and the throttle stays put; in level 2 you can move the throttle once it is lit; then the reference guidance flies it, drawn on the same height–speed chart as your attempt. The legs open at a set time (illustrative).',
		},
		{
			label: '模型边界',
			labelEn: 'Model limits',
			body: '这是一条示意的海上平台回收剖面，不是某一次真实飞行：着陆点火的高度和时长借用一次陆上回收（SAOCOM 1A，落在 LZ-4）的直播遥测，油门由一条简单的制导律给出，不是实际的飞行软件，触地速度 1.4 米每秒是这条制导律设定的目标。平台只放在下游 82 千米，所以返航点火会掉头往回飞一点；真实的海上回收平台多在几百千米外，只减速、不掉头，有的根本不做返航点火。上升段比手册的示例任务早约 20 秒关机（没有模拟最大动压时降油门）。地球不转、没有风，箭体当成一个质点，姿态按推力方向摆。阻力系数是示意；发动机逆着气流喷火时只保留 25% 的阻力，方向来自超声速反推的研究，亚声速的着陆点火段沿用同一比例，也是示意。点火窗口的早端取决于两个示意数（点火后阻力留 25%、点火时剩约 7.75 吨推进剂）：阻力留 50% 时，早端只剩提前约 1.3 秒。这里只点一台着陆发动机（真实任务点一到三台）。触地后着陆腿缓冲 0.3 秒、点火窗口只算竖直方向且一次点火只用一档油门，都是示意；“你来点火”里撞上甲板后倒下的画面也是示意。开场第一个镜头是伴飞无人机（示意：真实的海上着陆没有贴着箭飞的无人机）。腿展开的时刻、火焰和烟、平台外形、海况、云和积碳也是示意。部分质量和推力数字还在核对，见来源页。',
			bodyEn:
				'This is an illustrative droneship recovery profile, not a recording of a real flight. The height and length of the landing burn are borrowed from the webcast telemetry of a landing on land (SAOCOM 1A at LZ-4), and a simple guidance law (not the real flight software) sets the throttle; the 1.4 m/s touchdown speed is that law’s target. The platform sits only 82 km downrange, so the boostback turns the stage a little way back; on real droneship recoveries the platform is usually hundreds of kilometres out and the stage only slows down, or skips the boostback altogether. The ascent cuts off about 20 s earlier than the sample missions in the user’s guide (no throttle-down at maximum dynamic pressure). The Earth does not rotate, there is no wind, and the stage is a point mass whose attitude follows the thrust. The drag curve is illustrative; when the engines fire into the airflow only 25% of the drag is kept, a direction taken from supersonic retropropulsion research and carried over to the subsonic landing burn, also illustrative. The early end of the ignition window rests on two illustrative figures (25% of the drag kept after ignition, about 7.75 t of propellant left at ignition): with 50% of the drag kept it shrinks to about 1.3 s early. One engine lights for the landing here (real flights use one to three). The 0.3 s leg stroke after touchdown and the ignition window (vertical only, one throttle setting per burn) are illustrative; so is the stage falling over after hitting the deck in “You light it”. The opening’s first shot is a chase drone (illustrative: no drone flies beside the stage at a real droneship landing). Leg timing, flame and smoke, the platform’s shape, the sea state, clouds and soot are illustrative too. Some mass and thrust figures are still being verified; see the sources.',
		},
		{
			label: '课堂讨论',
			labelEn: 'For the classroom',
			// classroom.ts fills these from the simulation; classroom.test.ts checks this text against it.
			body: '1. 拖到距触地 20 秒，打开“受力”：向上那一行推力 +577、重力 −308、阻力 +85 千牛，合力 +354 千牛，质量 31.4 吨。加速度是多少？再把时间轴往后拖 5 秒，下降速度从 227 变成 170 米每秒，对得上吗？\n2. 在“你来点火”第一关（油门固定在 69%），比最佳时刻早 3 秒点火：箭体在 389 米高处速度就到了零，接着往上飞。那一刻最小推力 485 千牛，重力 262 千牛。为什么它停住以后不能悬停，只能往上飞？参考飞行里，着陆点火刚开始时“最小推力 ÷ 重力”是 1.57，触地前是 1.81，这个比为什么越来越大？要能悬停，需要什么条件？\n3. 返航点火的 38.4 秒里，“向下游”那一行的推力一直是 −2,742 千牛，水平速度从 +1,625 变成 −180 米每秒。动量的方向为什么反过来了？按开始时的质量 76.8 吨算，速度应该变多少？实际变了约 1,805 米每秒，多出来的从哪里来？\n题里的数都由模型算出（部分质量和推力待核对，见来源页）。',
			bodyEn:
				'1. Go to 20 s before touchdown and open Forces: in the up row, thrust +577, weight −308 and drag +85 kN add up to +354 kN on a 31.4 t stage. What is the acceleration? Drag the timeline 5 s on: the descent speed goes from 227 to 170 m/s. Does that match?\n2. In level 1 of “You light it” (throttle held at 69%), light the engine 3 s before the best moment: the stage’s speed reaches zero 389 m above the deck, and it starts to climb. At that moment the lowest thrust is 485 kN and the weight 262 kN. Why can it not hover once it has stopped, only climb? In the reference flight lowest thrust ÷ weight is 1.57 when the landing burn lights and 1.81 just before touchdown: why does the ratio keep growing? What would the stage need in order to hover?\n3. During the 38.4 s boostback the thrust in the downrange row stays at −2,742 kN while the horizontal speed goes from +1,625 to −180 m/s. Why does the momentum turn around? Using the starting mass of 76.8 t, how much should the speed change? It actually changes by about 1,805 m/s: where does the extra come from?\nThe numbers come from the model (some masses and thrusts are still being verified; see the sources).',
		},
	],
	provenance: {origin: 'human-led'},
	presentation: 'full-bleed',
	// Code only: the sky is generated on the GPU at runtime, no textures are downloaded.
	transferBudgetMb: 8,
	fallback: 'poster',
} satisfies WorldExperience
