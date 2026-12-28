import { expect, it } from 'vitest'
import { createWorldTranslator } from './translation'

it('preserves content for runtimes that already own bilingual dictionaries', () => {
  expect(createWorldTranslator('en', {})('<button>FrontScope</button>')).toBe('<button>FrontScope</button>')
})
