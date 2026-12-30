# 拆开一口牙 / Inside a Tooth

这是一件交互式牙体解剖教具。主角按国际牙位编号 FDI 36 建模，即左下第一恒磨牙。沿中央窝向内观察，再看它怎样与对颌牙相遇。四种修复分开举例，避免把它们误读为疾病必经的四站。

## 模型的依据

| 可以点到或量到的地方 | 如何从资料转成模型 |
| --- | --- |
| 牙尖和窝沟 | [下颌第一磨牙教学尺寸图，第 4 页](https://mhcc.pressbooks.pub/app/uploads/sites/33/2021/09/4.15-Drawing-mandibular-1st-molar.pdf#page=4)给出 Wheeler 教学尺寸。采用近远中径 11 mm、颊舌径 10.5 mm、冠高 7.5 mm、最长根 14 mm。五个牙尖、三角嵴和沟纹由函数塑形，尖间关系另参考[下颌第一磨牙冠形态研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC6395370/)。大小、形状、磨耗和沟纹因人而异。 |
| 牙釉质、牙本质、牙髓和牙骨质 | 分层名称和相互关系参考[美国牙医协会的牙齿结构图解](https://www.mouthhealthy.org/all-topics-a-z/tooth)。[恒磨牙釉质厚度研究，表 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC12794409/)提示不同部位相差很大。中央窝附近的模型釉质约 1 mm，典型牙尖处接近 2 mm。边界纹理帮助区分组织，画面没有分辨单个釉柱或牙本质小管。 |
| 从牙面量到髓室 | [Azim 等，J Endod，2014](https://pubmed.ncbi.nlm.nih.gov/25146010/)用锥形束 CT 测量了 104 颗下颌磨牙。中央窝至髓室顶、髓室底、根分叉的平均垂直距离依次为 4.75、6.29、8.53 mm。模型采用这三个参考值，画面把第一项约为 4.8 mm。它量到髓室顶，无法据此定位某根神经，也不能指导临床开髓。 |
| 牙根与根管 | 参考[Zhang 等，PLOS ONE，2015](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0134919)。选用双根三管的一种构型，近中根的颊、舌两管一前一后，远中根一管。剖面沿近颊管和远中管轻微弯曲。透视能看见隐在后面的近舌管。副根、侧支根管和峡部等变异未逐一表现。 |
| 牙槽和牙周膜 | [牙周膜与周围组织](https://pmc.ncbi.nlm.nih.gov/articles/PMC3791550/)说明纤维支持与传力。窄带、纹路和流动亮纹分别提示位置、纤维和受力方向，未做应力或组织学仿真。 |
| 牙弓与咬合 | 冠宽参考[恒牙冠近远中径和颊舌径研究，表 1–2](https://pmc.ncbi.nlm.nih.gov/articles/PMC12126891/)。上下颌各 14 颗恒牙，未含第三磨牙。参照[第一磨牙相对位置](https://www.ncbi.nlm.nih.gov/books/NBK570625/)安排上颌第一磨牙近中颊尖与下颌第一磨牙颊沟。固定下颌作为摄影参照，借对颌相对运动展示咬合，关节、肌肉和侧向咀嚼轨迹省略。 |

## 可以改变的条件

- **同一洞口的剖面预测。** [Ekstrand 等，1998](https://pubmed.ncbi.nlm.nih.gov/9667149/)的组织切片研究指出，部分已经成洞的咬合面龋损可在釉质下方横向扩展。[van Amerongen 等，1992](https://pubmed.ncbi.nlm.nih.gov/1521311/)也显示小洞下方的实际范围各异。教学模型只选一种形态，不能从洞口反推个人情况。[NIDCR 对进程的说明](https://www.nidcr.nih.gov/health-info/tooth-decay/more-info/tooth-decay-process)强调龋坏随时间发展，一次咀嚼不代表立刻成洞。
- [开场和预测所用的同一个洞口](SOURCES.md)可按模型截面复算。健康磨牙单独作结构对照。

- `predict` 固定在原 `cavity` 进程的 0.744 处。拖动的是剖面位置，重试只清除预测。两条实线沿近远中方向量中央剖面上中央窝高度和下方 1.5 mm 处的两壁间距。褐色提示周围受影响的组织，量线只跨过缺损。端点通过 `pitSpan` 求 `pitRadius` 与切面的交点，虚线标出玩家的预测宽度。显示值四舍五入到 0.1 mm 后相减。预测范围 0.5–4 mm、取样深度和轮廓为讲解设定，均非临床标准或论文实测数值。高光与釉质边缘的透光感来自实时着色，未做组织光学仿真。

- **脱矿与再矿化。** [美国国立牙科和颅颌面研究所（NIDCR）](https://www.nidcr.nih.gov/health-info/tooth-decay/more-info/tooth-decay-process)说明产酸、矿物流失、唾液和氟化物的作用。从同一块表面完整的早期白斑出发，金色点向外表示流失，青色点向内表示回补。方向为示意，不计粒子数量。白斑有多种成因。
- **龋坏的深浅。** 洞口、缺损和褐色影响区分别绘制，参考[窝沟龋光学成像研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC5367963/)。一条可能的演变路径依次经过完整、白斑、成洞、牙本质受累、靠近牙髓。真实龋损的形状、是否成洞和进展速度各异。滑杆无日历单位，向回拖只重放过去的阶段。再矿化无法补回已缺失的外形。
- **补牙。** [NIDCR 充填说明](https://www.nidcr.nih.gov/health-info/dental-fillings)。处理后的局部窝洞与填料外形相配，牙髓和牙根保留。把填料整体取出只为说明占据范围。填料改成接近牙色的复合树脂，剖面上两道浅线提示分层。[复合树脂聚合研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC9864537/)说明树脂由蓝光引发变硬，常规材料每层约 2 毫米，大块充填材料可到 4 毫米。[透光与升温研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC10347211/)说明材料越厚，透过的光越少。画面只照一次，光导的粗细、距离、时长和牙体里的蓝色光晕为示意。补牙也有银汞合金等不经光照的材料。
- **根管治疗。** [美国牙髓病学会（AAE）](https://www.aae.org/patients/root-canal-treatment/what-is-a-root-canal/)说明清除病变牙髓、清洁消毒、充填封闭与后续修复。演示从已建立入口的牙开始，橙色标识三条根管的充填，乳白色标识上方修复。曲面剖切只显示其中两条，按「找第三条根管」可转到侧面透视核对。进度比例服务于讲解，清理和材料出现的动效不表示器械操作顺序。
- **修复冠。** [美国牙医协会（ADA）](https://www.mouthhealthy.org/all-topics-a-z/crowns)。带内腔的冠套在修整后的天然牙体上。根管治疗之后也可能需要冠修复。
- **种植修复。** [美国食品药品监督管理局（FDA）](https://www.fda.gov/medical-devices/dental-devices/dental-implants-what-you-should-know)。从缺牙情景开始，将种植体、基台和人工冠分开。螺纹、旋转角度、连接结构和材质为通用示意，省略外科操作、骨结合与愈合。留有天然牙根的场景独立展示。

## 制作与边界

- `model.ts` 用毫米记录主牙参数。`anatomy.ts` 以 0.1 mm 网格采样三个隐式表面和窝沟纹理。`contours.ts` 在后台线程提取外表与髓腔，`surface.ts` 将其装配成几何体。三维纹理和点选复用这组数据。形体平滑、离散取样和艺术造型会引入局部偏差。
- `vessels.ts` 生成示意性的血管与神经分支。颜色、搏动、粗细和浮出切面的深度为识别而设计，细小结构没有统一的显微放大率。`archGeometry.ts` 为另外 27 颗牙塑形，主牙沿用前面剖看的实体。
- `arrival.webp` 是为冷启动保留的同一颗牙的透明首帧。`render-arrival.mjs` 调用原模型和开场镜头渲染，使用 WebP 压缩。后台构建时柔光掠过牙面，首个实时画面绘制后接管显示。带状态的其他镜头直接进入相应场景。
- `foley.ts` 按模型接触、切面和按压动作选择拟音。音色用于提示组织差异、切面移动与部件就位，跟随站点静音和页面暂停。未加入诊室录音。
- 本作品没有使用第三方模型、照片、扫描体数据、音频或远程素材。模型、纹理和封面均由本目录代码生成。运行依赖、代码和原创内容按仓库现有许可处理。
- 本作供科普和亲子讲解使用。图中牙色、洞口大小和滑杆位置均不能判断个人病情。牙髓状态及是否需要治疗，应由牙医检查评估。

## 复核入口

中文 `/zh/teeth`，英文 `/teeth`。下列查询串用于本地复核。

| 观察点 | 查询串 |
| --- | --- |
| 未选择预测的同一洞口 | `?qa=1&s=shot:predict` |
| 预测较窄后切至中央 | `?qa=1&s=shot:predict,guess:1.2,v:1,done:1` |
| 预测较宽后切至中央 | `?qa=1&s=shot:predict,guess:3.5,v:1,done:1` |
| 中央剖面 | `?s=shot:slice,v:1` |
| 三条根管 | `?s=shot:canals,v:1` |
| 白斑回补 | `?s=shot:mineral,v:0.7,protect:1` |
| 釉质下方的病变 | `?s=shot:cavity,v:0.76` |
| 根管充填和上方修复 | `?s=shot:endo,v:1` |
| 从侧面核对三条充填根管 | `?s=shot:endo,v:1,through:1,done:1` |
| 分开的种植组件 | `?s=shot:implant,v:0` |
| 咬合对位 | `?s=shot:contact,v:1` |

- 鼠标拖动旋转，滚轮或双指缩放。键盘聚焦模型后用 W、A、S、D 旋转，加减号缩放，Home 复位。左右方向键切换步骤。填料、人工冠、种植组件和对应标记都能上下拖动。
- 主线共七步。开头与咬合画面的「还想看」可进入原来的整颗牙、健康窝沟、牙髓、根管数、牙周膜、白斑、牙冠、种植牙和全牙弓。原来的 15 个分享地址都保留。
- 预测在「看蛀牙」里，健康剖面之后、蛀牙进程之前。横拖牙面或滑杆，再向下拖牙面亲手剖切，或点「剖开核对」观看。用上下拖动或剖切滑杆逐层回看。「再猜一次」回到同一洞口。键盘聚焦滑杆后用方向键微调，Home 和 End 到两端。直接点「下一步」观看的示范不生成预测。
- 运行 `node src/components/experiences/worlds/teeth/verify-browser.mjs <回环预览地址> <截图目录>`，用 Playwright 检查中英文桌面和手机横竖屏。可指定第三个参数筛选场景，例如 `desktop-zh,portrait-en,compact-en`。环境变量 `BROWSER_WS` 指向可选的 Playwright 浏览器服务。`PREDICT_ONLY=1` 仅复核预测、重试、示范、回退和分享恢复，`REDUCED=1` 测减少动态效果，`RECORD=1` 完整播放并保存更多过程帧，`BROWSER=webkit` 选择本地已安装的 Playwright WebKit。脚本使用独立浏览器环境，追加 `qa=1` 并阻止外站访问。手机均为视口与触摸模拟。

运行 `pnpm world:check --id teeth` 可检查类型、自动测试、目录、双语和封面。封面取自实时剖面，运行 `pnpm posters teeth --query 's=shot:slice,v:1' --wait 3500` 可重新生成。重新生成后，用仓库的封面压缩脚本检查三份大图，并把文件和自动更新的登记表一起提交。

```sh
pnpm assets:shrink public/assets/posters/teeth.webp public/assets/posters/desktop/teeth.webp public/assets/posters/mobile/teeth.webp
```

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `teeth`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
