/** What the page says. Every sentence here has its English in experience-en-overrides/tidal-disruption.json. */
export type Words = { title: string; text: string }

/** By the share of the star that still holds together, and how near the hole is. */
export function tearWords(mass: number, far: number): Words {
  if (mass <= 0.02) return { title: '碎了', text: '一半被甩向太空，再也不回来。另一半被抓住，绕着黑洞转成一张发光的盘。' }
  if (mass < 0.55) return { title: '它拉不住自己了', text: '近的一面被拉得最狠，远的一面落在后面。两头一扯，星就成了一条河。' }
  if (mass < 0.97) return far > 2.5 ? { title: '拖走，剩下的缩回去', text: '黑洞不是吸尘器。离远一点，星还是一颗星，只是少了一层皮。' } : { title: '皮先被扯下来', text: '星自己的重力，也在拼命往回拉。再近一点，它就输了。' }
  return { title: '星被拉长了', text: '黑洞拉近的一面，比拉远的一面更用力。这个差别叫潮汐，月亮就是这样拉起海水的。' }
}
