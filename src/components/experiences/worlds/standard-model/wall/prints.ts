import type { ParticleId } from '../particle-data'
import type { Words } from '../weight/words'

import u from './prints/u.webp'
import d from './prints/d.webp'
import c from './prints/c.webp'
import s from './prints/s.webp'
import t from './prints/t.webp'
import b from './prints/b.webp'
import e from './prints/e.webp'
import mu from './prints/mu.webp'
import tau from './prints/tau.webp'
import ve from './prints/ve.webp'
import vmu from './prints/vmu.webp'
import vtau from './prints/vtau.webp'
import gluon from './prints/gluon.webp'
import gamma from './prints/gamma.webp'
import z from './prints/z.webp'
import w from './prints/w.webp'
import higgs from './prints/higgs.webp'

export type Print = {
  image: string
  /** Width over height. */
  shape: number
  /** Which part shows in the small frame, as an object-position and a zoom. */
  crop: readonly [position: string, zoom: number]
  /** One thing worth knowing, as a person would say it. */
  line: Words
  /** What the picture is. */
  shows: Words
  /** `drawn` pictures are ours. `credit` always says whose the others are. */
  drawn?: true
  credit: string
  licence: string
  /** We show only part of it. The licences from CERN ask us to say so. */
  cut?: true
  page?: string
}

