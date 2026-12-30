/** True when every typed word is found. `search` is World.search; Chinese is typed without spaces, so a word is any part of it. */
export function matches(search: string, typed: string): boolean {
  return typed.toLowerCase().split(/[\s，。、,.·]+/u).every((word) => search.includes(word))
}

/** What was typed, looked for as it stands, names before other words; when nothing has it, by its single characters ("黑洞飞越" still finds the black hole). */
export function find<T extends { search: string }>(worlds: readonly T[], typed: string): T[] {
  const exact = worlds.filter((world) => matches(world.search, typed))
  // World.search begins with the names; the words people might use for it come after.
  const first = typed.toLowerCase().trim().split(/[\s，。、,.·]+/u)[0]
  if (exact.length) return first ? exact.map((world) => ({ world, at: world.search.indexOf(first) })).sort((a, b) => a.at - b.at).map(({ world }) => world) : exact
  const letters = [...new Set(typed.match(/\p{Script=Han}/gu))]
  if (letters.length < 3) return []
  return worlds.map((world) => ({ world, hits: letters.filter((letter) => world.search.includes(letter)).length }))
    .filter(({ hits }) => hits >= Math.max(2, Math.ceil(letters.length * 0.6))).sort((a, b) => b.hits - a.hits).map(({ world }) => world)
}
