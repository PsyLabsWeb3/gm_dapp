import test from 'node:test'
import assert from 'node:assert/strict'
import { mayaDate } from '../src/home/lore.ts'

test('the Maya date matches known correlations', () => {
  assert.deepEqual(mayaDate(new Date(2012, 11, 21)), { longCount: [13, 0, 0, 0, 0], tzolkin: '4 Ajaw', haab: "3 K'ank'in" })
  assert.deepEqual(mayaDate(new Date(2026, 11, 27)), { longCount: [13, 0, 14, 3, 19], tzolkin: '1 Kawak', haab: "12 K'ank'in" })
})
