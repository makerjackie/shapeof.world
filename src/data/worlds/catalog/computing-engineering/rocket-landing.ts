import type {WorldExperience} from '../../types'

export default {
	id: 'rocket-landing',
	publication: 'making',
	title: '火箭回收',
	poster: '/assets/posters/rocket-landing.webp',
	posterMobile: '/assets/posters/mobile/rocket-landing.webp',
	posterDesktop: '/assets/posters/desktop/rocket-landing.webp',
	posterTitle: '一枚火箭，自己飞回来站住',
	posterHook: '在太空边缘掉头，飞回发射场，最后十几秒只点一次火落地。',
	posterSource: '按公开尺寸的教学模型 · 自写飞行模拟 · 1976 年美国标准大气',
	posterPosition: '50% 50%',
	question: '一枚四十多米高的火箭，怎么自己飞回来站住？',
	hook: '跟着一级火箭走完一次往返：起飞、分离、掉头、返航点火、再入点火、栅格舵、着陆点火、落腿。时间轴可以拖到任何一刻。',
	payoff: '发动机开到最小，推力还是比快空了的箭体重，所以它悬停不了，只能算准时刻点一次火，让速度和高度同时到零。',
	topicLabel: '火箭回收',
	translations: {
		en: {
			title: 'Rocket landing',
			posterTitle: 'A rocket that flies itself home and stands up',
			posterHook: 'It turns around at the edge of space, flies back to the launch site and lands on one precisely timed burn.',
			posterSource: 'Teaching model from public dimensions · Own flight simulation · U.S. Standard Atmosphere 1976',
			question: 'How does a rocket more than 40 metres tall fly itself back and stand up?',
			hook: 'Follow a first stage through one round trip: liftoff, separation, the flip, boostback, entry burn, grid fins, landing burn and legs. Drag the timeline to any moment.',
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
			body: '一枚按公开尺寸自建的一级火箭教学模型，直径 3.66 米，九台发动机，四片栅格舵，四条着陆腿，不放任何标志。飞行是自己写的质点模拟：推力随节流和气压变化，质量随燃料减少，重力随高度变化，空气用 1976 年美国标准大气。',
			bodyEn:
				'A teaching model of a first stage built from public dimensions: 3.66 m across, nine engines, four grid fins and four landing legs, with no markings. The flight is our own point-mass simulation: thrust changes with throttle and air pressure, mass falls as propellant burns, gravity weakens with height, and the air is the U.S. Standard Atmosphere, 1976.',
		},
		{
			label: '模型边界',
			labelEn: 'Model limits',
			body: '这是一条示意的返回发射场剖面，不是某一次真实飞行。地球不转、没有风，箭体当成一个质点，姿态是按推力方向摆的，阻力系数是示意的分段曲线。部分质量和推力数字还在核对，见来源页。',
			bodyEn:
				'This is an illustrative return-to-launch-site profile, not a recording of a real flight. The Earth does not rotate, there is no wind, the stage is a point mass, its attitude follows the thrust direction, and the drag coefficients are an illustrative curve. Some mass and thrust figures are still being verified; see the sources.',
		},
	],
	provenance: {origin: 'human-led'},
	presentation: 'full-bleed',
	// Code only: the sky is generated on the GPU at runtime, no textures are downloaded.
	transferBudgetMb: 8,
	fallback: 'poster',
} satisfies WorldExperience
