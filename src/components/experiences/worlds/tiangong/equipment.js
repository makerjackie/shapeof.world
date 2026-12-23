// Reconstructed camera coordinates in metres, NOT survey measurements.
// One register drives labels, geometry, guided views and equipment evidence.
// The pictures are deliberately typed. A general view of a room does not
// authenticate any individual scientific rack in it.
export const roomLength=[10.8,8.64,8.64]
// Tianhe entry camera is in the large cylinder facing the living area,
// as in the published treadmill view. This is a scene coordinate only.
export const bayZ=(room,index)=>(room===0?-1:1)*(roomLength[room]*.5-(index+.5)*1.08)
export const wallX=(room,index)=>room===0&&index<5?.938:1.208
const spec=(type,name,side,bay,ref,album,proof,fact,limit,extra={})=>
 ({type,name,side,bay,ref,album,proof,fact,limit,...extra})
const th=[
 spec('sleep','横向睡眠区',1,1.5,'beds',3,'国博展品',
 '天和的三处睡眠区横向布置。航天员还可以透过睡眠区里的舷窗看太空。',
 '舷窗有官方记录。睡袋与窗框参考国博展品，铺位关系、尺寸与开闭状态为推演。',{x:.62,y:.44}),
 spec('run','太空跑台',0,2,'gym',4,'在轨可见',
 '脚落不到跑带上怎么办？腰间的弹性束缚带会把身体拉回跑台。',
 '跑带、扶手和束带可见。安装坐标、带长与配色简化。',{x:0,y:-.53,distance:1.81}),
 spec('kitchen','太空厨房',-1,3,'galley',17,'国博展品',
 '天和备有食品加热、冷藏和饮水设备。照片中间靠右的长方形部件标着「软式水箱」。',
 '水箱、储物包、冷藏箱参考展品。所在柜位与尺寸推定。',{y:-.06}),
 spec('screens','监控屏组',-1,5,'layout',19,'国博展品',
 '成组显示屏便于集中查看不同系统的工作状态。神舟十二号进驻天和的画面中也能看见它们。',
 '造型参考展品和进驻画面。图表与读数均为虚构。',{also:20,y:.17}),
 spec('human','人系统研究机柜',1,5,'human',18,'国博展品',
 '天和的三台科学实验柜之一。展品的两列抽屉中，可找到医学样本制备和储存装置。',
 '参考展品的门板和接口。柜位、门内设备及接线未核实。'),
 spec('levitate','无容器材料实验柜',1,6,'human',20,'实物参考',
 '让材料悬浮，减少容器壁对熔化、凝固过程的影响。',
 '封闭面板参考实物图。分解时露出早期方案中的实验平台，工位未核实。'),
 spec('sample','医学样本分析与高微重力实验柜',-1,7,'human',20,'文献确认',
 '它与人系统研究机柜、无容器材料实验柜一起构成天和的三台科学实验柜。',
 '上部参考手册与国博展品，下部参考手册。机柜位置与尺寸推定。',{short:'医学样本分析'}),
 spec('bundles','物资包',1,8,'layout',20,'在轨可见',
 '微重力下松开的物品会飘走。进驻时的画面里能看到成组固定的白色物资包。',
 '参考神十二进驻时的物资与多色方格板。方格的用途未确认，包的数量和绑法会变。',{x:.75,y:-.11})
]
const wt=[
 spec('bio','生物技术实验柜',-1,0,'labs',21,'实物参考',
 '问天可安装八台实验柜。生物技术实验柜支持细胞培养等研究。',
 '论文图 1a、1b 的图注与铭牌疑似对调。按铭牌和手册还原并列单元，柜位推定。'),
 spec('plant','生命生态实验柜',-1,1,'seeds',21,'实物参考',
 '2022 年 7 月，航天员给柜里的水稻和拟南芥种子注水，在太空中观察它们生长。',
 '论文图注与铭牌冲突。双窗按铭牌、央视画面与手册归入生命生态柜。工位推定。'),
 spec('centrifuge','变重力科学实验柜',1,1,'labs',21,'文献确认',
 '离心机旋转时可以提供不同的加速度，供研究人员比较重力条件对样品的影响。',
 '早期手册画有两台离心机。模型露出内部以便观察，外罩和工位推定。'),
 spec('glove','科学手套箱与低温存储柜',-1,3,'glove',16,'实物参考',
 '前窗两个手套口，左右侧窗各一个，两名航天员可以一起做实验。下部能低温保存样品。',
 '四个手套口有研制方说明。窗盖参考外观图，手套、箱内机构与实际工位未还原。',{short:'科学手套箱'}),
 spec('bike','太空自行车',1,4,'pedal',16,'在轨可见',
 '这台车没有座椅。双脚固定在踏板上，带动有摩擦阻力的飞轮，功量计记录做功。',
 '在轨画面可见蓝白护罩、脚踏和腰带。束带连接、踏板结构与柜位为示意。',{x:.713,y:-.545,also:5}),
 spec('upright','纵向睡眠区',1,6.5,'beds',21,'文献确认',
 '问天的三个纵向睡眠区加上天和的三间，能供两个乘组六个人同时休息。',
 '三间与朝向有记录。参考照片未拍全铺位，位置和开门方式推定。',{x:.87,y:0}),
 spec('eva','出舱气闸',0,7.5,'wt',11,'在轨可见',
 '航天员主要通过问天的气闸舱进出太空。它能在保持工作舱气压的同时独立泄压。',
 '图中右侧能看到舱外一侧。此处从工作舱看内门，门锁及窗形为示意。',{x:0,y:.024,distance:2.37,also:16})
]
const mt=[
 spec('cold','超冷原子物理实验柜',-1,0,'clock',22,'实物参考',
 '在微重力下，研究人员能更长时间地观察超冷原子团的演化。',
 '柜门参考实物图。分解视图参考早期方案，光路、工位及线缆为示意。',{short:'超冷原子'}),
 spec('time','高精度时频实验柜',1,.5,'clock',22,'文献确认',
 '空间里的高精度时钟如何走时？这套设备用原子跃迁频率作为时间的参考。',
 '早期图中两柜内部各异。这里相邻陈列，外形、次序和位置推定。',{short:'高精度时频'}),
 spec('hot','高温材料科学实验柜',-1,1,'science',23,'文献确认',
 '把材料加热、熔化再凝固，观察微重力如何影响新材料的形成。',
 '资料画面仅示舱内环境。炉体封装、面板和工位为示意。',{short:'高温材料'}),
 spec('fluid','流体物理实验柜',-1,3,'fluids',23,'实物参考',
 '重力影响变小，表面张力等因素就更显眼。科学家借此研究液体在空间中的流动。',
 '双拉手和下部管路参考力学所实物图。走线及舱内工位为示意。',{short:'流体物理'}),
 spec('phases','两相系统实验柜',1,3,'fluids',23,'实物参考',
 '液体变成气体，又从气体凝结成液体。研究这些过程，有助于在太空中管理热量。',
 '上部观察区和供液区参考力学所配图。接口、走线及工位为示意。',{short:'两相系统'}),
 spec('flame','燃烧科学实验柜',1,4,'flame',23,'实物参考',
 '2023 年 2 月 16 日，梦天燃烧科学实验柜首次在轨点火，燃料是甲烷。',
 '圆形燃烧室参考实物照中的开盖状态。实验在密闭装置内进行，外罩和工位未核实。',{short:'燃烧科学'}),
 spec('service','在线维修装调操作柜',-1,5,'science',23,'文献确认',
 '透明面板上有两个操作孔。航天员可戴手套隔着面板维修、装配实验设备。',
 '操作孔数量有文献依据。台面、工具、孔盖和工位为示意。',{short:'维修装调'}),
 spec('resist','抗阻锻炼装置',1,6,'gym',22,'文献确认',
 '飞轮转起来就有了惯性。航天员可以利用这种阻力做划船、深蹲等练习。',
 '用飞轮和拉带说明原理。安装姿态、外壳、拉带外形未核实。',{x:.86,y:-.32}),
 spec('freight','货物气闸内舱门',0,7.5,'port',23,'资料画面',
 '载荷从这里送入货物气闸舱。关好内舱门、泄压、再开外舱门，机械臂在舱外接手。',
 '近方形内门与圆窗有图可对。门框尺寸、锁紧机构及管线简化。',{x:0,y:0,also:12,distance:2.36,short:'货物气闸'}),
 // Append to keep existing room/item links stable. Only the section of the deck is documented.
 spec('technology','航天基础试验机柜',0,1,'technology',13,'区域确认',
 '靠近节点舱，航天员脚下也有机柜。里面装着可更换的试验单元，左下角的一台装置曾用温差发电。',
 '点选时显示柜面剖视。所在区域有记录，朝向、盖板和具体工位为示意。抽屉排列参考论文图 17。',{x:0,y:-.971,short:'地板侧机柜'})
]
export const equipment=[th,wt,mt].map((row,room)=>row.map((s,i)=>{
 const x=s.x??s.side*(wallX(room,s.bay)-.15),z=bayZ(room,s.bay)
 return {...s,room,i,pin:[x,s.y??.046,z],label:s.short??s.name}
}))
export const findEquipment=(room,type)=>equipment[room].find(s=>s.type===type)
export const rackAt=(room,side,bay)=>equipment[room].find(s=>s.side===side&&Math.abs(s.bay-bay)<=.5)
