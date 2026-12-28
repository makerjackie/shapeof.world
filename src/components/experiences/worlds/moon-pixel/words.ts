/** What is said at each stop of the ride. Keys are the stops in route.ts. English is in the dictionary. */
export const stopWords: Record<string, { title: string; text: string }> = {
  start: { title: '你现在就是一束光', text: '每过一根路桩，就是 30 万公里，一秒一根。看看后视镜，太阳正在变小。' },
  limit: { title: '最快就是这么快', text: '没有什么能超过光速，可窗外几乎不动。要飞得更快，只能在这里假装一下：往上划，或者滚滚轮。' },
  empty: { title: '光走了一分钟', text: '才离开太阳 1,800 万公里。照光的速度，还要两分多钟才到第一颗行星。' },
  mercury: { title: '水星', text: '走了三分多钟，才遇到第一颗。光从它身边经过，只要 0.02 秒。' },
  drive: { title: '要是开车来', text: '时速 120 公里，不睡觉，不加油，从太阳开到这里要 78 年。' },
  venus: { title: '金星', text: '和地球差不多大。在这条路上，它也只是一眨眼的事。' },
  sunlight: { title: '阳光是旧的', text: '晒到你脸上的阳光，8 分 19 秒前就离开了太阳。太阳要是突然熄灭，我们也要 8 分 19 秒后才知道。' },
  earth: { title: '地球', text: '8 分多钟里，直到最后 5 秒，地球看上去才有天上的月亮那么大。' },
  farthest: { title: '人只到过这里', text: '从地球出来才 1.4 秒。2026 年 4 月，阿耳忒弥斯 2 号的四个人飞到了这里。再往前，还没有人去过。' },
  mars: { title: '火星', text: '跟火星车说句话，最快也要 3 分钟才传到。离得远的时候，要 22 分钟。' },
  belt: { title: '小行星带是空的', text: '电影里石头挤成一片，要左躲右闪。其实一公里以上的石头，平均隔着上百万公里。探测器穿过去，从来不用躲。' },
  toilet: { title: '忍一忍', text: '最近的厕所在地球上。现在掉头，开车回去要 400 年。' },
  jupiter: { title: '木星', text: '最大的一颗，装得下 1,300 个地球。就算是它，光经过也不到半秒。' },
  call: { title: '喂？', text: '你说一声“喂”，地球 53 分钟后才听见。等到回答，又是 53 分钟。' },
  saturn: { title: '土星', text: '光环从这头到那头，排得下 21 个地球。可它离木星还有 6.5 亿公里。' },
  nothing: { title: '真的什么都没有', text: '从土星到天王星，14 亿公里，光也要走 1 小时 20 分。中间没有别的行星。' },
  uranus: { title: '天王星', text: '只有一艘飞船来过：1986 年 1 月，旅行者 2 号从它身边飞过，没有停。' },
  guest: { title: '客人很少', text: '旅行者 2 号飞了 12 年才到海王星。光走同样的路，只要 4 小时。' },
  neptune: { title: '海王星，最后一颗', text: '走了 4 小时 10 分。路上真正有行星的时间，八颗加起来只有 1.3 秒，其余全是空的。' },
  pluto: { title: '冥王星在这一带', text: '名字改了，路还是一样远。光要走 5 个半小时。' },
  voyager: { title: '走得最远的一件东西', text: '旅行者 1 号 1977 年出发，飞了 49 年。2026 年 11 月，它离地球满一光日，也就是光走一整天的路。' },
  end: { title: '下一颗恒星', text: '离太阳最近的恒星，光要走 4 年 3 个月。这条路在屏幕上画不下去了，得换一把小一点的尺子。' },
}
export const bareWords = { title: '这才是真的', text: '路桩和路牌都是画上去的。拿掉以后，你还是照样往前飞，只是什么都看不出来。' }

/** Beside each bead, with the Sun as a basketball. */
export const spotWords: Record<string, { title: string; text: string }> = {
  sun: { title: '把太阳换成一只篮球', text: '放在纽约中央公园的草地上，整个太阳系跟着缩小。光也一样：草上那些小亮点就是光，每秒只爬 5 厘米。往外走，去找行星。' },
  mercury: { title: '水星，10 米外', text: '一粒细沙，不到 1 毫米，搁在一枚 1 美分硬币上。光爬到这里，要 3 分钟。' },
  venus: { title: '金星，19 米外', text: '一粒芝麻，2 毫米。水星和它之间，是 9 米空草地。回头看，篮球又小了一圈。' },
  earth: { title: '地球，26 米外', text: '也是一粒芝麻，所有人都住在上面。月球在 6.6 厘米外，人走得最远的一次，离地球 7 厘米。回头看，篮球正好和天上的太阳一样大。' },
  mars: { title: '火星，39 米外', text: '1.2 毫米。人想去的下一站，离地球最近的时候，也还隔着 9 米多。' },
  jupiter: { title: '木星，134 米外', text: '最大的行星，也只是一颗玻璃弹珠，比硬币大一点。八颗行星放在一起，一只手就能抓住。' },
}
/** On the way up: over the pitch, the district, the harbour, the coast and then space. */
export const riseWords = [
  { title: '一圈是一颗行星的路', text: '里面那只篮球，已经看不见了。木星在 134 米外，土星在 246 米外。圈和圈之间，全是空的。' },
  { title: '海王星，776 米外', text: '最后一颗行星，9 毫米，一颗豌豆，刚好滚出中央公园。从篮球走过来要十分钟，光要爬 4 小时。' },
  { title: '旅行者 1 号，4.5 公里外', text: '人类扔得最远的东西。飞了 49 年，才飞到这里。' },
  { title: '再往外，什么都没有了', text: '整座城市都在脚下，下一颗恒星还远着呢。接着升。' },
  { title: '得把整个地球用上', text: '离太阳最近的恒星，在 6,930 公里外。' },
]
