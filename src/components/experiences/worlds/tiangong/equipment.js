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
 spec('kitchen','太空厨房',1,3,'galley',17,'国博展品',
 '天和备有食品加热、冷藏和饮水设备。照片中间靠右的长方形部件标着「软式水箱」。',
 '第一课拍到通道两边都有厨房设备。这里将水箱和冷藏箱按展品组合，设备间距为估算。',{y:-.06}),
 spec('screens','监控屏组',-1,7,'layout',19,'国博展品',
 '成组显示屏便于集中查看不同系统的工作状态。神舟十二号进驻天和的画面中也能看见它们。',
 '造型参考展品和进驻画面。图表与读数均为虚构。',{also:20,y:.17}),
 spec('human','人系统研究机柜',1,8,'human',18,'国博展品',
 '天和的三台科学实验柜之一。展品的两列抽屉中，可找到医学样本制备和储存装置。',
 '第一课拍到柜旁的折叠桌。抽屉参考国博展品，柜内设备和桌面布置为示意。'),
 spec('levitate','无容器材料实验柜',1,5,'human',20,'实物参考',
 '让材料悬浮，减少容器壁对熔化、凝固过程的影响。',
 '封闭面板参考实物图。分解时露出早期方案中的实验平台，工位未核实。'),
 spec('sample','医学样本分析与高微重力实验柜',-1,8,'human',20,'文献确认',
 '它与人系统研究机柜、无容器材料实验柜一起构成天和的三台科学实验柜。',
 '上部参考手册与国博展品，下部参考手册。机柜位置与尺寸推定。',{short:'医学样本分析'}),
 spec('bundles','物资包',1,7,'layout',20,'在轨可见',
 '微重力下松开的物品会飘走。进驻时的画面里能看到成组固定的白色物资包。',
 '对照图切换到神十二进驻时的布置。方格板用途未确认，物资位置和数量随任务变化。',{x:.75,y:-.11})
]
const wt=[
 spec('bio','生物技术实验柜',1,0,'classWT',21,'实物参考',
 '问天可安装八台实验柜。生物技术实验柜支持细胞培养等研究。',
 '第三课中，生物技术柜与变重力柜相邻。论文图 1a、1b 图注存疑，按铭牌和手册辨认。'),
 spec('plant','生命生态实验柜',-1,0,'seeds',21,'实物参考',
 '2022 年 7 月，航天员给柜里的水稻和拟南芥种子注水，在太空中观察它们生长。',
 '论文图注与铭牌冲突。双窗按铭牌、央视画面与手册归入生命生态柜。工位推定。'),
 spec('centrifuge','变重力科学实验柜',1,1,'labs',21,'文献确认',
 '离心机旋转时可以提供不同的加速度，供研究人员比较重力条件对样品的影响。',
 '第三课拍到紫边柜门。漫游保留外罩，分解时按手册展示两台离心机，内部为示意。'),
 spec('glove','科学手套箱与低温存储柜',-1,1,'glove',16,'实物参考',
 '前窗两个手套口，左右侧窗各一个，两名航天员可以一起做实验。下部能低温保存样品。',
 '四个手套口有研制方说明。金色窗盖和手套口参考第三课，手套形状与箱内机构为示意。',{short:'科学手套箱'}),
 spec('bike','太空自行车',-1,4,'pedal',16,'在轨可见',
 '这台车没有座椅。双脚固定在踏板上，带动有摩擦阻力的飞轮，功量计记录做功。',
 '在轨画面可见蓝白护罩、脚踏和腰带。束带连接、踏板结构与柜位为示意。',{x:-.713,y:-.545,also:5}),
 spec('upright','纵向睡眠区',1,6.5,'classWT',21,'在轨可见',
 '问天有三个纵向睡眠区。第三课拍到打开的铺位里，蓝色睡袋旁有一扇圆形舷窗。',
 '房门与舷窗参考第三课。铺位组合、窗外景物和睡袋的形状为示意。',{x:.87,y:0}),
 spec('eva','出舱气闸',0,7.5,'classWT',11,'在轨可见',
 '航天员主要通过问天的气闸舱进出太空。它能在保持工作舱气压的同时独立泄压。',
 '这里从工作舱向里看，圆形通道和物资参考第三课，门框尺寸与后方空间为示意。对照图从舱外拍摄。',{x:0,y:.024,distance:2.37,also:16})
]
const mt=[
 spec('cold','超冷原子物理实验柜',0,1,'classMT',22,'区域确认',
 '在微重力下，研究人员能更长时间地观察超冷原子团的演化。',
 '航天员在第四课中指向舱顶。柜位按镜头推定，光路与接线未还原。',{short:'超冷原子',ceiling:true,y:.948}),
 spec('time','高精度时频实验柜',1,1.5,'timePair',22,'文献确认',
 '空间里的高精度时钟如何走时？这套设备用原子跃迁频率作为时间的参考。',
 '按第四课的镜头将两柜排在两相系统柜旁。软罩和外接管线可见，两柜的次序及内部结构为推演。',{short:'高精度时频',offset:.325}),
 spec('hot','高温材料科学实验柜',0,0,'hotMount',23,'区域确认',
 '把材料加热、熔化再凝固，观察微重力如何影响新材料的形成。',
 '第四课拍到航天员头顶的高温材料柜。舱顶位置有记录，外壳、炉体和走线为示意。',{short:'高温材料',ceiling:true,x:-.403,y:.921,offset:-.211}),
 spec('fluid','流体物理实验柜',0,2,'classMT',23,'位置推定',
 '重力影响变小，表面张力等因素就更显眼。科学家借此研究液体在空间中的流动。',
 '双拉手和管路参考力学所实物图。按第四课的镜头放在舱顶，工位和走线为推定。',{short:'流体物理',ceiling:true,y:.961}),
 spec('phases','两相系统实验柜',1,0,'classMT',23,'在轨可见',
 '液体变成气体，又从气体凝结成液体。研究这些过程，有助于在太空中管理热量。',
 '朝圆形入口看，左侧靠门处能看到两相系统柜。按授课画面画出接口和软管，不表示实际连接。',{short:'两相系统'}),
 spec('flame','燃烧科学实验柜',-1,0,'classMT',23,'在轨可见',
 '2023 年 2 月 16 日，梦天燃烧科学实验柜首次在轨点火，燃料是甲烷。',
 '朝圆形入口看，右侧靠门的白色柜面带有火焰图案。漫游显示合盖状态，单柜分解另示燃烧室。',{short:'燃烧科学'}),
 spec('service','在线维修装调操作柜',-1,1,'classMT',23,'在轨可见',
 '透明面板上有两个操作孔。航天员可戴手套隔着面板维修、装配实验设备。',
 '第四课里，维修柜紧挨着燃烧柜。两只圆盖与深色窗按画面复原，柜内工具和台面为示意。',{short:'维修装调'}),
 spec('resist','抗阻锻炼装置',1,3,'gym',22,'文献确认',
 '飞轮转起来就有了惯性。航天员可以利用这种阻力做划船、深蹲等练习。',
 '用飞轮和拉带说明原理。安装姿态、外壳、拉带外形未核实。',{x:.86,y:-.32}),
 spec('freight','货物气闸内舱门',-1,6.64,'classMT',23,'在轨可见',
 '载荷从这里送入货物气闸舱。关好内舱门、泄压、再开外舱门，机械臂在舱外接手。',
 '第四课中内门敞开，门板靠在左侧。对照图显示另一段资料里的关闭状态。门后只模拟可见区域。',{x:-.627,y:0,also:12,distance:1.11,short:'货物气闸'}),
 // Append to keep existing room/item links stable. Only the section of the deck is documented.
 spec('technology','航天基础试验机柜',0,.18,'technology',13,'区域确认',
 '靠近节点舱，航天员脚下也有机柜。里面装着可更换的试验单元，左下角的一台装置曾用温差发电。',
 '第四课可见地板盖板上的柜名。点选时展示剖视，朝向和抽屉排列为示意，参考论文图 17。',{x:0,y:-.971,short:'地板侧机柜'})
]
export const equipment=[th,wt,mt].map((row,room)=>row.map((s,i)=>{
 const x=s.x??s.side*(wallX(room,s.bay)-.15),z=bayZ(room,s.bay)
 return {...s,room,i,pin:[x,s.y??.046,z+(s.offset??0)],label:s.short??s.name}
}))
// An orbital general view cannot authenticate the individual equipment
// being studied. A source can confirm placement without showing the face.
const photos=new Set(['sleep','run','kitchen','screens','human','bundles','bike','freight','technology'])
export const photoRole=(s,kind)=>s.i>=0&&!photos.has(s.type)?'环境参考':kind
export const findEquipment=(room,type)=>equipment[room].find(s=>s.type===type)
export const rackAt=(room,side,bay)=>equipment[room].find(s=>s.side===side&&Math.abs(s.bay-bay)<=.5)
