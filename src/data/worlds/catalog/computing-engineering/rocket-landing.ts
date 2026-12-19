import type {WorldExperience} from '../../types'

export default {
	id: 'rocket-landing',
	publication: 'making',
	title: '火箭回收',
	poster: '/assets/posters/rocket-landing.webp',
	posterMobile: '/assets/posters/mobile/rocket-landing.webp',
	posterDesktop: '/assets/posters/desktop/rocket-landing.webp',
	posterTitle: '一枚火箭，自己飞回来站住',
	posterHook: '在太空边缘掉头，落向海上平台，最后三十秒只点一次火，让速度和高度一起到零。',
	posterSource: '按公开尺寸的教学模型 · 自写飞行模拟 · 1976 年美国标准大气',
	posterPosition: '50% 50%',
	question: '一枚四十多米高的火箭，怎么自己飞回来站住？',
	hook: '从海上平台的最后二十秒看起：一台发动机托着快空的箭体落下，腿张开，火焰铺满甲板。时间轴还能拖回去，看整个飞行：起飞、分离、掉头、返航点火、再入点火、栅格舵、着陆点火、落腿。',
	payoff: '发动机开到最小，推力还是比快空了的箭体重，所以它悬停不了，只能算准时刻点一次火，让速度和高度同时到零。',
	topicLabel: '火箭回收',
	translations: {
		en: {
			title: 'Rocket landing',
			posterTitle: 'A rocket that flies itself home and stands up',
			posterHook: 'It turns around at the edge of space, falls toward a platform at sea and lands on one burn that brings speed and height to zero together.',
			posterSource: 'Teaching model from public dimensions · Own flight simulation · U.S. Standard Atmosphere 1976',
			question: 'How does a rocket more than 40 metres tall fly itself back and stand up?',
			hook: 'Start with the last twenty seconds over the droneship: one engine holds up a nearly empty stage, the legs swing out and the flame spreads across the deck. Drag the timeline back to see the whole flight: liftoff, separation, the flip, boostback, entry burn, grid fins, landing burn and legs.',
			payoff:
				'Even at its lowest setting the engine pushes harder than the nearly empty stage weighs, so it cannot hover. It has to light once, at the right moment, so that speed and height reach zero together.',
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
			note: '从直播画面读出的高度和速度。SAOCOM 1A 的着陆点火从 5.0 千米、每秒 314 米开始，烧了 31 秒；模拟里的点火高度就取这个数。',
			noteEn: 'Altitude and speed read off the webcasts. On SAOCOM 1A the landing burn started at 5.0 km and 314 m/s and lasted 31 s; the simulation lights at that altitude.',
		},
		{
			label: 'FAA · 猎鹰项目最终环境评估（2020）',
			labelEn: 'FAA · Final Environmental Assessment for the SpaceX Falcon Program (2020)',
			url: 'https://www.faa.gov/sites/faa.gov/files/space/environmental/nepa_docs/SpaceX_Falcon_Program_Final_EA_and_FONSI.pdf',
			note: '返航和再入各点三台发动机，着陆点火点一到三台；海上平台靠四个推进器定位，由一台机器人固定落下的箭体。',
			noteEn: 'Three engines for boostback and entry, one to three for the landing burn; the droneship holds position with four thrusters and a robot secures the stage.',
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
			body: '一枚按公开尺寸自建的一级火箭教学模型，直径 3.66 米，九台发动机，四片栅格舵，四条着陆腿，只有中性的工程标记，没有任何厂商标志。飞行是自己写的质点模拟：推力随节流和气压变化，质量随燃料减少，重力随高度变化，空气用 1976 年美国标准大气。画面里的高度、速度、油门和腿的位置都由模拟算出。',
			bodyEn:
				'A teaching model of a first stage built from public dimensions: 3.66 m across, nine engines, four grid fins and four landing legs, with neutral engineering markings and no manufacturer marks. The flight is our own point-mass simulation: thrust changes with throttle and air pressure, mass falls as propellant burns, gravity weakens with height, and the air is the U.S. Standard Atmosphere, 1976. Altitude, speed, throttle and leg positions on screen all come from the simulation.',
		},
		{
			label: '模型边界',
			labelEn: 'Model limits',
			body: '这是一条示意的海上平台回收剖面，不是某一次真实飞行：着陆点火按直播遥测从 5 千米开始，油门由一条简单的制导律给出，不是实际的飞行软件。地球不转、没有风，箭体当成一个质点，姿态按推力方向摆，阻力系数和反推时的阻力折减是示意。腿展开的时刻、羽流和烟的形状也是示意。部分质量和推力数字还在核对，见来源页。',
			bodyEn:
				'This is an illustrative droneship recovery profile, not a recording of a real flight. The landing burn starts at 5 km as in the webcast telemetry, and a simple guidance law (not the real flight software) sets the throttle. The Earth does not rotate, there is no wind, the stage is a point mass whose attitude follows the thrust, and the drag curve and the drag lost during retro burns are illustrative. Leg timing and the shapes of the plume and smoke are illustrative too. Some mass and thrust figures are still being verified; see the sources.',
		},
	],
	provenance: {origin: 'human-led'},
	presentation: 'full-bleed',
	// Code only: the sky is generated on the GPU at runtime, no textures are downloaded.
	transferBudgetMb: 8,
	fallback: 'poster',
} satisfies WorldExperience
