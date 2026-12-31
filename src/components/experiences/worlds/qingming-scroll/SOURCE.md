# 走进清明上河图

## 依据

- 原画：张择端《清明上河图》，北宋，绢本设色，24.8 × 528.7 厘米，故宫博物院藏（https://www.dpm.org.cn/collection/paint/228226.html）。各处的先后、桥、船、店铺、招牌和人物动作都对着高清扫描做。
- 《东京梦华录》卷一、卷二（https://zh.wikisource.org/wiki/東京夢華錄）：虹桥“其桥无柱，皆以巨木虚架”；汴河运粮；扛两石布袋的“袋家”；彩楼欢门；正店七十二户；州桥夜市“直至三更”；茶坊五更点灯；赶猪“每群万数”。
- 桥的结构：刘妍《编木拱桥：技术与社会史》第 18 章（https://m.iwriter.qq.com/read/1041787991/18）。两组拱骨交织，单独一组都不稳；唐寰澄 1958 年、1998 年的复原。
- 桥的尺寸：跨 18.5 米、宽 9 米、拱高 4.5 米，取自结构研究里的估算（https://www.jstage.jst.go.jp/article/journalofjsce/2/1/2_54/_pdf）。也有估成跨约 20 米、宽 8 米的。21 道拱骨、直径和绑法是常见复原做法。桥面坡度照原画，贴着拱走，桥两头落地处离桥心约 15 米。
- 桥上的细节对着扫描逐处看：横梁头的兽面板、栏板和斜撑、栏外一条窄边、浅色长板和铁锔、四根立杆和顶上的鸟、桥下纤道；骑马的人、拉缰绳的马夫、伸臂拦人的、上桥的轿子、趴在栏杆上看船的、翻到栏外的、放绳子的；桥头的席棚、大伞、绳子草鞋、刀剪、饮子、衣服布匹。放绳子的人站在栏外，戴草帽，手里挽着一圈绳子，照原画。兽面在原画上只有指甲大，细部花纹是照同时期的样子补的。
- 争议（季节、“清明”的意思、人数、守军、卷尾、桥名）：https://zh.wikipedia.org/wiki/清明上河圖 ，http://art.people.com.cn/n/2013/0305/c226026-20683167.html 。界面卡片上逐条标了“原画可见”“推测”“有争议”。

## 第三方素材

