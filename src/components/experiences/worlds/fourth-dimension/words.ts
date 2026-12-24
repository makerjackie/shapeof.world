/** What the page says. Every line goes through the translator; English is in src/i18n/experience-en-overrides/fourth-dimension.json. */
import type { Cut } from './poses'

type Words = { title: string; text: string }
export const opening = { kicker: '一个平常的傍晚', title: '四维的东西，路过这间屋子', text: '它没有在变形。它还有一个方向，我们看不见，只看得见它碰到我们的那一片。' }
/** Before, growing, shrinking, after. */
export type Phase = 'before' | 'growing' | 'shrinking' | 'after'
export const ballWords: Record<'paper' | 'room', Record<Phase, Words>> = {
  paper: {
    before: { title: '纸上住着几个小人', text: '他们的世界只有这张纸，没有纸外面。慢慢把球推过去，看看他们会看见什么。' },
    growing: { title: '天上冒出一个圆', text: '小人看不见球，只看见一个圆凭空出现，越来越大。' },
    shrinking: { title: '圆又变小了', text: '球一直没变。变的只是纸碰到了它的哪一层，颜色不同，层就不同。' },
    after: { title: '圆没了', text: '对小人来说，它凭空来，凭空走。对你来说，只是一只球穿过一张纸。' },
  },
  room: {
    before: { title: '屋里什么也没有', text: '一只四维的球就在旁边，在一个我们指不出来的方向上。把它推过来。' },
    growing: { title: '凭空冒出一只球', text: '它越来越大。这回我们成了纸上的小人，看见的只是它的一片。' },
    shrinking: { title: '又慢慢缩小', text: '四维的球一直没变。变的是我们这间屋子碰到了它的哪一层。' },
    after: { title: '它走了', text: '没有飞走，也没有碎。它只是离开了我们的上下、左右、前后。' },
  },
}
export const cubeWords: Record<'paper' | 'room', { before: Words; after: Words; corner: Words; edge: Words; flat: Words; tumble: Words }> = {
  paper: {
    before: ballWords.paper.before,
    corner: { title: '尖角先进来', text: '先是一个小三角形，长大，变成六边形，再变回三角形。小人会以为来了好几样东西。' },
    edge: { title: '一条棱先进来', text: '先是一条线，变宽，成了长方形，再变窄。还是同一个方块，只是换了个姿势。' },
    flat: { title: '平着进来', text: '一个正方形突然出现，一点没变，又突然消失。' },
    tumble: { title: '边转边进来', text: '小人看见一个形状不停地变。你看见的，只是一个方块在翻身。' },
    after: { title: '什么都没留下', text: '对小人来说，它凭空来，凭空走。对你来说，只是一个方块穿过一张纸。' },
  },
  room: {
    before: { title: '屋里什么也没有', text: '一个四维的方块就在旁边，在一个我们指不出来的方向上。把它推过来。' },
    corner: { title: '尖角先进来', text: '先是四个面的小尖块，长大，到正中间变成八个面，再原样缩回去。和纸上的三角形、六边形是一回事。' },
    edge: { title: '一条棱先进来', text: '先是一条线，长成三棱柱，再长成六棱柱，又缩回一条线。还是同一个方块，换了个姿势。' },
    flat: { title: '平着进来', text: '一个立方体突然出现，一点没变，又突然消失。四维方块的每一面，就是这么大的一个立方体。' },
    tumble: { title: '边转边进来', text: '它好像一直在变形。其实是一个不会变的方块在翻身，我们只看得见碰到这间屋子的那一片。' },
    after: { title: '它走了', text: '没有飞走，也没有碎。它只是离开了我们的上下、左右、前后。' },
  },
}
export const bareWords: Words = { title: '小人眼里，只有这一片', text: '纸外面的部分他们看不见，也想不出来。我们看四维，也是这样。' }
export const cutNames: Record<Cut, string> = { none: '没有', triangle: '三角形', square: '四边形', pentagon: '五边形', hexagon: '六边形', tetrahedron: '四面体', trimmed: '削掉尖角的四面体', octahedron: '八面体', cube: '立方体', box: '方盒子', wedge: '三棱柱', column: '六棱柱', many: '多面体' }

export const reachWords = {
  paper: {
    locked: { title: '小人的保险柜', text: '四面墙封得死死的。拖着鸭子撞撞看，出不来。' },
    bumped: { title: '撞上了，出不去', text: '在纸面上，往哪边走都是墙。可是你还有一个方向：把滑块往右推，抬起来。' },
    away: { title: '你把它抬离了纸面', text: '墙挡不住上面。小人眼里，鸭子忽然没了。拖着它跨过墙，再放下来。' },
    out: { title: '鸭子出来了，墙没破', text: '你多了一个方向，小人没有，所以他们怎么也想不通。' },
    stuck: { title: '这里有墙，放不下', text: '再往旁边挪一点。' },
  },
  room: {
    locked: { title: '锁好的保险柜', text: '六面都是钢板。拖着鸭子撞撞看，出不来。' },
    bumped: { title: '撞上了，出不去', text: '上下、左右、前后都是钢板。把滑块往右推，试试第四个方向。' },
    away: { title: '它离开了我们的空间', text: '往第四个方向挪几厘米，六面钢板就都挡不住了。那圈虚影只是标出它在哪。拖它出去，再放回来。' },
    out: { title: '柜门没开过，鸭子在外面', text: '你能对小人做的事，四维的手也能对我们做。在它眼里，锁好的柜子只是纸上画的一个框。' },
    stuck: { title: '这里是钢板，放不下', text: '再往旁边挪一点。' },
  },
} as const

export const shadowWords = {
  paper: {
    start: { title: '大方框套着小方框', text: '蜡烛照着一个玻璃方块。红的一面离蜡烛近，影子大；蓝的一面离得远，影子小。转转它。' },
    turned: { title: '里面的翻到了外面', text: '蓝框变大，红框变小。方块一点没变，变的只是影子。' },
  },
  room: {
    start: { title: '大方块套着小方块', text: '立方体的影子落在纸上，是平的。四维方块的影子落在我们屋里，是立体的。这就是它常见的样子。' },
    turned: { title: '里面的翻到了外面', text: '看着像在钻来钻去，其实只是影子在变。红、蓝两个方块一直一样大，谁也没有套着谁。' },
  },
} as const

export const foldWords = {
  paper: {
    flat: { title: '六个正方形，摊在纸上', text: '小人能把它们拼成十字，却不知道怎么让边都贴上。往纸外面折，就行。' },
    way: { title: '往纸外面折', text: '每折一点，都要离开纸面。小人那里没有这个方向。' },
    shut: { title: '一个立方体', text: '六个正方形的边全贴上了，没有剪，也没有拉长。' },
  },
  room: {
    flat: { title: '八个立方体，摊在屋里', text: '四维方块拆开，就是这个样子。达利在 1954 年画过这个十字，把它当成了十字架。' },
    way: { title: '往第四个方向折', text: '每个立方体都没有变形，只是转向了我们看不见的方向。看着歪了，是因为你看的是影子。' },
    shut: { title: '一个四维方块', text: '八个立方体的面全贴上了。最外面那个大的，也是八个里的一个，和其他七个一样大。' },
  },
} as const
