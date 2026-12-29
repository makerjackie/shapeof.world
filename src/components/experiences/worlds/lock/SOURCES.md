# 一把锁的依据

下列资料均于 2026-12-29 查阅。这里把一套常见的弹子和牙距装进五孔黄铜筒，演示普通单排弹子锁。外形、钥匙柄与传动件单独设计，各厂尺寸不能据此混用。网页和图册仅供核对，没有把原图、商标或录音放进作品。

## 实物和图纸

| 用在画面里的说法 | 依据和取值 | 出处 |
| --- | --- | --- |
| 每孔有一根弹簧、上弹子和下弹子。拔出钥匙后，上弹子跨过壳和芯之间的界面。插对钥匙，五个接缝都到了界面，芯才可以转，后面的机构带动锁舌。 | 采用报告中同排五组的基本结构。能转取决于接缝位置，五个下端不必等高。 | 美国国家标准局 [NBSIR 81-2233，§5.1.2 的剖面图及下页正文](https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nbsir81-2233.pdf#page=44) · [政府出版物存本](https://www.govinfo.gov/content/pkg/GOVPUB-C13-7e8a2f7a8038a0b6fed8bfabad76eacd/pdf/GOVPUB-C13-7e8a2f7a8038a0b6fed8bfabad76eacd.pdf#page=44) |
| 外壳由黄铜棒加工，五孔，圆面、外螺纹。 | 取 7165 行的公称长度 1 英寸（25.4 毫米），面径 1.360 英寸（34.544 毫米），螺纹 1.150 × 32 UNS（大径 29.21 毫米，螺距 0.79375 毫米）。螺峰、收尾和两侧避空为近似。 | [Ilco，Mortise Cylinders，表中 A 尺寸和侧视图](https://store.jlmwholesale.com/Documents/ILCOCYLINDERDATA.pdf#page=8) |
| 圆芯和弹子的公称直径 | 芯 0.500 英寸（12.7 毫米），弹子 0.115 英寸（2.921 毫米）。厂方配件列出镍银下弹子、黄铜上弹子。为分清两截，画面把上弹子处理成深色金属。 | [HPC 量具目录，Solid Plug Holder](https://hdsupplysolutions.com/wcsstore/ExtendedSitesCatalogAssetStore/product/fm/additional/28/286256_Brochure.pdf#page=10) · [LAB 弹子直径](https://www.labpins.com/product/kit-refill-pack-for-lab-schlage-kits/) · [LAB 材质与长度](https://www.labpins.com/product/lab-brand-schlage-pins/) |
| 钥匙的肩部是插到底的止点。沿着钥匙从柄向尖端读各齿。 | 取图中前五个位置，距肩 0.2310、0.3872、0.5434、0.6996、0.8558 英寸，相隔 3.96748 毫米。坯高 0.343 英寸，齿谷夹角 100°，平底宽 0.0310 英寸。只取这页注明与普通 Classic 共用的规格，未模拟其他锁定机构。 | [Schlage，Primus Service Manual，第 12 页，上半页尺寸图](https://commercial.schlage.com/content/dam/allegion-us-2/web-files/schlage/technical-documents/Schlage_Primus_Service_Manual_108482.pdf#page=12) |
| 齿深、公差和弹子长度 | 图示有 **0 至 9 共十档**，每档 0.015 英寸（0.381 毫米），相邻最大差 7 档。齿底高度公差 +0.002 / −0 英寸（+0.0508 / −0 毫米），位置公差 ±0.001 英寸（±0.0254 毫米）。这两项均为钥匙加工公差。 | [同页右侧公差、齿底表及下半页弹子表](https://commercial.schlage.com/content/dam/allegion-us-2/web-files/schlage/technical-documents/Schlage_Primus_Service_Manual_108482.pdf#page=12) · [相邻齿差的含义](https://kc.allegion.com/kb/article/what-is-the-maximum-adjacent-cut-specification-or-macs) |
| 单位换算 | 1 英寸精确定义为 25.4 毫米。 | [NIST，SI Units – Length](https://www.nist.gov/pml/owm/si-units-length) |

## 从尺寸图到动画

- 以毫米为单位，芯轴是 X 轴，竖直向上是 Y 轴，芯顶在 Y = 6.35。第 d 档的齿底离钥匙背高 (0.335 − 0.015d) 英寸，下弹子长 (0.165 + 0.015d) 英寸，两者之和恒为芯径。上弹子长度按 0–3、4–6、7–9 三组分别取 0.235、0.200、0.165 英寸。
- 画面自选 2、8、3、7、4 五档。下弹子依次长 4.953、7.239、5.334、6.858、5.715 毫米。插到底后，五个下端的 Y 坐标依次为 1.397、−0.889、1.016、−0.508、0.635 毫米。加上各自的长度都是 6.35。一处改一档就会偏离 0.381 毫米。
- 牙齿用平底和两侧 40° 斜坡求交。圆头在每段上寻找相切点或端点，按不穿入齿面的最低高度移动。钥匙离开后，由孔底肩部托住弹子。按准静态接触计算，忽略惯性、回弹、摩擦和侧倾。弹簧跟随上端压缩，只改变圈距。
- 见 [model.ts](./model.ts)、[model.test.ts](./model.test.ts)。生成网格和运行时共用齿形及拨片轮廓。尺寸按毫米保留三位小数写入网格，计算接触使用未量化的曲线。

## 没有厂方尺寸的地方

- 没查到这套组合的孔径、孔位误差、筒芯配合和弹簧线径公差。模型自定孔径 3.02 毫米，单侧留 0.0495 毫米，壳与芯单侧留 0.07 毫米。五个孔同轴对正。没有给实物误差指定“几微米”的数值。
- 接缝判定采用自定 ±0.055 毫米，转动前归到中心。手拖吸附距离 0.71 档，首次越线会停住。松手后独立托住每一根是教学演示，实物弹簧会把失去支撑的弹子推下去。亮线只画出分界。
- 芯轴低于外筒中心 6.55 毫米。尖端圆角半径 0.50 毫米，下止点 Y = −2.34，弹簧座 Y = 19.96，线径 0.175 毫米，共 8 圈。钥匙厚 2.05 毫米，肩到尖端 26.32 毫米，拔出时尖端离端面 1.65 毫米。上述数值以及槽形、端部倒角、包浆、绒布厚度都是本模型的取值。
- 半剖时移去靠近镜头的半边壳与芯，保留完整弹子、弹簧和钥匙。桌上只画拨片、从动件和一小段锁舌导架。开场转 90°，第三幕停在 45°，以便看清两截怎样分离，从动件高度取其底面宽度内旋转后拨片轮廓的最高点，省略门内机构和锁舌回位弹簧。

## 资产和许可

锁具由 [scripts/lock/build.mjs](../../../../../scripts/lock/build.mjs) 生成。仓库根目录用 Node 24 执行 `node scripts/lock/build.mjs` 即可复现。使用仓内已有的 Three.js 和 meshoptimizer（均为 MIT）。桌面、台灯、铜屑、绒布、日出压印、材质噪声、环境反射和两种碰撞声均为本作程序生成。声音由 Web Audio 现场合成，音高、衰减和响度为拟音。没有使用第三方素材。代码、原创内容按仓库 [LICENSING.md](../../../../../LICENSING.md) 授权。