| 文件 | 来源 | 许可 |
| --- | --- | --- |
| `scroll/*.webp` | 从 [Wikimedia Commons 全卷扫描](https://commons.wikimedia.org/wiki/File:Alongtheriver_QingMing.jpg) 截取并缩小，脚本 `scripts/qingming-scroll/crops.sh` | 公有领域 |
| `signs.webp` | 招牌文字，脚本 `scripts/qingming-scroll/signs.mjs` 排版生成；字体 [LXGW WenKai TC](https://github.com/lxgw/LxgwWenkaiTC)，只含渲染出的像素 | SIL OFL 1.1 |
| `public/assets/qingming-scroll/v2/` 里人物的头和手脚（`people.bin`） | [MakeHuman](https://github.com/makehumancommunity/makehuman) 的基础人体、形变目标和骨架数据（`makehuman/data/3dobjs`、`targets`、`rigs`），没有用它的程序代码 | [CC0 1.0](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md)（素材部分） |

扫描件的 Commons 页面只写了来自百度贴吧，没查到最初是谁扫的。

`v2/` 共 4 个文件，约 1.8 MB，不进 Git，放在素材服务器。`v1/` 是上一版，留在服务器上不动：

- `people.bin`：16 个头、10 套衣服、幞头斗笠等帽子和胡子，各有三档精细度。五官按张择端和宋画人物调整，眉眼、皱纹、胡茬由脚本画成 `faces.webp`。衣服是自己写的布料计算垂出来的，衣纹画在 `cloth.webp`。
- `beasts.bin`：马、驴、骡、牛、骆驼、猪、狗，由脚本按骨骼和肌肉截面做成，没有用外部模型。骆驼颈下、头顶和前腿的长毛照原画补。
- 制作脚本在 `scripts/qingming-scroll/people/`，做法见那里的 `README.md`。

桥、房屋、船、摊子、货物、树和水都由代码生成，没有用外部模型或贴图。

## 声音

`sounds/*.mp3` 都是 AI 生成的（2026-12-23），不是实地录音，说的是今天的普通话，不是当时汴京话的口音。单声道，合计约 1.2 MB，走近了才下载。水声、河岸人群与划桨声由 OpenAI Sound 生成，取代合成河水和 `crowd.mp3`。谁在哪里、几点钟喊，写在 `voices.ts`。

| 文件 | 生成工具 | 许可 |
| --- | --- | --- |
| alarm、bones、bravo、cakes、crowd、dawn、drinks、flowers、haul、look、order、running、scissors、watch、welcome | 即梦 Seed Audio 1.5 | 不随本仓的内容许可再授权 |
| festival、noodles、roses、steady、tale、tea、way | [Qwen3-TTS 12Hz 1.7B VoiceDesign](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign)（mlx-community 的 8bit 版），在本机运行，按文字描述设计的嗓音，没有模仿真人 | 模型 Apache-2.0，可商用 |

叫卖和《东京梦华录》的关系，原句核对自维基文库（https://zh.wikisource.org/wiki/東京夢華錄 ，卷三、四、五、七）：

| 声音 | 依据 |
| --- | --- |
| bones 饶骨头 | 卷三“如瓠羹店门首坐一小儿，叫饶骨头，间有灌肺及炒肺”。查过的几卷里，唯一记下原话的叫卖 |
| dawn 敲铁牌 | 卷三“每日交五更，诸寺院行者打铁牌子或木鱼循门报晓”。鸡叫是补的 |
| tea 卖茶 | 卷三“至三更方有提瓶卖茶者”。词是今人写的 |
| noodles、order 报菜 | 卷四“行菜得之，近局次立，从头唱念，报与局内”；“生软羊面、桐皮面”是书里的菜名。羊羹、热酒的点法和数目是今人写的 |
| tale 说三分 | 卷五“霍四究，说《三分》”。词是今人写的，听众叫好也是补的 |
| festival 麦糕、乳饼 | 卷七“节日坊市卖稠饧、麦糕、乳酪、乳饼之类”。词是今人写的 |
| flowers、roses 卖花 | 卷七“牡丹芍药，棣棠木香，种种上市，卖花者以马头竹篮铺排，歌叫之声，清奇可听”。词和调子是今人写的 |
| cakes 炊饼 | 炊饼见卷七，叫法是今人写的 |
| drinks 香饮子 | 名字取自原画的招牌，叫法是今人写的 |
| scissors、welcome、way、alarm、steady、haul、watch、look、running、crowd | 今人补的，没有查到原文依据 |

## 示意部分

- 各处之间的距离大幅缩短，只保留先后顺序和方位。后排的房子是填充的。
- 人数比原画少，女人的比例比原画高（原画约二十人）。衣服颜色比原画鲜明。
- 桥的绑绳和钉子做了简化；松手试验是用真实比例做的二维约束模拟，用来判断“站得住还是塌”，不能当工程计算。桥顶下弯的毫米数只算木头的弹性，按每人 65 公斤、木材弹性模量 10 GPa 估算，没有计绑绳松动。
- 原画没有影子、倒影、朝霞、晚霞和夜景。夜里的灯依据《东京梦华录》补。桥头杆顶的鸟、方箱招牌的用途学界有不同看法。
- 城门墩子在原画里是密密的斜线，这里当成斜砌的砖来画，是推测。两边土坡上的树和草照原画，雨水冲出的沟是补的。
- 声音是示意，不能当作北宋街头的录音或复原。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `qingming-scroll`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
