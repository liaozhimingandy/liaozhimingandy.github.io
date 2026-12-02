/**
 * 人民币大写转换 rmbUpper 单测：整数/小数/零/进位/负数/非法输入。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { rmbUpper } from '../src/navigation/rmbUpper.ts'

test('rmbUpper：整数百位内基础转换', () => {
  assert.equal(rmbUpper(12), '壹拾贰圆整')
  assert.equal(rmbUpper('12'), '壹拾贰圆整')
  assert.equal(rmbUpper(0), '零圆整')
  assert.equal(rmbUpper(10), '壹拾圆整')
  assert.equal(rmbUpper(1), '壹圆整')
  assert.equal(rmbUpper(20), '贰拾圆整')
  assert.equal(rmbUpper(100), '壹佰圆整')
  assert.equal(rmbUpper(110), '壹佰壹拾圆整')
  assert.equal(rmbUpper(305), '叁佰零伍圆整')
})

test('rmbUpper：角分位规则（有分/角后整/零角补零）', () => {
  assert.equal(rmbUpper(12.5), '壹拾贰圆伍角整')
  assert.equal(rmbUpper(12.34), '壹拾贰圆叁角肆分')
  assert.equal(rmbUpper(12.03), '壹拾贰圆零叁分')
  assert.equal(rmbUpper(0.5), '零圆伍角整')
  assert.equal(rmbUpper(0.03), '零圆零叁分')
  assert.equal(rmbUpper(12.3), '壹拾贰圆叁角整')
})

test('rmbUpper：四位分组与万/亿组单位、组间零合并', () => {
  assert.equal(rmbUpper(1050), '壹仟零伍拾圆整')
  assert.equal(rmbUpper(10000), '壹万圆整')
  assert.equal(rmbUpper(100500), '壹拾万零伍佰圆整')
  assert.equal(rmbUpper(100000000), '壹亿圆整')
  assert.equal(rmbUpper(100500000), '壹亿零伍拾万圆整')
  assert.equal(rmbUpper(123456789), '壹亿贰仟叁佰肆拾伍万陆仟柒佰捌拾玖圆整')
})

test('rmbUpper：小数第三位四舍五入进位（含进到元/十位）', () => {
  assert.equal(rmbUpper(12.345), '壹拾贰圆叁角伍分')
  assert.equal(rmbUpper(12.995), '壹拾叁圆整')
  assert.equal(rmbUpper(9.999), '壹拾圆整')
})

test('rmbUpper：负数、千分位分隔、非法输入', () => {
  assert.equal(rmbUpper(-3.2), '负叁圆贰角整')
  assert.equal(rmbUpper('1,234.56'), '壹仟贰佰叁拾肆圆伍角陆分')
  assert.equal(rmbUpper(''), '')
  assert.equal(rmbUpper('abc'), '')
  assert.equal(rmbUpper('12.3.4'), '')
  assert.equal(rmbUpper('-'), '')
})

test('rmbUpper：超出 12 位整数拒绝（防误输入超大值）', () => {
  assert.equal(rmbUpper('1234567890123'), '')
  assert.equal(rmbUpper('123456789012'), '壹仟贰佰叁拾肆亿伍仟陆佰柒拾捌万玖仟零壹拾贰圆整')
})
