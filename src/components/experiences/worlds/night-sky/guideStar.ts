import { Body, C_AUDAY, Constellation, KM_PER_AU, MoonPhase } from 'astronomy-engine'
import { DAY, historical } from './calendar'
import type { Target } from './targets'
import names from './art/star-names.json'
import distances from './art/distances.bin?url'

// Traditional identifiers checked against the bright-star concordance.
// Individual HIP components share an asterism number in some visual pairs.
// prettier-ignore
export const traditional:Record<number,string>={
  32349:'天狼星',30438:'老人星',69673:'大角',71683:'南门二 A',71681:'南门二 B',91262:'织女一',
  24608:'五车二',24436:'参宿七',37279:'南河三',7588:'水委一',27989:'参宿四',68702:'马腹一',
  97649:'河鼓二',60718:'十字架二',21421:'毕宿五',65474:'角宿一',80763:'心宿二（大火）',
  37826:'北河三',113368:'北落师门',62434:'十字架三',102098:'天津四',49669:'轩辕十四',
  33579:'弧矢七',36850:'北河二',61084:'十字架一',85927:'尾宿八',25336:'参宿五',25428:'五车五',
  45238:'南船五',26311:'参宿二',109268:'鹤一',26727:'参宿一',39953:'天社一',62956:'玉衡',
  15863:'天船三',90185:'箕宿三',54061:'天枢',34444:'弧矢一',67301:'摇光',41037:'海石一',
  86228:'尾宿五',28360:'五车三',82273:'三角形三',31681:'井宿三',100751:'孔雀十一',
  11767:'勾陈一（北极星）',30324:'军市一',46390:'星宿一',9884:'娄宿三',50583:'轩辕十二',
  3419:'土司空',92855:'斗宿四',68933:'库楼三',677:'壁宿二',5447:'奎宿九',27366:'参宿六',
  72607:'北极二',112122:'鹤二',86032:'候',14576:'大陵五',9640:'天大将军一',57632:'五帝座一',
  4427:'策',61932:'库楼七',39429:'弧矢增二十二',45556:'海石二',76267:'贯索四',44816:'天记',
  65378:'开阳',100453:'天津一',3179:'王良四',87833:'天棓四',25930:'参宿三',746:'王良一',
  78401:'房宿三',82396:'尾宿二',71860:'骑官十',53910:'天璇',72105:'梗河一',107315:'危宿三',
  86670:'尾宿七',2081:'火鸟六',58001:'天玑',84012:'天市左垣十一',113881:'室宿二',
  35904:'弧矢二',105199:'天钩五',102488:'天津九',113963:'室宿一',81377:'天市右垣十一',
  54872:'太微右垣五',78820:'房宿四',59803:'轸宿一',74785:'氐宿四',77070:'天市右垣七',
  8903:'娄宿一',26634:'丈人一',61359:'轸宿四',67927:'右摄提一',73273:'骑官四',23015:'五车一',
  81266:'心宿三',1067:'壁宿一',80112:'心宿一',60965:'轸宿三',59316:'轸宿二',59774:'天权',
  66249:'角宿二',68756:'右枢',36188:'南河二',46146:'轩辕七',46750:'轩辕八',47908:'轩辕九',
  48455:'轩辕十',46771:'轩辕十一',47508:'轩辕十五',57757:'太微右垣一',54879:'太微右垣四',
  72622:'氐宿一',76333:'氐宿三',88635:'箕宿一',89931:'箕宿二',100345:'牛宿一',100064:'牛宿二',
  106278:'虚宿一',104987:'虚宿二',109074:'危宿一',109427:'危宿二',1562:'天仓一',5364:'天仓二',
  8832:'娄宿二',20889:'毕宿一',20205:'毕宿四',60129:'太微左垣一',61941:'太微左垣二',
  63090:'太微左垣三',63608:'太微左垣四',64241:'太微左垣五',79593:'天市右垣九',79882:'天市右垣十',
  42913:'天社三',45941:'天社五',71352:'库楼二',68002:'库楼一',59196:'马尾三',52727:'海山增二',
  14135:'天囷一',25985:'厕一',6686:'阁道三',85696:'尾宿九',97278:'河鼓三',80331:'紫微左垣三',
  26241:'伐三',86742:'宗正一',23875:'玉井三',80816:'天市右垣一',84345:'帝座',85670:'天棓三',
  25606:'厕二',81693:'天纪二',90496:'斗宿二',18246:'卷舌四',85792:'杵二',107556:'垒壁阵四',
  30343:'井宿一',13847:'天园六',94141:'建三',63125:'常陈一',112158:'离宫四',18543:'天苑一',
  75097:'北极一',108085:'败臼一',23416:'柱一',71075:'招摇',95947:'辇道增七',32246:'井宿五',
  50801:'中台二',94376:'天厨一',27628:'子二',44127:'上台一',84379:'天市左垣一',83895:'紫微左垣四',
  23767:'柱三',22449:'参旗六',106032:'上卫增一',73714:'折威七',93194:'渐台三',113136:'羽林军二十六',
  75458:'紫微左垣一',14354:'大陵六',38170:'弧矢增十七',8886:'阁道二',25281:'参宿增三',
  32362:'井宿四',41704:'内阶一',95501:'右旗三',26207:'觜宿一',112029:'雷电一',8796:'娄宿增六',
  93805:'天弁七',50372:'中台一',3821:'王良三',12706:'天囷八',55219:'下台一',73555:'七公增五',
  35550:'天樽二',92420:'渐台二',82729:'尾宿三',106985:'垒壁阵三',98036:'河鼓一',20455:'毕宿三',
  102618:'女宿一',110395:'坟墓二',42402:'柳宿二',
  69427:'亢宿一',69701:'亢宿二',70755:'亢宿三',69974:'亢宿四',74392:'氐宿二',78265:'房宿一',78104:'房宿二',
  82514:'尾宿一',84143:'尾宿四',87073:'尾宿六',89642:'箕宿四',91919:'织女二',91971:'织女三',97165:'天津二',
  99639:'天津三',103413:'天津五',104887:'天津六',105138:'天津七',104732:'天津八',17499:'昴宿一',17531:'昴宿二',
  17579:'昴宿三',17573:'昴宿四',17608:'昴宿五',17702:'昴宿六',17847:'昴宿七',20648:'毕宿二',20885:'毕宿六',
  20713:'毕宿七',18724:'毕宿八',26176:'觜宿二',26366:'觜宿三',30883:'井宿二',32921:'井宿六',34088:'井宿七',
  35350:'井宿八',
}

