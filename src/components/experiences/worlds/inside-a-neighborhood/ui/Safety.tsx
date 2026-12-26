import { Choice, Group, Points, Rows, Switch, type UI } from './common'
import { CH } from '../plan'
import { focusItem } from '../selection'

export function Safety(ui:UI){
  const {j,l:{t,on}}=ui
  const example=(smoke:boolean)=>{
    j.change('alarmSignal',smoke);j.change('heatedHead',!smoke)
    focusItem(j,smoke?'alarm':'sprinkler')
    j.panel='lab';j.touch()
  }
  const diagram=()=>{
    j.visit('site','tower');j.mask=CH.air;j.glass=true;j.panel='';j.touch()
  }
  return <>
    <Group label={t('对比两个独立的过程','Two independent processes')}>
      <Choice onClick={()=>example(true)}>{t('探测器收到烟信号','Smoke at detector')}</Choice>
      <Choice onClick={()=>example(false)}>{t('一只喷头局部受热','Heat at one sprinkler')}</Choice>
    </Group>
    <Rows rows={[[t('控制设备收到报警','Alarm received'),on(j.alarmOn)],
      [t('喷头出水','Water released'),on(j.spraying)]]}/>
    <Switch label={t('模拟感烟信号','Simulate smoke')} on={j.o.alarmSignal} toggle={()=>j.change('alarmSignal',!j.o.alarmSignal)}/>
    <Switch label={t('模拟喷头受热开启','Simulate local heat')} on={j.o.heatedHead} toggle={()=>j.change('heatedHead',!j.o.heatedHead)}/>
    <p>{t('感烟探测器沿专用线路报信。这个闭式喷头靠自身感温元件受热开启，旁边的喷头不跟着一起喷水。','A detector reports smoke over a dedicated line. Heat opens this individual closed sprinkler. Nearby sprinklers stay closed unless heated too.')}</p>
    <Group label={t('启动示例并追踪','Trigger and trace')}>
      <Choice onClick={()=>j.trace('report')}>{t('追踪信号','Follow the signal')}</Choice>
      <Choice onClick={()=>j.trace('fire')}>{t('追踪消防用水','Trace fire water')}</Choice>
      <Choice onClick={diagram}>{t('查看竖井','See the riser')}</Choice>
    </Group>
    <Points {...ui} list={['alarm','alarmPanel','fire','sprinkler']}/>
    <p>{t('假定消防管网已充水并有足够压力。关闭示例即恢复初始模型。这里只讲触发原理，不模拟真实火情或处置。','The example assumes adequate pressure and a water-filled fire main. Turning off a trial resets the model. This illustrates triggers only, with no real fire or response simulation.')}</p>
  </>
}
