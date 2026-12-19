import type {WorldExperience} from '../../types'

export default {
	id: 'humanoid-robot',
	publication: 'making',
	title: '人形机器人',
	poster: '/assets/posters/humanoid-robot.webp',
	posterMobile: '/assets/posters/mobile/humanoid-robot.webp',
	posterDesktop: '/assets/posters/desktop/humanoid-robot.webp',
	posterTitle: '推它一把，看它怎么站稳',
	posterHook: '真的物理引擎，真的练好的网络：一台人形机器人的公开模型在浏览器里走路。网络每秒 50 次给腿上 12 个关节定目标角，电机按目标出力。',
	posterSource: 'unitree_rl_gym 开源模型和示例策略（BSD-3）· MuJoCo 物理（Apache-2.0）· 仿真，非真机',
	posterPosition: '50% 50%',
	question: '机器人是怎么学会走路的？推它一把，为什么不倒？',
	hook: '一台人形机器人在影棚里走路。物理是真的，指挥它的是一个练好的小网络。改它的速度，从侧面推它，或者抓住它往外拽，看它怎么稳住，什么时候会倒。',
	payoff: '网络不直接出力，只给 12 个关节定目标角，关节像弹簧一样把腿拉过去。训练时它每 5 秒就挨一次推，所以小推救得回来；推得比练过的大，它就会倒。',
	topicLabel: '人形机器人',
	translations: {
		en: {
			title: 'Humanoid robot',
			posterTitle: 'Push it and watch it catch itself',
			posterHook:
				'A real physics engine and a real trained network: the open model of a humanoid robot walks in your browser. Fifty times a second the network sets target angles for twelve leg joints, and the motors pull toward them.',
			posterSource: 'unitree_rl_gym open model and example policy (BSD-3) · MuJoCo physics (Apache-2.0) · simulation, not the real robot',
			question: 'How does a robot learn to walk? Push it, and why does it not fall?',
			hook: 'A humanoid robot walks across a studio floor. The physics is real, and a small trained network is in charge. Change its speed, shove it from the side or grab it and pull, and see how it steadies itself and when it goes down.',
			payoff:
				'The network never sets a force. It only picks target angles for twelve joints, and the joints pull the legs there like springs. In training it was shoved every five seconds, so small pushes are survivable; push harder than it ever practised and it falls.',
			topicLabel: 'Humanoid robots',
		},
	},
	primaryCategoryId: 'machines-mechanisms',
	additionalCategoryIds: ['ai-learning'],
	runtime: 'scene-3d',
	difficulty: 'standard',
	lane: 'live',
	renderer: 'humanoid-robot',
	experiencePolicy: {entryMode: 'direct', shellMode: 'minimal'},
	duration: 600,
	evidence: 'modeled',
	accent: '#7cc4b0',
	related: [],
	sources: [
		{
			label: '宇树 · unitree_rl_gym（G1 模型、预训练策略、部署脚本）',
			labelEn: 'Unitree · unitree_rl_gym (G1 model, pre-trained policy, deploy scripts)',
			url: 'https://github.com/unitreerobotics/unitree_rl_gym/tree/276801e46c5d433564f24658bac64f254b7d2d4b',
			note: 'BSD-3，© 2016-2023 杭州宇树科技。12 自由度 G1 模型、行走策略 motion.pt 和 MuJoCo 部署循环，逐项照搬；网格减面、删掉厂商字标。非宇树官方作品，未经宇树认可或背书。',
			noteEn: 'BSD-3, © 2016-2023 HangZhou YuShu TECHNOLOGY CO.,LTD. The 12-DoF G1 model, the motion.pt walking policy and the MuJoCo deploy loop, followed exactly; meshes decimated and the maker word mark removed. Not an official Unitree work and not endorsed by Unitree.',
		},
		{
			label: 'Google DeepMind · MuJoCo 4.2.0 网页版',
			labelEn: 'Google DeepMind · MuJoCo 4.2.0 for the web',
			url: 'https://github.com/google-deepmind/mujoco/tree/4.2.0/wasm',
			note: 'Apache-2.0。浏览器里的物理引擎：每 2 毫秒算一步接触、关节和电机。',
			noteEn: 'Apache-2.0. The physics engine in the browser: contacts, joints and motors every 2 ms.',
		},
		{
			label: 'rsl_rl · 带记忆的策略网络（ActorCriticRecurrent）',
			labelEn: 'rsl_rl · recurrent policy network (ActorCriticRecurrent)',
			url: 'https://github.com/leggedrobotics/rsl_rl/blob/v1.0.2/rsl_rl/modules/actor_critic_recurrent.py',
			note: '网络结构参照：47 个输入进 64 单元的 LSTM，再经 32 个神经元出 12 个数。',
			noteEn: 'Network structure: 47 inputs into a 64-unit LSTM, then 32 neurons to 12 outputs.',
		},
		{
			label: 'Rudin 等 · 几分钟学会走路（CoRL 2021）',
			labelEn: 'Rudin et al. · Learning to Walk in Minutes (CoRL 2021)',
			url: 'https://arxiv.org/abs/2109.11978',
			note: 'unitree_rl_gym 所基于的 legged_gym：上千个仿真机器人一起用强化学习练。',
			noteEn: 'The legged_gym framework unitree_rl_gym builds on: thousands of simulated robots trained together with reinforcement learning.',
		},
	],
	fieldNotes: [
		{
			label: '这是什么',
			labelEn: 'What this is',
			body: '宇树在 unitree_rl_gym 里公开的 12 自由度 G1 模型和预训练行走策略，在浏览器里用 MuJoCo 仿真。是开源示例策略在仿真里走路，不是真机录像，也不是 G1 出厂的运动控制程序。网络的输入、输出和缩放逐项照它的部署脚本，和原生 Python 对照过。',
			bodyEn:
				'The 12-DoF G1 model and pre-trained walking policy that Unitree published in unitree_rl_gym, simulated with MuJoCo in the browser. This is an open example policy walking in simulation, not footage of the real robot and not the motion controller G1 ships with. Network inputs, outputs and scaling follow its deploy script item by item and are checked against a native Python run.',
		},
		{
			label: '模型边界',
			labelEn: 'Model limits',
			body: '只有腿上 12 个关节会动，上身和手臂在训练模型里就是焊死的。网页里的网络不再学习，权重不变。它只在平地上练过。推力加在骨盆质心上，持续 0.2 秒；保持朝向是本作品加在网络外面的一层控制。摔倒后的碰撞体是简化形状，渲染网格减面到 8%，去掉了厂商字标。数字都是模型数字，不是厂商标称。',
			bodyEn:
				'Only the twelve leg joints move; the upper body and arms are welded on in the training model itself. The network does not learn in the page; its weights are fixed. It only ever trained on flat ground. Pushes act on the pelvis centre of mass for 0.2 s, and the heading hold is a layer of our own around the network. Collision shapes for falls are simplified, the display meshes are decimated to 8% and the maker word mark is removed. All numbers are model values, not manufacturer specifications.',
		},
		{
			label: '课堂讨论',
			labelEn: 'For the classroom',
			body: '1. 训练时它最多被推到每秒 1.5 米。为什么推得小它能救回来，推得太大就倒？这和“考试只考练过的题”像不像？2. 推肩和推腰，冲量一样大，为什么推肩更容易倒？用力矩解释。3. 关节里的 PD 控制器是开环还是闭环？如果把测关节角的编码器拔掉，会怎样？',
			bodyEn:
				'1. In training it was never pushed faster than 1.5 m/s. Why can it recover from a small push but not a big one? Is that like an exam that only tests what you practised? 2. A push on the shoulder and a push on the waist carry the same impulse. Why does the shoulder push topple it more easily? Explain with torque. 3. Is the PD controller in each joint open-loop or closed-loop? What would happen if you unplugged the encoder that measures the joint angle?',
		},
	],
	provenance: {
		origin: 'open-source-adaptation',
		sourceProject: 'unitreerobotics/unitree_rl_gym (G1 model and policy) · google-deepmind/mujoco',
		sourceUrl: 'https://github.com/unitreerobotics/unitree_rl_gym',
		adaptationModel: 'claude-opus-5-5',
	},
	presentation: 'full-bleed',
	// Measured 2026-12-20, production build, first visit of /humanoid-robot: 77 files, 2.995 MB gzip
	// (2.485 MB brotli), of which the MuJoCo wasm is 1.76 MB, meshes 0.43 MB, network weights 0.13 MB.
	transferBudgetMb: 3,
	fallback: 'poster',
} satisfies WorldExperience
