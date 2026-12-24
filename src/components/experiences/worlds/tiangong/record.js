// One shared register for interactive references and the production notes.
import {manual,deckSource,hardwarePaper,lifeSource,imechSource,siaSource} from './rack-guide.js'
const cm='https://www.cmse.gov.cn/'
const repo='https://commons.wikimedia.org/wiki/File:'
export const original=cm+'dmt/tj/tkyxz/202311/t20231127_54721.html'
// Each stop is tied to text evidence as well as a separately qualified
// image. Hardware existence never proves its coordinates in orbit.
export const evidence={
 timePair:['中科院空间应用中心 · 梦天两台高精度时频实验柜','https://www.csu.cas.cn/gb/zyxw/202210/t20221031_6542086.html'],
 classTH:['央视 · 第一课，天和工作区与生活区（1:03:50 起）','https://tv.cctv.com/2021/12/10/VIDESmNNRPT2DT807b4tXDRY211210.shtml'],
 classWT:['央视 · 第三课，问天睡眠区和实验柜（1:03:08 起）','https://tv.cctv.com/2022/10/12/VIDE9cdQFtX33LBSr6TsBr5g221012.shtml'],
 classMT:['央视 · 第四课，梦天实验柜和货物气闸（50:20 起）','https://tv.cctv.com/2023/09/21/VIDEm4SCVhEgL8a4Rc6re5Gk230921.shtml'],
 hotMount:['教育部 · 航天员头顶的高温材料和超冷原子实验柜','https://www.moe.gov.cn/jyb_xwfb/s5147/202309/t20230922_1082029.html'],
 wtWindows:['国防部 · 问天三个独立睡眠区与舷窗','https://www.mod.gov.cn/gfbw/gfjy_index/zyhd/4916568.html'],
 technology:['中国载人航天 · 梦天地板侧的航天基础试验机柜与斯特林装置',deckSource],
 junction:['中国科学 · 天宫空间站，图 1 和 5。节点舱位置与两侧停泊口','https://dds.sciengine.com/cfs/files/pdfs/view/1674-7259/0E800D939FA94C6D9C1DCE3EA6D73701.pdf#page=3'],
 connections:['人民网 · 天和对接口、停泊口和出舱口的用途','https://finance.people.com.cn/n1/2018/1024/c1004-30358912.html'],
 layout:['天和的五个组成部分与六个功能区',cm+'xwzx/202604/t20260429_57436.html'],
 stage:['天和的两种柱段直径',cm+'xwzx/zhxw/201810/t20181023_22552.html'],
 beds:['国家航天局 · 两个舱的六处睡眠区','https://www.cnsa.gov.cn/n6758823/n6758844/n10508760/n10508830/c10490700/content.html'],
 gym:['中国载人航天 · 三舱锻炼器材与原理',cm+'xwzx/202408/t20240821_55714.html'],
 pedal:['中国青年报 · 太空自行车没有座椅','https://qnzs.youth.cn/tsxq/202306/t20230610_14575866.htm'],
 pedals:['科技日报 · 太空自行车的踏板与固定方式','https://www.ncsti.gov.cn/kjdt/ztbd/szslh/202309/t20230908_133241.html'],
 galley:['中国载人航天 · 就餐设备与三台科学机柜',cm+'fxrw/kjzthhxcrw/zhxw/202105/t20210507_47816.html'],
 food:['国家航天局 · 太空厨房','https://www.cnsa.gov.cn/n6758968/n6758973/c6811965/content.html'],
 human:['中国载人航天 · 天和三台科学机柜的名称',cm+'xwzx/202405/t20240521_55507.html'],
 wing:['中国载人航天 · 太阳翼的展开与对日定向',cm+'xwzx/202211/t20221107_51357.html'],
 wt:['中国载人航天 · 问天的八个机位与气闸舱',cm+'xwzx/202207/t20220729_50472.html'],
 labs:['中科院 · 问天四类科学实验设施','https://www.cas.cn/cm/202207/t20220725_4842822.shtml'],
 seeds:['中科院 · 问天的水稻和拟南芥','https://www.cas.cn/cm/202208/t20220830_4846018.shtml'],
 mt:['中国载人航天 · 梦天的配置与舱段关系',cm+'fxrw/mengtian/mtjj/202211/t20221106_51270.html'],
 slots:['人民日报海外版 · 梦天的机位和装载量','https://paper.people.com.cn/rmrbhwb/html/2022-11/03/content_25946811.htm'],
 science:['中科院 · 梦天七个方向、八台实验柜','https://www.cas.cn/cm/202211/t20221101_4853296.shtml'],
 clock:['中科院上海光机所 · 超冷原子与微波钟','https://siom.cas.cn/xwzx/tpxw/202210/t20221031_6542324.html'],
 fluids:['中科院力学所 · 两相系统与流体物理实验柜实物图',imechSource],
 glove:['中科院沈阳自动化所 · 科学手套箱正面与内部、四个手套口',siaSource],
 fronts:['顾逸东 · 《科技导报》2026 年图 1 与表 1。前两柜按铭牌辨认，图注存疑',hardwarePaper],
 culture:['中国数字科技馆 · 生命生态柜双窗与通用生物培养模块',lifeSource],
 flame:['中科院 · 梦天燃烧科学实验柜首次点火','https://www.cas.cn/sygz/202303/t20230302_4877323.shtml'],
 port:['中国载人航天 · 梦天舱门与载荷转移机构',cm+'xwzx/202211/t20221107_51364.html'],
 crew:['中国载人航天 · 神舟三舱职能',cm+'art/2015/9/9/art_944_20615.html'],
 cargo:['国家航天局 · 天舟六号的两舱构型','https://www.cnsa.gov.cn/n6758823/n6758838/c10013001/content.html']
}
export const sources=[
 ['绕飞与全景照片',[
  ['国家航天局 · 五圈改七圈、200 米保持点和飞船滚转','https://www.cnsa.gov.cn/n6758823/n6758838/c10426060/content.html'],
  ['中国载人航天 · 神舟十六号对接径向口',cm+'xwzx/202305/t20230530_53657.html'],
  ['中国载人航天 · 神舟十六号的对接锁与通道',cm+'fxrw/sz16/mtjj/202306/t20230607_53816.html'],
  ['中国载人航天 · 飞船与空间站的密封面',cm+'xwzx/202503/t20250314_56387.html'],
  ['中国载人航天 · 问天转位与侧向停泊',cm+'xwzx/202210/t20221010_50908.html'],
  ['神舟十六号撤离时间',cm+'xwzx/202310/t20231030_54544.html'],
  ['神舟十七号前向对接',cm+'xwzx/202310/t20231026_54527.html'],
  ['天舟六号后向对接',cm+'xwzx/202305/t20230511_53516.html']
 ]],
 ['建造与转位',[
  ['神十四与神十五 · 首次在轨会师',cm+'xwzx/202211/t20221130_51695.html'],
  ['国家航天局 · 中国载人航天工程立项与三步走','https://www.cnsa.gov.cn/n6758823/n6758838/c10004565/content.html'],
  ['神舟八号与天宫一号首次交会对接',cm+'kpjy/tgkt/tkamkp/202111/t20211101_49001.html'],
  ['天和核心舱发射',cm+'xwzx/202604/t20260429_57436.html'],
  ['问天实验舱前向对接',cm+'xwzx/202207/t20220725_50405.html'],
  ['中国载人航天 · 问天转位如何降低姿态风险',cm+'xwzx/202210/t20221010_50908.html'],
  ['梦天实验舱前向对接与平面转位',cm+'fxrw/mengtian/mtjj/202211/t20221106_51277.html'],
  ['三舱形成 T 字基本构型',cm+'xwzx/202211/t20221103_51224.html'],
  ['中国数字科技馆 · 转位机构的捕获与锁紧','https://www.cdstm.cn/subjects/csssieb/zgkjz/kjzdt/tw/art/2022/art_2bd5534127d44637841ad96b94c120dc.html']
 ]],
 ['舱体尺度、设备与在轨生活',[
  ['天和 · 舱段结构与尺度',cm+'ztbd/xwfbh/202106/t20210622_48281.html'],
  ...Object.values(evidence),
  ['国防科工局 · 三舱锻炼器材的配置','https://www.sastind.gov.cn/n10086205/n10086408/n10104265/c10498716/content.html'],
  ['中国载人航天 · 2021 年天和核心舱内的锻炼器材',cm+'kpjy/htzs/ftyx/202108/t20210808_48529.html'],
  ['中国载人航天 · 中国空间站科学实验资源手册（2019 年设计方案）',manual],
  ['梦天 · 舱长、实验设施与货物气闸',cm+'fxrw/mengtian/mtjj/202211/t20221106_51282.html'],
  ['问天 · 柔性太阳翼分两次展开',cm+'fxrw/wtfx/mtjj/202207/t20220729_50451.html'],
  ['上海交大 · 梦天实验舱的柔性太阳翼','https://news.sjtu.edu.cn/jdyw/20221104/175979.html'],
  ['新华网 · 天和与问天出舱口口径','https://www.news.cn/politics/2022-09/03/c_1128972626.htm'],
  ['中国载人航天 · 出舱口与环形扶手',cm+'xwzx/zhxw/202301/t20230103_52052.html'],
  ['国家航天局 · 梦天的尺寸与 37 个舱外工位','https://www.cnsa.gov.cn/n6758823/n6758838/c6841284/content.html'],
  ['中国科学 · 核心舱的柔性太阳电池翼与能源系统','https://doi.org/10.1360/SST-2021-0496'],
  ['中国空间站科学实验资源手册 · 图 6.1，问天舱外平台（2019 年设计方案）',manual+'#page=61'],
  ['中国空间站科学实验资源手册 · 图 6.2，梦天舱外平台（2019 年设计方案）',manual+'#page=62'],
  ['Lei 等 · 天舟货运飞船的构型和太阳翼，图 1 与第 7 页','https://doi.org/10.34133/space.0006'],
  ['中国航天科技集团 · 天舟六号的后锥段与推进舱','https://www.spacechina.com/n25/n2014789/n2414549/c3810686/content.html'],
  ['《2016 世界载人航天发展报告》· 神舟十一号的翼展',cm+'dmt/cbw/zrhtndbg/201802/W020200415605671759663.pdf#page=6'],
  ['央视网 · 神舟十六号绕飞的三张全景照','https://news.cctv.com/2023/11/28/ARTIPaNF0eAa0wlersdu4TiJ231128.shtml'],
  ['天宫之镜 · 机械臂臂长与太阳翼朝向',cm+'xwzx/202306/t20230608_53862.html'],
  ['《载人航天》· 机械臂关节与自由度',cm+'dmt/cbw/zrht/2022nian/2022dwq/202302/t20230224_52842.html'],
  ['空间站系统总指挥王翔 · 货物进出舱流程',cm+'hdjl/bszjhd/bjzl/202211/t20221107_51360.html'],
  ['青年报 · 梦天外舱门朝向地球','https://www.why.com.cn/wx/article/2022/11/02/16673460801394835622.html'],
  ['中国载人航天 · 天舟六号与运载能力',cm+'fxrw/tzlh/mtjj/202305/t20230510_53503.html']
 ]],
 ['实拍与文献配图',[
  ['中国新闻网 · 天和地面与发射回顾（静帧）',repo+'Review_the_wonderful_moments_of_Tianhe_core_cabin_mission_in_120_seconds.webm','CC BY 3.0'],
  ['Shujianyang · 中国国家博物馆天和模拟舱',repo+'Tianhe_core_module_mockup_interior_at_NMC_04.jpg','CC0'],
  ['CMSEO · 早期天宫后向照片',repo+'Rear_view_of_Tiangong_Space_Station.jpg','CC BY 4.0'],
  ['CMSEO · 聂海胜在轨锻炼',repo+'Exercise_on_Tiangong.jpg','CC BY 4.0'],
  ['CMSEO · 问天柔性太阳翼',repo+'Wentian_solar_array.jpg','CC BY 4.0'],
  ['CMSEO · 两个乘组首次在轨会师',repo+'First_gathering_on_Tiangong.jpg','CC BY 4.0'],
  ['Xiang Wang, Qiao Zhang & Wei Wang (2023) · Design and Application Prospect of China’s Tiangong Space Station · 图 1–5、8、10–14、17','https://doi.org/10.34133/space.0035','CC BY 4.0'],
  ['CMSEO · 问天舱内的工作与锻炼',repo+'Interior_of_Wentian.jpg','CC BY 4.0'],
  ['Shujianyang · 中国国家博物馆太空厨房展品',repo+'Tianhe_core_module_interior_at_NMC_03.jpg','CC0'],
  ['Shujianyang · 中国国家博物馆人系统研究机柜展品',repo+'Tianhe_core_module_interior_at_NMC_02.jpg','CC0'],
  ['Shujianyang · 中国国家博物馆天和显示屏展品',repo+'Tianhe_core_module_interior_at_NMC_01.jpg','CC0'],
  ['中国新闻网 · 神十二进驻天和',repo+'神舟十二号3名航天员顺利进驻天和核心舱1.png','CC BY 4.0'],
  ['中国新闻网 · 神十四进入问天',repo+'神舟十四号航天员乘组顺利进入问天实验舱2.png','CC BY 4.0'],
  ['中国新闻网 · 神十四进入梦天',repo+'“梦天、问天，天宫梦圆！”点赞祝贺神舟十四号航天员进入梦天舱！2.png','CC BY 4.0'],
  ['中国新闻网 · 梦天舱内资料画面',repo+'“梦天”来啦！除了实验柜还带了“划船机”1.png','CC BY 4.0']
 ]],
 ['地球影像与软件',[
  ['NASA Earth Observatory · Blue Marble Next Generation','https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/'],
  ['NASA Earth Observatory · 早期全球云图','https://assets.science.nasa.gov/content/dam/science/esd/eo/content-feature/bluemarble/images/cloud_combined_2048.jpg'],
  ['NASA JSC · 红海海岸影像 ISS064-E-6296','https://science.nasa.gov/earth/earth-observatory/red-sea-rainforests-148104/'],
  ['NASA Earth Observatory · Allison Nussbaum / VIIRS · 加那利群岛的云涡','https://science.nasa.gov/earth/earth-observatory/swirly-clouds-in-the-canaries-151216/'],
  ['Three.js · MIT','https://github.com/mrdoob/three.js/blob/dev/LICENSE']
 ]]
]
export const license={'CC0':'https://creativecommons.org/publicdomain/zero/1.0/','CC BY 4.0':'https://creativecommons.org/licenses/by/4.0/','CC BY 3.0':'https://creativecommons.org/licenses/by/3.0/'}
export function records(){
 const a=(name,url,cls='')=>'<a class="'+cls+'" target="_blank" rel="noopener noreferrer" href="'+url+'">'+name+' ↗</a>'
 return '<p>还原 2023 年 10 月 30 日神舟十六号撤离后的三舱两船。神舟十七号在前方，天舟六号在后方。多飞的两圈指绕地球飞行的圈次。</p>'+
 '<p>问天的 22 个标准载荷接口和梦天的 37 个舱外载荷安装工位见发射时的公开资料。图中按 2019 年方案示意接口分布，未画全梦天的工位。载荷转移机构的转向范围有记录，转轴、导轨、舱门滑动方向和各动作的时间为示意。</p>'+
 '<p>神舟十六号的公开资料记载了 12 把对接锁和直径约 80 厘米的通道。图中以此说明主动和被动两侧怎样接合。对接环外径、锁具、导向件和密封圈形状均为示意。实验舱转位后接在侧向停泊口，模型简化了两类接口的差别。</p>'+
 '<p>梦天的航天基础试验机柜位于靠近节点舱一端的地板侧。漫游时点选才显示柜面剖视。载荷单元的宽度、高度和深度取自 2019 年手册。柜体朝向、管线和盖板为示意。实物照与在轨装载可能不同。</p>'+
 '<p>天舟系列设计图标注的翼展为 14.919 米，每侧有三块半刚性翼板。天舟六号改动了货物舱后锥段和推进舱，模型沿用系列太阳翼尺寸。神舟十七号翼展按约 17 米绘制，参考神舟十一号数据和绕飞照片。两艘飞船的发动机及附件未逐件核实。</p>'+
 '<p>三舱的长度和最大直径取自公开资料。太阳翼的安装位置、机械臂姿态、天线、舱体标识和材质按照片估算。看不清的部件可能省略。建造历程只展示几个关键时刻，省略部分来访飞船和姿态机动。拆分间距、切面、轨迹、光照和摄影参数均为示意。</p><p>舱内汇集不同时期的记录。课堂视角参考 2021、2022、2023 年三次授课。点「看对照」可切换到进驻或资料画面中的装载示意。设备间距、线缆、物资和显微画面均为推演。标有「环境参考」的图片不能证明单台设备的外观。</p>'+
 '<p>天和、问天、梦天和节点舱的 360° 固定视点均为三维复原。静态表面的光照由 Blender 预计算，移动部件和反光由浏览器实时绘制。绕飞摄影使用国际空间站拍摄的红海图像作为合成背景，不能据此判断神舟十六号拍照时飞经的地点。</p>'+
 '<div id="archiveGrid" aria-label="实拍与构型图"></div>'+
 a('查看官方全景原图',original,'original')+sources.map(([name,items],i)=>
 '<h3>'+name+'</h3>'+(i===3?'<p>论文原图按屏幕比例显示，照片经缩放与标注。CMSEO 为中国载人航天工程办公室。后向照片早于本次绕飞。</p>':'')+
 '<ul>'+items.map(([title,url,cc])=>'<li>'+a(title,url)+(cc?' · '+a(cc,license[cc]):'')+'</li>').join('')+'</ul>').join('')+
 '<h3>声音</h3><p>互动配乐《两圈之后》由 Suno 生成，可用右上角的声音按钮开关。</p>'
}
