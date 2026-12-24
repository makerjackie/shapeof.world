/** What is said in each view. English is in the dictionary. */
import { STALL } from './model'
import type { Wing } from './theatre'

export type Words = { title: string; text: string }

export const overWords: Words = { title: '云被它压出了一道沟', text: '机翼一直把空气往下推，空气就把机翼往上托。你看见的这道沟，就是空气被推下去的地方。' }
export const behindWords: Words = { title: '翼尖后面，拖着两道旋风', text: '机翼下面的空气挤，上面的松，就从两个翼尖绕上来，越卷越紧。小飞机卷进去会打滚，所以要离得远远的。' }

/** The hand, by its tilt in degrees. */
export function handWords(degrees: number): Words {
  if (degrees < -5) return { title: '往下斜，手就被按下去', text: '风被手背挡住，拐了弯往上走。你把风往上推，风就把你往下推。' }
  if (degrees < 6) return { title: '手放平，风从两边溜过去', text: '坐车的时候都试过吧。往上拖，把手斜起来。' }
  if (degrees < 38) return { title: '手一斜，风就把它顶起来', text: '风撞上手掌，拐了弯，往下走。你把风往下推，风就把你往上推。飞机的翅膀，干的就是这件事。' }
  if (degrees < 66) return { title: '斜过头了，风开始往后推', text: '手背后面的风乱成一团，不肯跟着往下走。托你的力气少了，往后推的越来越大。' }
  return { title: '手竖起来，就成了一堵墙', text: '风只管把它往后推，一点也不往上托。飞机落地以后，翅膀上会竖起一排板子，也是这样帮着刹车。' }
}

const raceText = '两团烟是同一时刻出发的。书上常说，上面的路长，所以要跑快点，好跟下面的同时到。其实上面那团早早就到了，根本没等。'
export const torn: Words = { title: '角度太大，风不跟了', text: '风从翅膀背上撕下来，卷成一团团旋涡。翅膀更斜了，托力反而掉下去。客机有好几道保护，平时离这个角度很远。' }
/** The tunnel, by shape and angle. */
export function tunnelWords(shape: Wing, degrees: number): Words {
  if (degrees >= STALL && shape !== 'own') return torn
  if (shape === 'plate') return { title: '一块平板也能飞', text: '上下两边的路一样长，照样有托力，因为它斜着，风被带得往下拐。纸飞机就是这样飞的。' }
  if (shape === 'upside') return degrees > 4.5 ? { title: '倒过来，也飞得起来', text: '肚子朝天，只要机头抬得够高，风还是往下拐。特技飞机就这样倒着飞。' } : { title: '倒过来的翅膀，要多抬一点头', text: '现在风被它往上带，翅膀正往下掉。把角度拖到 5 度以上，再看看。' }
  if (shape === 'bird') return { title: '海鸥的翅膀，又薄又弯', text: '这是照着真海鸥的翅膀量出来的。后半截只有几层羽毛那么薄，弯弯的，把风送得更往下。' }
  if (shape === 'own') return { title: '捏一条你自己的翅膀', text: '拖橙色的小点，风马上跟着变。鼓一点、瘪一点、弯一点，看它能托起多少。' }
  return degrees < -3.5 ? { title: '低过这个角度，就不托了', text: '翅膀往下斜，风也不再往下拐。再往下，它会把飞机按下去。' } : { title: '上面那团烟，早就到了', text: raceText }
}

export function runwayWords(speed: number, nose: boolean, height: number, liftoff: number): Words {
  if (height > 0.4) return { title: '离地了', text: '机头一抬，翅膀斜了，往下推的力气一下子大了一倍多。托力超过了体重，轮子就空了。' }
  if (nose && speed < liftoff) return { title: '头抬起来了，还是飞不动', text: '风不够快。每一秒推下去的空气不够多，轮子还得扛着剩下的重量。再快一点。' }
  if (speed >= liftoff) return { title: '够快了，抬头', text: '翅膀已经弯起来了，轮子上只剩一半多的重量。就差把机头抬起来。' }
  if (speed > 90) return { title: '看翅膀，它在往上弯', text: '越快，每一秒碰到的空气越多，托力长得比速度还快：快一倍，托力是四倍。' }
  return { title: '停着的时候，全靠轮子扛', text: '280 吨，相当于 200 辆小汽车。拖动速度，让它跑起来。' }
}

export const whyPages: (Words & { url?: string; source?: string })[] = [
  { title: '压力差，还是往下推？', text: '都对，说的是同一件事。翅膀上面的空气松，下面的挤，这个压力差把翅膀托起来；空气拐弯往下走，也正是被这个压力差推的。两种算法，算出来的托力一样大。', url: 'https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/bernoulli-and-newton/', source: 'NASA：伯努利和牛顿' },
  { title: '错的只有一句话', text: '「上面的路长，所以空气要跑快点，好同时到。」没有什么规定要它们同时到。上面的空气确实更快，快得多，比下面的早到。而平板上下一样长，照样能飞。', url: 'https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/foilw1/', source: 'NASA：错误的升力理论，同时到达' },
  { title: '几百吨，靠的是翅膀够大', text: '280 吨摊到翅膀上，每平方米只要托 600 多公斤，才是空气平时压在我们身上的十六分之一。上下只差这一点点，就够了。' },
]
