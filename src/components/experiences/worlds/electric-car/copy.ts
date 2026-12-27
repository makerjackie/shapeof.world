import { chargeComplete, matchedCruise, type Part, type Stop, type Visit } from './tour'

export const WORDS:Record<Stop,readonly [string,string?]> = {
  car: ['踩下电门，电池里的能量怎样到达后轮？'],
  layers: ['从上往下是车壳、座舱和底盘。向下拖车壳，试着把它们装回去。'],
  frame: ['电池铺在两轴之间，电机紧挨后轴。点按圆点，看看各自的分工。'],
  pack: ['每组 9 颗，12 组串联。两根橙色高压线从电池包接到车尾的逆变器。','每颗电芯标称 3.7 V。9 颗串起来是 33.3 V，12 个模组串起来就是 399.6 V。'],
  inverter: ['电池送来直流电。逆变器快速开关，让三相电流的峰值依次错开三分之一个周期。','下坡时车速不变，后轮带动电机发电。逆变器把三相交流变成直流，送回电池。'],
  motor: ['铜线圈静止，合成的磁场却在转。转子上的磁铁跟着它走。','定子齿尖和旋转的钢环之间隔着一道气隙。磁场穿过它传递扭矩，图中气隙放大了 4 倍。'],
  rotor: ['沿轴拖出转子。哪一圈连着电线，哪一圈藏着磁铁？','铜绕组留在定子上。轴承支着转轴，红蓝两色标出转子磁极。'],
  gears: ['两级小齿轮各带动一个三倍大的齿轮。车轮转得慢，得到的扭矩更大。','拖动大齿轮，或用滑杆数圈。小齿轮转 9 圈，中间轴反转 3 圈，后轮转 1 圈。'],
  launch: ['向右推，试试给后轮更大的扭矩。金色的光沿着能量传递的方向移动。','电机推动车轮。车越快，克服空气阻力要用的功率也越大。'],
  grade: ['先记下平路的电池功率。把坡度调高，车会自动保持 60 km/h。','电机每分钟转的圈数没变。多出的功率，主要用来把车抬高。'],
  lift: ['轮子还在向前转。松开电门，看看能量会往哪儿走。','后轮反过来带动电机发电。绿色的光向电池流动，车也慢下来。'],
  brake: ['从 100 km/h 开始制动。电机接不下的那部分，交给摩擦制动。','电机和制动盘一起减速。换成满电，用当前踏板位置重试，比较有多少动能变成热。'],
  heat: ['增大坡度，看看电驱总成和电池的温度怎样变化。红管带走热量，蓝管送回冷却液。'],
  plug: ['把充电枪拖向车身接口。电量越过 80% 后，功率怎样变化？','电量超过 80% 后，充电功率逐渐降低。再充入相同的电量，需要的时间更长。'],
  front: ['左边看车速，中间看电池功率。调高巡航速度，留意两块屏幕怎样变化。'],
  rear: ['电池在平地板下。把前座往后拖，看看后排脚边少了多少空间。','前排和后排共用一段轴距。前座后移多少，后排就让出多少。'],
  cargo: ['电机在行李厢下方。从门槛向里推，放入一只 18 kg 的箱子。','三个箱子并排放下。带着这些行李再爬一次坡，比较电池功率。'],
  whole: ['从电芯到后轮，再从后轮回到电池。再开一圈，你会在哪儿松开电门？'],
}

