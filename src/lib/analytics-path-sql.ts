/** Cloudflare Analytics Engine supports startsWith, substring (1-based), and if. */
export function canonicalAnalyticsPathSql(column: string): string {
  if (!/^[a-zA-Z_][a-zA-Z0-9_.]*$/.test(column)) throw new Error('Invalid analytics path column')
  // The language prefix is Chinese (/zh) since December 2026 and was English (/en) before.
  const either = (test: (prefix: string) => string) => `(${test('/zh')} OR ${test('/en')})`
  return `if(${either(prefix => `startsWith(${column}, '${prefix}/explore/')`)}, substring(${column}, 12), if(startsWith(${column}, '/explore/'), substring(${column}, 9), if(${either(prefix => `startsWith(${column}, '${prefix}/')`)}, substring(${column}, 4), if(${either(prefix => `${column} = '${prefix}'`)}, '/', ${column}))))`
}
