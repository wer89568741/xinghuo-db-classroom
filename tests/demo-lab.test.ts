import assert from 'node:assert/strict'
import { test } from 'node:test'
import init from 'sql.js'
import { runTrial, type Trial } from '../src/demo/lab.ts'

const SQL = await init()
const cases: [Trial, boolean, boolean, (string | number | null)[][]][] = [
  ['build', false, false, [[1, 0, 0]]],
  ['build', true, true, [[1, 2, 4]]],
  ['alter', false, false, [['改前', '1 / 2 / 4', 5, '缺列'], ['改后', '1 / 2 / 4', 5, null]]],
  ['alter', true, true, [['改前', '1 / 2 / 4', 5, '缺列'], ['改后', '1 / 2 / 4', 5, '黔阳']]],
  ['negative', false, false, [['P1', 5, -5, -5]]],
  ['negative', true, true, [['P1', 5, -5, 5]]],
  ['zero', false, true, [['P1', 5, 0, 0]]],
  ['zero', true, true, [['P1', 5, 0, 0]]],
  ['owner', false, false, [[5, 'C999', 1]]],
  ['owner', true, true, [[4, '未写入', 0]]],
  ['peer', false, false, [['异库首跑', '1 / 2 / 4', 5, '缺列'], ['同库再跑', '1 / 2 / 4', 5, '缺列']]],
  ['peer', true, true, [['异库首跑', '1 / 2 / 4', 5, '黔阳'], ['同库再跑', '1 / 2 / 4', 5, '黔阳']]],
]

for (const [trial, option, ok, rows] of cases) {
  test(`E10 沙盒 ${trial} / ${option} 独立回查`, () => {
    const result = runTrial(SQL, trial, option)
    assert.equal(result.ok, ok)
    assert.deepEqual(result.rows, rows)
    assert.equal(result.columns.length, rows[0].length)
    assert.ok(result.message.length > 0)
  })
}