export const NOTES:Record<Part,readonly [string,string,Stop]> = {
  shell: ['车身','车壳包围座舱。这里把它整体抬起，真实车身的承载结构与底盘连接在一起。','layers'],
  platform: ['底盘','两轴相距 2.90 米。电池布置在中间，车头留给散热器、转向机构和辅助电器。','frame'],
  pack: ['动力电池','108 × 3.7 V 得到标称 399.6 V。乘以 188 Ah，约为 75.1 kWh。实际端电压会随电量和电流变化。','pack'],
  inverter: ['逆变器','六组开关组成三座半桥，轮流把三根相线接到直流正极或负极。回收时，电能沿相反方向通过电控。','inverter'],
  motor: ['永磁同步电机','48 个槽安放绕组，转子有 4 对磁极。转子转一圈，电流走过 4 个周期。为看清间隙，示意气隙放大 4 倍。','motor'],
  gear: ['减速器与差速器','20 齿带动 60 齿，连续两次得到 9∶1。差速器再把扭矩分给两根半轴，图中是直线行驶。','gears'],
  wheel: ['车轮与制动盘','红色卡钳不随车轮转。刹车片夹住旋转的盘，把一部分动能变成热。','brake'],
  cooling: ['冷却回路','蓝色示意较冷的供液，橙红色示意较热的回液。泵和风扇会随负载、温度调整。','heat'],
  charge: ['直流快充','桩在车外把交流电变成直流电，绕过车载交流充电机。电池管理系统限制允许充入的电流。','plug'],
  cabin: ['座舱','这辆车的电机靠近后轴，不需要从前舱穿过座舱的长传动轴，后排中间可以铺平。','front'],
  front: ['驾驶席','车速由轮速计算。中控屏的千瓦数表示电池端的瞬时功率，正值放电，负值充电。','front'],
  rear: ['座椅滑轨','前排沿地板上的滑轨移动，滑动范围共 21 厘米。后排坐垫的位置不动。','rear'],
  cargo: ['行李厢','三只箱子的外尺寸各约 55 × 36 × 23 厘米。这里演示空间布局，未计算固定与碰撞。','cargo'],
}

export function description(s:Visit) {
  const id=s.id,note=WORDS[id]
  if(id==='inverter')return s.generator?note[1]!:note[0]
  if(id==='motor'&&!s.detail&&s.generator)return '转子仍向前转，电磁转矩却反过来阻碍它。下坡时，车轮带动电机发电。'
  if(id==='motor'||id==='pack'||id==='gears') return s.detail?note[1]!:note[0]
  if(id==='rotor') return s.open>.55?note[1]!:note[0]
  if(id==='rear') return s.slide<0?
    '前排和后排共用一段轴距。前座往前移多少，后排就多出多少空间。':
    s.slide>0?note[1]!:note[0]
  if(id==='cargo') return s.bags===3?note[1]!:s.bags>0?'向里推一只，往外拉一只。每只箱子都会改变试驾时的车重。':note[0]
  const c=s.car
  if(id==='grade') {
    if(s.cruise<0)return '现在由你控制车速。调高坡度，再试试要把电门推到哪里才能维持车速。'
    if(!matchedCruise(s))return '巡航正在把车速调回 60 km/h。等车速稳定下来，再比较两种坡度的功率。'
    return s.grade>0?note[1]!:note[0]
  }
  if(id==='plug') {
    if(chargeComplete(s))return s.limit===1?'电池已满，充电桩停止送电。再充一次，看看最后两成用了多久。':
      '已到充电上限。把上限调高，或重新充一次，比较前后两段的功率。'
    if(s.skin!==0)return '直流快充绕过驱动电机和逆变器，沿着充电口后的橙色线缆直达电池包。'
    if(!s.plugged)return note[0]
    if(s.lead<1)return '接头就位后，充电桩才开始送电。'
    return note[1]!
  }
  if((id==='launch'||id==='lift'||id==='brake')&&s.cruise<0) {
    if(s.pedal>0)return WORDS.launch[1]!
    if(c.speedKmh<.1)return id==='brake'?
      '车停稳了。换个起始电量，保持当前踏板位置，比较回收的电量和制动盘发热。':
      '车轮停了，电机也停止发电。把滑杆向右推，再试一次。'
    // Ask the model whether energy actually reaches the battery. A pedal
    // position alone can't tell us at low speed or high state of charge.
    if(c.regenKW<=.01) {
      if(c.soc>=.998)return '电池接近满电，回收受限。这时主要靠制动盘摩擦来减速。'
      if(c.frictionKW>.001)return c.speedKmh<11?
        '车轮转得慢了，电池不再收到回收的电能。制动盘靠摩擦把车停下。':
        '回收受到限制，制动盘靠摩擦补足制动力。'
      return '电机发出的电还不够车内设备使用，电池没有收到多余的能量。'
    }
    if(c.frictionKW>.001)return id==='brake'?WORDS.brake[1]!:
      '一部分动能回到电池，另一部分通过制动盘摩擦变成热。'
    if(id==='brake')return s.pedal===0?
      '松开电门，转动的车轮反过来带动电机发电。试着向左拖动，增加制动力。':
      '轻踩时，电机就能提供所需的减速力。再踩深一点，看看制动盘何时开始发热。'
    return WORDS.lift[1]!
  }
  return note[0]
}
