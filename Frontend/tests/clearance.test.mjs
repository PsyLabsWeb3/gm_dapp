import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { touches } from '../src/home/clearance.ts'

// A wall eight meters long, turned a quarter so that it runs north to south.
const wall = { x: 10, y: 0, z: 0, turn: Math.PI / 2, box: new T.Box3(new T.Vector3(-4, 0, -0.8), new T.Vector3(4, 4, 0.8)) }

test('a turned wall blocks along its length and above its height nothing does', () => {
  assert.ok(touches([wall], 10, 1, 3.5, 0.1))
  assert.equal(touches([wall], 13.5, 1, 0, 0.1), false)
  assert.ok(touches([wall], 11.5, 1, 0, 1))
  assert.equal(touches([wall], 10, 9, 0, 1), false)
})
