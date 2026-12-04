/**
 * P1 Contract / Registry 单元测试（不依赖 DOM）。
 * 覆盖：SemVer、Manifest、Config 优先级、Data patch、事件身份、Registry 版本与 tag。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  WIDGET_SDK_VERSION,
  applyWidgetDataPatch,
  compareSemver,
  isManifestCompatible,
  isWidgetUpdateDetail,
  isWidgetUpdateForInstance,
  parseSemver,
  resolveWidgetConfig,
  validateWidgetManifest,
  widgetData,
  type WidgetCardConfig,
} from '../src/widgets/widget-contract.ts'
import {
  resolveWidget,
  resolveWidgetResult,
  validateWidgetRegistry,
} from '../src/widgets/registry.ts'
import {
  OFFICIAL_WIDGETS,
  officialWidgetManifest,
} from '../src/widgets/official-widgets.ts'

function baseConfig<TData extends object>(data: TData): WidgetCardConfig<TData> {
  return {
    cardId: 'card-a',
    widgetId: 'also.note',
    instanceId: 'wi-a',
    version: '1.0.0',
    title: '备忘录',
    w: 2,
    h: 1,
    size: 'medium',
    layout: {
      tier: 'medium',
      columns: 2,
      rows: 1,
      dimensions: { width: 300, height: 160 },
      editing: false,
      compact: false,
    },
    editing: false,
    compact: false,
    config: resolveWidgetConfig({}, {}, {}),
    data,
  }
}

test('SemVer：比较、预发布和 SDK 兼容', () => {
  assert.equal(parseSemver('1.0.0')?.major, 1)
  assert.equal(parseSemver('1.0') , null)
  assert.equal(compareSemver('1.0.0', '1.0.0'), 0)
  assert.equal(compareSemver('1.10.0', '1.2.0'), 1)
  assert.equal(compareSemver('1.0.0-rc.1', '1.0.0'), -1)
  assert.equal(WIDGET_SDK_VERSION, '1.0.0')
})

test('官方 Manifest 全部合法且 tag 唯一', () => {
  assert.equal(OFFICIAL_WIDGETS.length, 12)
  assert.deepEqual(validateWidgetRegistry(), [])
  for (const widget of OFFICIAL_WIDGETS) {
    const manifest = officialWidgetManifest(widget.key)
    assert.deepEqual(validateWidgetManifest(manifest), [], widget.key)
    assert.equal(manifest.id, `also.${widget.key}`)
    assert.equal(manifest.tag, `also-${widget.key}`)
    assert.equal(manifest.publisherId, 'also')
    assert.equal(isManifestCompatible(manifest, 'web'), true)
  }
})

test('Registry：精确版本、旧数字降级、非法/不存在版本', () => {
  const exact = resolveWidgetResult('weather', '1.0.0')
  assert.equal(exact.ok, true)
  if (exact.ok) {
    assert.equal(exact.widget.version, '1.0.0')
    assert.equal(exact.widget.degraded, false)
    assert.equal(exact.widget.widgetId, 'also.weather')
  }

  const legacy = resolveWidget('weather', 2)
  assert.equal(legacy?.version, '1.0.0')
  assert.equal(legacy?.legacyVersion, 1)
  assert.equal(legacy?.degraded, true)

  const zero = resolveWidget('weather', 0)
  assert.equal(zero?.version, '1.0.0')
  assert.equal(zero?.degraded, false)

  const invalid = resolveWidgetResult('weather', 'not-semver')
  assert.equal(invalid.ok, false)
  if (!invalid.ok) assert.equal(invalid.error.code, 'INVALID_VERSION')

  const unknown = resolveWidgetResult('no.such.widget')
  assert.equal(unknown.ok, false)
  if (!unknown.ok) assert.equal(unknown.error.code, 'UNKNOWN_WIDGET')

  assert.equal(resolveWidget('weather', 1)?.version, '1.0.0')
})

test('Config：默认 → 安装 → 实例，实例优先且不改原对象', () => {
  const defaults = { city: '北京', unit: 'c', theme: 'light' }
  const installation = { unit: 'f' }
  const instance = { theme: 'dark' }
  const snapshot = resolveWidgetConfig(defaults, installation, instance)
  assert.equal(snapshot.value.city, '北京')
  assert.equal(snapshot.value.unit, 'f')
  assert.equal(snapshot.value.theme, 'dark')
  instance.theme = 'blue'
  assert.equal(snapshot.value.theme, 'dark')
})

test('Data：默认值合并，不把空对象断言成完整 TData', () => {
  const data = widgetData<{ notes: Array<{ id: string }> }>(undefined, { notes: [] })
  assert.deepEqual(data, { notes: [] })
  const config = baseConfig({ notes: [{ id: 'n1' }] })
  assert.deepEqual(widgetData(config, { notes: [] }), { notes: [{ id: 'n1' }] })
})

test('Patch：merge/replace/remove，嵌套对象替换而非隐式深合并', () => {
  const current = {
    title: '旧标题',
    nested: { a: 1, b: 2 },
    items: [1, 2],
    removeMe: true,
  }
  const merged = applyWidgetDataPatch(current, {
    operation: 'merge',
    data: { nested: { a: 3 }, items: [9], removeMe: null },
    remove: ['removeMe'],
  })
  assert.deepEqual(merged, {
    title: '旧标题',
    nested: { a: 3 },
    items: [9],
  })
  assert.deepEqual(current.nested, { a: 1, b: 2 }, 'Host 原对象不被 patch 修改')

  const replaced = applyWidgetDataPatch(current, {
    operation: 'replace',
    data: { title: '新标题' },
  })
  assert.deepEqual(replaced, { title: '新标题' })
})

test('Update 事件：校验协议/身份，拒绝过期和伪造实例', () => {
  const detail = {
    protocolVersion: 1,
    widgetId: 'also.note',
    instanceId: 'wi-a',
    cardId: 'card-a',
    version: '1.0.0',
    operation: 'merge' as const,
    data: { notes: [] },
  }
  assert.equal(isWidgetUpdateDetail(detail), true)
  assert.equal(isWidgetUpdateForInstance(detail, {
    widgetId: 'also.note', instanceId: 'wi-a', cardId: 'card-a', version: '1.0.0',
  }), true)
  assert.equal(isWidgetUpdateForInstance(detail, {
    widgetId: 'also.note', instanceId: 'wi-b', cardId: 'card-a', version: '1.0.0',
  }), false)
  assert.equal(isWidgetUpdateDetail({ ...detail, protocolVersion: 0 }), false)
  assert.equal(isWidgetUpdateDetail({ ...detail, operation: 'deep-merge' }), false)
})
