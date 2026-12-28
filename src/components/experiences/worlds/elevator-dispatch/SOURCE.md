# 电梯调度

三部电梯、八层楼、一个早高峰。画面里的每一部轿厢、每一个人都来自同一个离散事件模型（`model.ts`）。人物、到达时刻和去向是虚构的，电梯怎么动是按设计手册的数算的。

## 电梯的数

| 用在哪里 | 数值 | 出处 |
| --- | --- | --- |
| 额定速度、加速度、加加速度 | 1.6 m/s，0.6 m/s²，0.4 m/s³ | CIBSE Guide D 2020 草案附录 A2，转引自 Peters Research [1] |
| 开门、关门 | 1.8 s，2.9 s（1100 mm 中分门） | CIBSE Guide D 2015 表 7.1，转引自 [1] |
| 每人进出 | 1 s | [1]（目的楼层派梯可取 0.8 s，这里没有取，算得保守些） |
| 起动延迟 | 0.5 s | [1] |
| 一部最多 8 人 | 630 kg 轿厢 | 画面设定。工程上按八成载客估算 [1] |
| 开门后至少停 2 s | 教学设定 | |
| 层高 5 m（大堂）与 3.6 m | 教学设定 | |

由此算出：一楼直上八楼 21.3 s（含 0.5 s 起动延迟，页面写 21 秒）；多停一站，车里的人多花 11.6 s（页面写 12 秒）。

## 四种派法

- `nearest` 谁近派谁：Barney 的 suitability（就近）规则，见 Elevator Traffic Handbook，一般叫 group collective [3]。
- `total` 算好再派：把“派哪部去接”逐一试算，取所有人等待之和最小的一种。思路来自 ETD 算法的“总代价等于对其他人的耽误加上新来的人自己的时间” [2]。「派一次」那一步的局面也改编自 [2] 里“最近的车里有 8 个人”的例子，人数和楼层是重编的。
- `fair` 照顾久等的：等过 60 秒以后按平方加价。60 秒的门槛与平方罚分见美国专利 5388668 [5]。
- `ask` 先问几楼：目的楼层派梯。大堂出发的人按固定分区分到三部车（2 至 4 层、5 至 6 层、7 至 8 层）。早高峰限制每部车服务的楼层数是已有做法 [2]。先试过逐人贪心分配，人一多就垮，与 [3] 的提醒一致，所以改成固定分区。

## 页面上的比较

- 普通早晨：157 号，五分钟 75 人。换 160 个早晨平均，就近 66 秒、总数 46 秒、照顾久等 49 秒；等得最久的人平均 160、240、113 秒。统计从第 60 秒到第 480 秒到达的人，一直等到上车为止。重算用 `node tools/mornings.mts`。
- 「换你来管」：还是 157 号早晨，五分钟 90 人（可拖到 40 至 120），从第 480 秒看到第 840 秒。换派法时钟不停，画面换成“从一开始就这么派”的同一分钟，不是中途改规矩。第 660 秒大堂排队：就近 62 人、算好再派 27 人、照顾久等 27 人、先问几楼 20 人。
- 更忙的早晨：53 号，五分钟 110 人。60 个早晨平均，六分钟里 `ask` 比 `total` 多送约四分之一的人。
- 文献里的提升幅度差别很大。[3] 的例子里，普通群控五分钟运走约 14% 的人，目的楼层派梯约 17%；过载时也会反过来跌到约 10%。KONE 研究者给出的早高峰提升是 10% 到 120%（只见到摘要引用，没有读到全文）。[4] 提醒午饭时段目的楼层派梯的运力最低。

## 哪些是示意

- 剖面是编的楼，尺寸自洽。远处的城市、家具、天光都是美术。
- 画面快放 4 到 12 倍，走路的快慢没有跟着快放，所以人会提前动身。衣服变红只表示等得久，18 秒开始变，95 秒最红。
- 「派一次」里“全楼多花的时间”等于其他人晚到的秒数之和，加上她自己等的秒数。对照是同一分钟里她没有按电梯。

## 来源

1. Peters Research，Parameters for passenger lifts（2025 年 12 月 16 日更新）：https://elevate-desktop.freshdesk.com/support/solutions/articles/203000003225-pca
2. Smith、Peters，ETD Algorithm with Destination Dispatch and Booster Options，2002：https://download.peters-research.com/library/ETD_Algorithm_with_Destination_Dispatch_and_Booster_Options.pdf
3. Peters，The Application of Simulation to Traffic Design and Dispatcher Testing：https://download.peters-research.com/library/The_Application_of_Simulation_to_Traffic_Design_and_Dispatcher_Testing.pdf
4. CIBSE Lifts Group，Traffic Analysis and Simulation Open Forum，2007：https://download.peters-research.com/library/CIBSE_Traffic_Analysis_and_Simulation_Open_Forum_Report.pdf
5. US 5388668：https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5388668

## 素材

- 人物模型与动作：Microsoft Rocketbox Avatar Library，© 2020 Microsoft，MIT 许可，https://github.com/microsoft/Microsoft-Rocketbox 。取 12 个人物和站、走、坐、看手机等 8 组动作，减到 1500 和 520 个三角形，贴图换成顶点颜色。许可全文见下。
- 楼体：自制（`tools/building.py`），光照用 Blender Cycles 烘焙（`tools/bake.py`）。
- 音效：`sound.ts` 实时合成，没有采样。

> MIT License. Copyright (c) 2020 Microsoft.
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
