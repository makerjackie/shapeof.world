// Page numbers include the cover and contents. The 2019 handbook describes
// design concepts at the time of publication, not as-flown floor plans.
export const manual='https://www.cmse.gov.cn/gfgg/201904/P020200225328481496691.pdf'
function model(page,figure,upper,lower,description){
 return {page,figure:'5.'+figure,url:manual+'#page='+page,upper,lower,description}
}
export const deckSource='https://www.cmse.gov.cn/xwzx/202304/t20230403_53217.html'
export const guide={
 technology:model(46,13,'基础型单元 · 高 160 毫米','两倍型单元 · 高 331 毫米','每个单元宽 440 毫米、深 600 毫米。拉出一高一矮两只抽屉，看看它们各占几格。手册还列有 502 毫米高的三倍型，实物照中未辨认出这种单元。'),
 human:model(19,1,'医学样本与信息管理','运动与视功能测量','展品与手册均采用两列布局。手册还画有展开的工作台和外接屏。这里以柜门合拢时的展品为主要参考。'),
 levitate:model(39,10,'无容器实验平台','真空加压与控制模块','电场可把样品托在实验区中央。上部圆形实验平台与下部模块的组合参考手册，省略内部电极。'),
 sample:model(51,15,'样本处理与离心机','悬浮实验台','柜子上部处理医学样本，下部的悬浮实验台减小振动干扰。两项功能装在同一台柜内。'),
 plant:model(23,3,'通用生物培养模块','小型培养与检测模块','双窗参考手册。论文图 1a、1b 图注与铭牌存疑，按铭牌与央视画面识别。绿色植株仅说明用途。'),
 bio:model(26,4,'细胞组织实验模块','检测和结晶等模块','上部是一组并列单元。论文图 1a、1b 图注与铭牌存疑。外观按铭牌和手册识别。'),
 centrifuge:model(53,16,'离心机与监控系统','离心机下部与支撑','一台机柜内有左右两台离心机。手册从侧面展示两侧的转动结构，这里移去外罩看轮廓。'),
 glove:model(48,14,'科学手套箱','低温存储装置','前窗有两个手套口，左右侧窗各一个。拖动旋转能看到侧面。下部可以低温保存样品。'),
 cold:model(42,11,'物理子系统','激光与控制单元','顶部开放区域用模型概括物理子系统。下方激光与控制单元分层布置。未还原光路。'),
 time:model(44,12,'时频实验单元','时钟和配套模块','图中两台柜共同工作。以一台带机架的柜体解释功能分层，另一台的结构见原图。'),
 hot:model(37,8,'样品管理与控制','高温炉与观测模块','手册示意图的左下是圆柱形高温炉，右侧为观测区域。此处展示打开外盖后的轮廓。'),
 fluid:model(29,5,'流体动力学实验区域','复杂流体与配套单元','舱内柜门参考力学所实物图。打开面板后，按手册示意上、下两个实验区域。内部单元会随任务更换。'),
 phases:model(32,6,'光学观测和实验区域','气体管理与供液模块','上方的观察区域与下方的模块分区可以在力学所实物图中核对。具体管线和操作件经过简化。'),
 flame:model(34,7,'气体与排气处理单元','燃烧室与光学平台','手册示意图中有明显的圆形燃烧室和周围的光学平台。模型移去外罩，简化传感器与连接件。'),
 service:model(56,19,'多功能操作箱','移动维修平台与诊断仪','前面板有两个操作孔。可移动的平台位于操作箱下方。操作孔数量也有中科院访谈佐证。')
}

// Figure 1a and 1b have a label conflict. Preserve the primary evidence,
// the disagreement and the attribution rule wherever the drawing appears.
export const hardwarePaper='https://csu.cas.cn/gb/zyxw/202609/P020260908367663175104.pdf#page=4'
export const lifeSource='https://www.cdstm.cn/subjects/csssieb/tdhd/tdlx/art/2025/art_c5e90f29649841d2bd06ee115e90d207.html'
export const siaSource='https://sia.cas.cn/xwzx/kydt/202207/t20220725_6493257.html'
export const imechSource='https://imech.cas.cn/picnews/202302/t20230227_6684600.html'
function casing(part,description){
 return {url:hardwarePaper,label:'图 1'+part+' · 机柜实物',description,alternate:true}
}
export const photographed={
 technology:{url:deckSource,label:'工程办 · 安装区域与用途',description:'看两列抽屉的高度和成对的把手。左下角标有斯特林热电转换试验装置。图中排列只代表这个实物样例。'},
 bio:casing('a','按柜顶铭牌和手册识别。有多列单元与管线。2026 年论文图 1a、1b 的图注与铭牌疑似对调。'),
 plant:casing('b','双窗对应通用生物培养模块。论文图注与铭牌冲突，按铭牌、手册和央视画面归入生命生态柜。'),
 fluid:casing('c','面板中间有两只横向拉手，管线集中在下部。以力学所和论文两处实物照共同核对。'),
 levitate:casing('d','封闭的实验平台在上方，管线从两侧绕过。分解图移去外盖，以便看清平台的示意轮廓。'),
 flame:casing('e','照片能看到大圆舱、横向把手与顶部瓶状部件。这里参照开盖展示的模样，实际运行时外观可能不同。'),
 cold:casing('f','上部白色面板分成上下两扇，下方露出一组连接线。分解图里没有还原实际光路。'),
 phases:{url:imechSource,label:'力学所 · 实物图',description:'实物照上部可看到光学观测区，下部有气体管理和供液模块。管路与连接件经过简化。'},
 glove:{url:siaSource,label:'沈阳自动化所 · 结构',description:'研制单位说明，前窗有两个手套口，左右侧窗各一个。转到斜后方，可以看到侧窗上的操作口。'}
}
