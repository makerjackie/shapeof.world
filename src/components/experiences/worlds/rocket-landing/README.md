# 站着回来

`rocket-landing` 用七步讲一枚一级如何回到海上的平台。每步的画面与操作见 [PLAN.md](PLAN.md)，规格、数据、算例、误差边界与素材许可见 [SOURCES.md](SOURCES.md)。

## 操作

| 画面 | 手势 | 键盘 |
| --- | --- | --- |
| 下落 | 按住停下，左右拖动回看，轻点播放或暂停 | 聚焦画面后按空格或回车，上下键每次移动半秒 |
| 翻身 | 轻点顶部喷口或对应的按钮，反向喷气停止转动 | 聚焦左、右喷口按钮，按空格或回车 |
| 再入 | 关掉三台发动机再放一次，比较同高度的热流示意 | 聚焦重放按钮，按空格或回车 |
| 转向 | 左右掰栅格舵，或轻点舵上的亮点看对准 | 聚焦亮点按左右键，按住 Shift 微调 |
| 时机 | 上下拖火苗后松手看结局，轻点对比三种结果 | 聚焦火苗按上下键，按住 Shift 每次改 1 毫秒 |
| 点火 | 喷管对上两道光时按下按钮或触碰画面，四次后可以再试 | 聚焦点火按钮按空格或回车，焦点在空白处时可直接按空格 |
| 站住 | 看支腿压下再回弹，热气散去，听海浪 | 用底栏返回或从头看 |

`RocketLanding.tsx` 使用站内 `world-kit`。点下一步会先示范还没试过的动作。`player.ts` 统一管理时间、手势和过渡。画面静止后停止绘制，切到后台或打开站内面板会暂停。减少动态时省去自动运镜和自动下落，主动点喷口仍可体验惯性，练习由观众启动。声音跟随站内静音开关，部分浏览器须先与页面交互。

`selection.ts` 读写站内分享状态。`s` 参数可以是 `scene:drop,elapsed:2.5`、`scene:flip,angle:0.5,spin:0,jet:1`、`scene:entry,brake:0,elapsed:5`、`scene:steer,fin:0.47`、`scene:burn,ms:-100`、`scene:fire,trial:2,fire:3.625,elapsed:11` 或 `scene:home`。旧版机位、时钟及操作记录回到开场。分享卡会按卡片画幅重新投影一次。

## 实现

- `mission.ts` 和 `flight-model.ts` 提供参考轨迹、空气动力、重力、变质量与四阶积分。`passage.ts` 积分转动、再入和侧向偏移。
- `descent.ts`、`landing-burn.ts` 和 `play-mode.ts` 反算固定流量下使速度与高度一起归零的点火时刻。`trails.ts` 把三次积分投影到天空。调整火苗时只改变其中一条。
- `practice.ts` 给四次低空练习分别计算运动的甲板、落脚面、点火标志与触地速度。`touchdown.ts` 按已判定的接触时刻计算腿、平台和机位的回弹，避免倒拖时积累误差。`sights.ts` 把光圈和提示光投影回场景。
- `theatre.ts` 组装场景，提前编译着色器和海浪计算用的程序。天空与甲板效果每帧最多上传一张图。为避免半透明渐变叠出固定条纹，控件下方的天光和水面在着色器内合成，最后抖动一次。`camera.ts` 取景，`booster.ts`、`hardware.ts`、`droneship.ts` 和 `recovery.ts` 在本地生成一级、平台和回收人员。`sky.ts`、`stratosphere.ts`、`ocean.ts` 绘制各高度的天空、云层和海面，`plume.ts`、`airflow.ts`、`deck-vfx.ts` 处理喷流、雾与水花。`acoustics.ts` 算传播延迟，`sound.ts` 合成环境和动作音效。

从仓库根目录运行以下命令可以重制云层，三个脚本都用到 `cwebp`。第一个输入为 [Poly Haven 的 CC0 全景](https://polyhaven.com/a/the_sky_is_on_fire) 8K HDR。

```sh
node scripts/rocket-landing/sky.mjs the_sky_is_on_fire_8k.hdr
node scripts/rocket-landing/clouds.mjs
node scripts/rocket-landing/weather.mjs
pnpm assets:shrink src/components/experiences/worlds/rocket-landing/art
```

主题测试用 `pnpm exec vitest run src/components/experiences/worlds/rocket-landing/`。文案修改后用 `ONEWORLD_I18N_IDS=rocket-landing node scripts/generate-experience-dictionaries.mjs` 更新英文词典。
