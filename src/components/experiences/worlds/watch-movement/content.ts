import type { Step } from './slowmo'

/** `show` names the pieces each step talks about. */
export const STORY: Record<Step, { tab: string; title: string; text: string; show: Piece[] }> = {
  push: { tab: '推开', title: '摆轮推开擒纵叉', text: '摆轮荡回来，它的红宝石钉撞进叉口，把叉子拨向一边。宝石瓦跟着往外抽，锁住的那枚齿就要松开了。', show: ['pin', 'fork', 'stone'] },
  kick: { tab: '推一把', title: '齿推摆轮一把', text: '齿尖一脱锁，就顺着宝石瓦的斜面滑过去，顶着叉子反过来推宝石钉。摆轮靠这一把补上力气，才不会停。', show: ['stone', 'fork', 'pin'] },
  lock: { tab: '锁住', title: '啪，锁住', text: '这枚齿放走了，轮子刚要转，另一块宝石瓦就接住了下一枚齿。滴答声里最响的，就是这一撞。', show: ['escape', 'stone'] },
}
export const PIECES = ['escape', 'stone', 'fork', 'pin', 'balance'] as const
export type Piece = (typeof PIECES)[number]
export const PIECE_TEXT: Record<Piece, { name: string; text: string[] }> = {
  escape: { name: '擒纵轮', text: ['发条的力传到这里，一直想推着它转。它有 15 枚齿，每响一声只准走半个齿，30 声转完一圈。'] },
  stone: { name: '宝石瓦', text: ['两块人造红宝石，轮流挡住擒纵轮的齿。红宝石又硬又滑，两块加起来每天被撞 69 万次。'] },
  fork: { name: '擒纵叉', text: ['一头管锁齿，一头连着摆轮。它左右只摆 12 度，平时靠在一边不动，只有摆轮经过的那一瞬间才动。'] },
  pin: { name: '红宝石钉', text: ['固定在摆轮轴上的一小截红宝石。摆轮每次经过中点，它进叉口一次：先推叉子，再被叉子推。'] },
  balance: { name: '摆轮', text: ['它和游丝一起决定快慢：一秒来回 4 次，响 8 声。每次从中点荡出去大半圈，和叉子接触的只有中间 52 度，其余时间完全自由。'] },
}