const DOE = 'U.S. Department of Energy', LBNL = 'Lawrence Berkeley National Laboratory', commons = (name: string) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(name.replace(/ /g, '_'))}`

/** The full text of the licences that ask for a link to it. */
export const LICENCES: Record<string, string> = { CC0: 'https://creativecommons.org/publicdomain/zero/1.0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/' }

/** On the wall in this order: quarks, leptons, then what carries the forces, and the Higgs. */
export const WALL: readonly (readonly ParticleId[])[] = [['u', 'd', 'c', 's', 't', 'b'], ['e', 've', 'mu', 'vmu', 'tau', 'vtau'], ['gluon', 'gamma', 'z', 'w', 'higgs']]
export const ORDER = WALL.flat()

export const PRINTS: Record<ParticleId, Print> = {
  u: { image: u, shape: 900 / 640, crop: ['60% 80%', 1.15], line: ['你身上最多的两种夸克之一。一个质子里就有两颗。', 'One of the two quarks you are full of. Every proton has two of them.'],
    shows: ['一颗质子从右边飞进来，撞出 26 颗带电粒子。约 1973 年，费米实验室的气泡室。', 'A proton flies in from the right and knocks out 26 charged particles. Fermilab bubble chamber, about 1973.'], credit: DOE, licence: 'Public domain', page: commons('HD.6B.235 (11069100644).jpg') },
  d: { image: d, shape: 960 / 768, crop: ['50% 50%', 1], line: ['比上夸克重一倍。两颗它加一颗上夸克，就是中子。', 'Twice as heavy as the up quark. Two of these and one up make a neutron.'],
    shows: ['夸克或胶子被撞飞时，留下的是两束粒子。费米实验室 D0 探测器，电脑画出的真实事例。', 'Knock a quark or gluon loose and you get two sprays of particles. A real event at Fermilab’s D0 detector, drawn by computer.'], credit: DOE, licence: 'Public domain', page: commons('U.S. Department of Energy - Science - 270 007 005 (18199230875).jpg') },
  c: { image: c, shape: 1.25, crop: ['50% 50%', 1], line: ['1974 年 11 月，两个实验室在同一天宣布找到了它。', 'In November 1974 two laboratories announced it on the same day.'],
    shows: ['中间那根尖峰，是一颗粲夸克和它的反夸克抱在一起。用 CMS 公开的真实数据画成。', 'The spike is a charm quark bound to its antiquark. Plotted from real CMS open data.'], credit: 'CMS Open Data, doi:10.7483/OPENDATA.CMS.CB8H.MFFA', licence: 'CC0', page: 'https://opendata.cern.ch/record/700' },
  s: { image: s, shape: 900 / 760, crop: ['50% 60%', 1.1], line: ['带着它的粒子活得出奇地久，所以叫「奇」。', 'Particles that carry it live strangely long. Hence the name.'],
    shows: ['两个大大的 V 字，是两颗带奇夸克的粒子散开时留下的。1959 年，伯克利气泡室。', 'The two big V shapes are two particles with strange quarks in them, breaking up. Berkeley bubble chamber, 1959.'], credit: LBNL, licence: 'Public domain', page: commons('Production and decay of neutral lambda and anti-lambda hyperons. Patent release 10-5-1962. Photograph taken July 8, 1959. Bubble Chamber-172A - DPLA - 48d28c1e94d935715c697adf9a6554c8.jpg') },
  t: { image: t, shape: 1.25, crop: ['50% 50%', 1.05], drawn: true, line: ['最重的一种。一颗就顶得上一整个钨原子的重量。', 'The heaviest of all. One weighs about as much as a whole atom of tungsten.'],
    shows: ['示意图。两颗顶夸克一出现就散了，留下四束粒子，和左边那颗独自飞走的 μ 子。', 'A drawing. Two top quarks fall apart at once and leave four sprays of particles, with one lone muon off to the left.'], credit: 'The Shape of the World', licence: '' },
  b: { image: b, shape: 960 / 1200, crop: ['78% 88%', 1.35], line: ['它能飞出一小段路才散掉，探测器就靠这一小段认出它。', 'It gets a little way before it falls apart. That short gap is how detectors know it.'],
    shows: ['右下角放大的圆里写着 723 微米，就是那一小段。费米实验室的 CDF 探测器。', 'The enlarged circle marks the gap: 723 microns. CDF detector, Fermilab.'], credit: DOE, licence: 'Public domain', page: commons('U.S. Department of Energy - Science - 270 010 005 (18172727566).jpg') },
  e: { image: e, shape: 1, crop: ['0% 88%', 1.75], line: ['灯会亮，手能摸到桌子，都是因为它。', 'Lamps light up, and your hand meets the table, because of it.'],
    shows: ['左下角那个越转越小的圈，就是一颗电子在磁场里慢下来。1957 年，伯克利气泡室。', 'The shrinking spiral at lower left is an electron slowing down in a magnet. Berkeley bubble chamber, 1957.'], credit: LBNL, licence: 'Public domain', page: commons('Bubble chamber event, formula demonstration. Photograph taken August 26, 1957. Bubble Chamber-315A - DPLA - aace197da4debc8b3ed9548c646e156c.jpg') },
  mu: { image: mu, shape: 960 / 560, crop: ['62% 20%', 1.25], line: ['从天上来的，差不多每秒钟就有一颗穿过你的手掌。', 'It comes from the sky. About one goes through your hand every second.'],
    shows: ['一颗天上来的 μ 子斜着穿过火花室，一路打出火花。纽约布鲁克海文，1960 年代。', 'A muon from the sky cuts across a spark chamber, leaving sparks. Brookhaven, New York, 1960s.'], credit: DOE, licence: 'Public domain', page: commons('HD.6D.638 (13472281385).jpg') },
  tau: { image: tau, shape: 1.25, crop: ['50% 50%', 1.1], drawn: true, line: ['电子的胖兄弟，重约 3500 倍，活不到一万亿分之一秒。', 'The electron’s big brother: 3,500 times heavier, and gone in less than a trillionth of a second.'],
    shows: ['示意图。两颗 τ 子刚出现就散了，一颗留下一条线，另一颗留下三条。', 'A drawing. Two taus fall apart as soon as they appear: one leaves a single track, the other three.'], credit: 'The Shape of the World', licence: '' },
  ve: { image: ve, shape: 1.25, crop: ['44% 42%', 1.3], drawn: true, line: ['太阳送来的。每秒约六百亿颗穿过你的指甲盖，你毫无感觉。', 'Sent by the Sun. Some sixty billion go through your fingernail every second, and you feel nothing.'],
    shows: ['示意图。它偶尔在一大池水里撞出一颗电子，四壁的光电管就亮起一圈。', 'A drawing. Once in a while one knocks out an electron in a huge tank of water, and a ring of light sensors flashes on the wall.'], credit: 'The Shape of the World', licence: '' },
  vmu: { image: vmu, shape: 920 / 540, crop: ['50% 50%', 1.05], line: ['1962 年，人们靠旧军舰的钢板挡住别的一切，才认出它。', 'In 1962 it took a wall of steel from old warships to stop everything else and find it.'],
    shows: ['发现它的那次实验，火花室里的径迹。1962 年，布鲁克海文。', 'Tracks in the spark chamber of the experiment that found it. Brookhaven, 1962.'], credit: 'Nevis Laboratories, Columbia University', licence: 'Public domain', page: commons('Two-neutrino experiment spark chamber event.png') },
  vtau: { image: vtau, shape: 1.25, crop: ['35% 52%', 1.15], drawn: true, line: ['2000 年才第一次直接看到。当时一共只有四颗。', 'Nobody saw one directly until 2000, and then only four.'],
    shows: ['示意图。底片里有一条线忽然拐了弯，它就是这样露馅的。', 'A drawing. One line in the photographic film suddenly bends. That is what gives it away.'], credit: 'The Shape of the World', licence: '' },
  gluon: { image: gluon, shape: 960 / 768, crop: ['50% 50%', 1], line: ['把夸克粘在一起的就是它。你的体重，多半要算在它和夸克的能量头上。', 'The glue that holds quarks together. Most of your weight is down to its energy and theirs.'],
    shows: ['三束粒子，从夸克和胶子那儿来。柱子越高，能量越大。费米实验室的 CDF 探测器。', 'Three sprays of particles from quarks and gluons. Taller towers mean more energy. CDF detector, Fermilab.'], credit: DOE, licence: 'Public domain', page: commons('U.S. Department of Energy - Science - 270 008 005 (18200405261).jpg') },
  gamma: { image: gamma, shape: 960 / 768, crop: ['60% 30%', 1.1], line: ['你此刻看见的一切，都是它送到你眼睛里的。', 'Everything you are seeing right now was carried to your eyes by it.'],
    shows: ['右上那块红色，是一颗能量很高的光子撞进探测器。费米实验室的 CDF 探测器。', 'The red block at upper right is a very energetic photon hitting the detector. CDF, Fermilab.'], credit: DOE, licence: 'Public domain', page: commons('U.S. Department of Energy - Science - 270 006 005 (18199235825).jpg') },
  z: { image: z, shape: 960 / 1416, crop: ['40% 78%', 1], line: ['1973 年，一颗电子像被隐形人推了一把。推它的就是 Z。', 'In 1973 an electron moved as if pushed by someone invisible. The push came from the Z.'],
    shows: ['下面那条横着的线，就是被推动的电子。欧洲核子中心的气泡室，1973 年。', 'The line running sideways near the bottom is that electron. Bubble chamber at CERN, 1973.'], credit: 'CERN', licence: 'CC BY 4.0', page: commons('Leptonic event in Gargamelle bubble chamber.jpg') },
  w: { image: w, shape: 920 / 820, crop: ['30% 40%', 1.2], line: ['没有它，太阳点不着。', 'Without it the Sun would never have lit.'],
    shows: ['一颗西格玛粒子在这里散开，变出了一颗电子或 μ 子。这种变身得靠 W。伯克利气泡室。', 'A sigma particle falls apart here and an electron or muon appears. Only the W can do that. Berkeley bubble chamber.'], credit: LBNL, licence: 'Public domain', page: commons('Bubble chamber event. Leptonic decay of sigma hyperon, with inset caption. Photograph undated. Bubble Chamber-985A - DPLA - 40b6711c67aa2861885802d1adf0b1b7.jpg') },
  higgs: { image: higgs, shape: 960 / 520, crop: ['50% 50%', 1.05], line: ['1964 年有人说它应该存在，2012 年才找到，等了 48 年。', 'Someone said it ought to exist in 1964. It was found in 2012, 48 years later.'],
    shows: ['绿色那两道是两颗光子，希格斯粒子散开时就会这样。单看一次还说不准，要攒很多次。欧洲核子中心的 CMS 探测器，2012 年。', 'The two green streaks are photons, which is one way a Higgs falls apart. One event proves nothing; it took a great many. CMS detector at CERN, 2012.'], credit: 'CERN, CMS Collaboration (T. McCauley, L. Taylor)', licence: 'CC BY-SA 4.0', cut: true, page: 'https://cds.cern.ch/record/1606503' },
}
