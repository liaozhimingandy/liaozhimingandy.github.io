import clockExampleSource from '@/widget-sfc/examples/clock.widget?raw'
import todoExampleSource from '@/widget-sfc/examples/todo.widget?raw'

export type StudioTheme = 'light' | 'dark'

export interface StarterContext {
  slug: string
  name: string
  description: string
  tag: string
  defaultSize: 'small' | 'medium' | 'large'
  permissions: string[]
  theme: StudioTheme
}

export const EXAMPLE_SOURCES = {
  clock: clockExampleSource,
  todo: todoExampleSource,
} as const

/** 新组件脚手架：单文件 .widget，template / script / config / manifest / style 一体。 */
export function buildStarter(ctx: StarterContext): string {
  const dark = ctx.theme === 'dark'
  const boxBg = dark
    ? 'linear-gradient(135deg,#1e293b,#0f172a)'
    : 'linear-gradient(135deg,#f8fafc,#e2e8f0)'
  const textColor = dark ? '#fff' : '#0f172a'
  const mutedColor = dark ? 'rgba(255,255,255,.68)' : 'rgba(15,23,42,.66)'
  const name = ctx.name || '我的小组件'
  return `<template>
  <div class="box">
    <h3>Hello Widget 👋</h3>
    <p>{{ title }} · v1</p>
  </div>
</template>

<script>
export default {
  state() {
    return { clicks: 0 }
  },
  computed: {
    title() {
      return this.props.title || '${name}'
    },
  },
  methods: {
    tap() {
      this.state.clicks += 1
      this.emitUpdate({ clicks: this.state.clicks })
    },
  },
}
</script>

<config>
{
  "title": {
    "type": "string",
    "label": "标题",
    "default": "${name}"
  }
}
</config>

<manifest>
{
  "id": "studio.${ctx.slug}",
  "name": "${name}",
  "description": "${ctx.description || '由 Widget Studio 创建的 .widget 组件'}", 
  "tag": "${ctx.tag}",
  "version": "1.0.0",
  "defaultSize": "${ctx.defaultSize}",
  "permissions": ${JSON.stringify(ctx.permissions)}
}
</manifest>

<style>
:host {
  display: block;
  width: 100%;
  height: 100%;
  container-type: size;
}

.box {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  height: 100%;
  padding: 14px;
  color: ${textColor};
  background: ${boxBg};
  border-radius: inherit;
  font-family: var(--widget-font, system-ui, -apple-system, sans-serif);
  cursor: pointer;
}

h3 {
  margin: 0;
  font-size: clamp(14px, 5cqw, 20px);
}

p {
  margin: 0;
  font-size: clamp(10px, 3.4cqw, 12px);
  color: ${mutedColor};
}
</style>
`
}