// A star without a verified traditional name can still be identified by
// the IAU region containing its catalogued position and a catalogue ID.
// prettier-ignore
const regions:Record<string,string>={
  And:'仙女',Ant:'唧筒',Aps:'天燕',Aqr:'宝瓶',Aql:'天鹰',Ara:'天坛',Ari:'白羊',Aur:'御夫',
  Boo:'牧夫',Cae:'雕具',Cam:'鹿豹',Cnc:'巨蟹',CVn:'猎犬',CMa:'大犬',CMi:'小犬',Cap:'摩羯',
  Car:'船底',Cas:'仙后',Cen:'半人马',Cep:'仙王',Cet:'鲸鱼',Cha:'蝘蜓',Cir:'圆规',Col:'天鸽',
  Com:'后发',CrA:'南冕',CrB:'北冕',Crv:'乌鸦',Crt:'巨爵',Cru:'南十字',Cyg:'天鹅',Del:'海豚',
  Dor:'剑鱼',Dra:'天龙',Equ:'小马',Eri:'波江',For:'天炉',Gem:'双子',Gru:'天鹤',Her:'武仙',
  Hor:'时钟',Hya:'长蛇',Hyi:'水蛇',Ind:'印第安',Lac:'蝎虎',Leo:'狮子',LMi:'小狮',Lep:'天兔',
  Lib:'天秤',Lup:'豺狼',Lyn:'天猫',Lyr:'天琴',Men:'山案',Mic:'显微镜',Mon:'麒麟',Mus:'苍蝇',
  Nor:'矩尺',Oct:'南极',Oph:'蛇夫',Ori:'猎户',Pav:'孔雀',Peg:'飞马',Per:'英仙',Phe:'凤凰',
  Pic:'绘架',Psc:'双鱼',PsA:'南鱼',Pup:'船尾',Pyx:'罗盘',Ret:'网罟',Sge:'天箭',Sgr:'人马',
  Sco:'天蝎',Scl:'玉夫',Sct:'盾牌',Ser:'巨蛇',Sex:'六分仪',Tau:'金牛',Tel:'望远镜',Tri:'三角',
  TrA:'南三角',Tuc:'杜鹃',UMa:'大熊',UMi:'小熊',Vel:'船帆',Vir:'室女',Vol:'飞鱼',Vul:'狐狸',
}
const figures: Record<string, string> = {
  Sun: '太阳',
  Moon: '月亮',
  Mercury: '水星',
  Venus: '金星',
  Mars: '火星',
  Jupiter: '木星',
  Saturn: '土星',
}
// prettier-ignore
const periods=[
  [-205,8,'西汉','Western Han'],[25,220,'东汉','Eastern Han'],[581,618,'隋朝','Sui'],
  [618,907,'唐朝','Tang'],[960,1127,'北宋','Northern Song'],[1127,1279,'南宋','Southern Song'],
  [1279,1368,'元朝','Yuan'],[1368,1644,'明朝','Ming'],[1644,1911,'清朝','Qing'],
] as const
const nameTable = names as Record<string, string>
let catalogue: Promise<DataView> | undefined
export function readDistances() {
  return (catalogue ??= fetch(distances).then(async response => {
    if (!response.ok) throw Error('Astrometric measurements unavailable')
    const bytes = await response.arrayBuffer()
    if (bytes.byteLength !== 19054 * 8) throw Error('Invalid astrometry')
    return new DataView(bytes)
  }))
}
export function physicalRecord(view: DataView, index: number) {
  const i = index * 8
  const u24 = (p: number) => view.getUint16(p, true) + 65536 * view.getUint8(p + 2)
  return { parallax: u24(i) / 100, sigma: view.getUint16(i + 3, true) / 100, hd: u24(i + 5) }
}
type Language = { en: boolean; tx: (value: string) => string }
export function lightTravel(parallax: number, sigma: number, ms: number, { en, tx }: Language) {
  const uncertainty = sigma / parallax
  if (parallax <= 0 || sigma <= 0 || uncertainty >= 0.5)
    return {
      distance: tx('距离不确定'),
      story: tx('视差误差太大，算不准这束光出发的年份。'),
    }
  const ly = 3261.56 / parallax
  const n = (d: number) => (d < 100 ? String(Number(d.toFixed(1))) : String(Math.round(d)))
  const departure = (d: number) => new Date(ms - d * 365.25 * DAY).getUTCFullYear()
  const early = departure(ly / (1 - uncertainty)),
    late = departure(ly / (1 + uncertainty))
  const epoch = (y: number) =>
    en ? historical(y) + (y <= 0 ? ' BCE' : ' CE') : (y <= 0 ? '公元前 ' : '公元 ') + historical(y) + ' 年'
  if (uncertainty > 0.2) {
    const range = n(ly / (1 + uncertainty)) + '–' + n(ly / (1 - uncertainty))
    return {
      distance: tx('大约 {range} 光年').replace('{range}', range),
      story: tx('这束光大约在{start}到{end}之间出发。').replace('{start}', epoch(early)).replace('{end}', epoch(late)),
    }
  }
  const era = periods.find(([start, end]) => early > start && late < end)
  const year = departure(ly)
  const date = epoch(year)
  return {
    distance: tx('约 {distance} 光年').replace('{distance}', n(ly)),
    story: (era
      ? tx('这束光出发时是{era}，{year}前后。').replace('{era}', en ? era[3] : era[2])
      : tx('这束光大约在{year}出发。')
    ).replace('{year}', date),
  }
}
const phaseZh = ['新月', '娥眉月', '上弦月', '盈凸月', '满月', '亏凸月', '下弦月', '残月']
export function describe(t: Target, data: DataView | undefined, ms: number, lang: Language) {
  const { en, tx } = lang
  if ('star' in t) {
    const { hip } = t.star
    const measured = data ? physicalRecord(data, t.index) : undefined
    const hipId = 'HIP ' + hip
    const other = nameTable[hip] || (measured?.hd ? 'HD ' + measured.hd : hipId)
    const zh = traditional[hip]
    const area = zh ? undefined : Constellation(t.star.ra / 15, t.star.dec)
    const descriptor = area ? (en ? area.name : regions[area.symbol] + '座') : zh
    const title = en ? other + ' · ' + descriptor : descriptor + ' · ' + other
    const mag = en ? t.mag.toFixed(2) + ' mag' : t.mag.toFixed(2) + ' 等'
    const { distance, story } = measured
      ? lightTravel(measured.parallax, measured.sigma, ms, lang)
      : { distance: '', story: '' }
    return { title, kicker: mag + (distance ? ' · ' + distance : ''), story }
  }
  const title = en ? t.body : figures[t.body]
  const km = t.dist * KM_PER_AU,
    seconds = (t.dist * 86400) / C_AUDAY
  const range = en
    ? km < 1e6
      ? Math.round(km / 100) * 100 + ' km'
      : (km / 1e6).toFixed(1) + ' million km'
    : km < 1e8
      ? (km / 1e4).toFixed(1) + ' 万公里'
      : (km / 1e8).toFixed(2) + ' 亿公里'
  if (t.body === Body.Moon) {
    const angle = MoonPhase(t.time)
    const quarter = Math.round(angle / 90)
    const i = (Math.abs(angle - quarter * 90) < 6 ? 2 * quarter : 2 * Math.floor(angle / 90) + 1) % 8
    const percentage = Math.round(t.phase * 100) + '%'
    return {
      title,
      kicker: range,
      story: tx('{phase}，我们看到的月面有 {lit} 被照亮。')
        .replace('{phase}', tx(phaseZh[i]))
        .replace('{lit}', percentage),
    }
  }
  const minutes = (seconds / 60).toFixed(1)
  return {
    title,
    kicker: range,
    story: tx('这束光走了大约 {minutes} 分钟才到地球。').replace('{minutes}', minutes),
  }
}
