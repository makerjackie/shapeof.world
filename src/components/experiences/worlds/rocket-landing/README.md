# 站着回来

`rocket-landing` 以海上的最后一次反推为例。七步分镜见 [PLAN.md](PLAN.md)，规格、资料、算例和素材许可见 [SOURCES.md](SOURCES.md)。

- **掉下来**　按住画面暂停，左右拖动回看，轻点继续。开头与触地附近按正常速度播放，中段加速。
- **只有一次**　沿烟迹上拖火苗会提前点火，下拖会延后。松手看最后一段运动。轻点火苗可轮看三种结果。烟迹依次取自提前、正中、推迟的三次积分，正在调整的那条换成当前算例。
- **站住**　定格在一级已固定、回收人员已登船的时刻。

`RocketLanding.tsx` 使用站内世界控件。`player.ts` 管时间与手势，画面静止后停止绘制。新链接的 `s` 参数可用 `scene:drop,elapsed:2.5`、`scene:burn,ms:-100` 或 `scene:home`。旧版时间、机位、操作记录等参数默认回到开场。

`descent.ts` 取 `mission.ts` 的返回状态，沿用 `flight-model.ts` 的质量变化、推力、阻力、重力和四阶积分。`landing-burn.ts` 在积分步内寻找速度归零和高度归零的先后。`play-mode.ts` 反算固定流量下使两者同时归零的点火时刻。画面上的时间偏差只影响点火，结果由积分给出。

`theatre.ts` 组装场景，`camera.ts` 负责取景，`trails.ts` 把三次积分投影到天空。一级和平台由 `booster.ts`、`hardware.ts`、`droneship.ts`、`recovery.ts` 在本地生成，`ocean.ts` 生成波面，`plume.ts` 和 `deck-vfx.ts` 绘制喷流与贴地水汽。

从仓库根目录运行以下命令可以重制云层。两者都用到 `cwebp`。第一个命令的输入是 [Poly Haven 的 CC0 全景](https://polyhaven.com/a/the_sky_is_on_fire) 8K HDR。

```sh
node scripts/rocket-landing/sky.mjs the_sky_is_on_fire_8k.hdr
node scripts/rocket-landing/clouds.mjs
pnpm assets:shrink src/components/experiences/worlds/rocket-landing/art
```

主题测试用 `pnpm exec vitest run src/components/experiences/worlds/rocket-landing/`。文案修改后用 `ONEWORLD_I18N_IDS=rocket-landing node scripts/generate-experience-dictionaries.mjs` 更新英文词典。
