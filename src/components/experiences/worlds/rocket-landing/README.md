# rocket-landing

一枚四十多米高的火箭，怎么自己飞回来站住？制作中（`publication: 'making'`）。

## 文件

| 文件 | 内容 |
| --- | --- |
| `vehicle-spec.ts` | 所有数字和出处注释（待核对 / 示意）。改参数只改这里。 |
| `atmosphere.ts` | 1976 年美国标准大气，0 到 86 km。 |
| `flight-model.ts` | 质点模型：推力（节流、气压）、阻力（马赫数）、重力（高度），一维和二维，固定步长 RK4。 |
| `landing-burn.ts` | 最后十几秒：最小推力推重比、一次点火的最佳点火高度、玩家自己点火的结果。 |
| `mission.ts` | 参考飞行（返回发射场），每 0.1 s 一个样本；`sampleMission` 插值，`phaseAt` 给阶段。 |
| `rocket-geometry.ts` | 占位模型的尺寸（纯数字，可测）。 |
| `scene-frame.ts` | 二维飞行到三维场景的坐标换算；场景每帧以箭体中部为原点。 |
| `Scene.tsx` | react-three-fiber 场景：takram 大气（天空、太阳、地球弧线、空气透视）、相机、发射台和着陆台。 |
| `RocketModel.tsx` | 程序建模的一级和二级占位模型、示意尾焰。 |
| `RocketLanding.tsx` | 页面：阶段标题、读数、时间轴、键盘、分享链接。 |
| `RocketGuide.tsx` | 可选导览（`GuideTour`）。 |
| `phases.ts` | 九个阶段的中文文案（英文在 `src/i18n/experience-en-overrides/rocket-landing.json`）。 |

## 约定

- 分享链接带 `s=t:<秒>,ph:<阶段>`；打开时读 `t`。
- `?capture=1` 只留画面，供截图和海报。
- `?rlq=` 是性能排查开关，例如 `?rlq=msaa4,noshadow`，见 `Scene.tsx`。
- 键盘：空格播放/暂停，左右方向键切换阶段，R 或 Home 复位视角。
- 改了界面文字后运行 `ONEWORLD_I18N_IDS=rocket-landing pnpm i18n:experiences` 重新生成英文词典。
