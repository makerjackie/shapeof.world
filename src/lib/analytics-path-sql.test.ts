// @vitest-environment node
import { expect, it } from 'vitest'
import { canonicalAnalyticsPathSql } from './analytics-path-sql'

it('normalizes old world paths before analytics session and percentile aggregation', () => {
  const sql = canonicalAnalyticsPathSql('blob7')
  for (const prefix of ['/zh', '/en']) for (const test of [`startsWith(blob7, '${prefix}/explore/')`, `startsWith(blob7, '${prefix}/')`, `blob7 = '${prefix}'`]) expect(sql).toContain(test)
  expect(sql).toContain('substring(blob7, 12)')
  expect(sql).toContain('substring(blob7, 9)')
  expect(() => canonicalAnalyticsPathSql('blob7); DROP TABLE x')).toThrow()
})
