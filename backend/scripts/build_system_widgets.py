"""生成后端系统小组件种子（从 frontend 官方 .widget 源码同步）。

用法（仓库根目录）：
    python backend/scripts/build_system_widgets.py

输出 `backend/src/app/widgets/system_widgets.json`，后端启动时幂等写入数据库。
时钟 / 下班倒计时 / 天气预报不进入该文件，它们保留为前端内置组件。
"""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

ROOT = Path(__file__).resolve().parents[2]
FRONTEND_OFFICIAL = ROOT / "frontend" / "src" / "widget-sfc" / "official"
OUTPUT = ROOT / "backend" / "src" / "app" / "widgets" / "system_widgets.json"

WIDGETS = [
    {
        "key": "hotsearch",
        "name": "热搜榜",
        "description": "微博 / 知乎 / B站 / 百度多平台热搜",
        "tag": "also-hotsearch",
        "defaultSize": "large",
        "permissions": ["http", "storage"],
    },
    {
        "key": "note",
        "name": "备忘录",
        "description": "多条笔记，本地保存",
        "tag": "also-note",
        "defaultSize": "medium",
        "permissions": [],
    },
    {
        "key": "anniversary",
        "name": "纪念日",
        "description": "纪念日倒计时",
        "tag": "also-anniversary",
        "defaultSize": "medium",
        "permissions": [],
    },
    {
        "key": "folder",
        "name": "文件夹",
        "description": "收纳多个网址",
        "tag": "also-folder",
        "defaultSize": "medium",
        "permissions": ["router"],
    },
    {
        "key": "todo",
        "name": "待办清单",
        "description": "新增、勾选、删除任务",
        "tag": "also-todo",
        "defaultSize": "medium",
        "permissions": [],
    },
    {
        "key": "ai",
        "name": "AI 工具箱",
        "description": "写作 / PPT / 思维导图 / PDF 快捷入口",
        "tag": "also-ai",
        "defaultSize": "medium",
        "permissions": ["router"],
    },
    {
        "key": "quote",
        "name": "每日一言",
        "description": "每天一句治愈文案",
        "tag": "also-quote",
        "defaultSize": "medium",
        "permissions": ["http"],
    },
    {
        "key": "bigclock",
        "name": "全屏时钟",
        "description": "点击全屏当屏保，只显示时钟并铺满整个屏幕",
        "tag": "also-bigclock",
        "defaultSize": "medium",
        "permissions": ["fullscreen"],
    },
    {
        "key": "numcn",
        "name": "数字大写",
        "description": "金额数字转人民币中文大写，一键复制",
        "tag": "also-numcn",
        "defaultSize": "medium",
        "permissions": ["clipboard"],
    },
]

# 社区运行时不支持静态 import，后端种子把少量宿主工具函数内联进 .widget。
_UTM_HELPER = """
const DEFAULT_UTM_SOURCE = 'alsoapp.com'
function currentUtmSource() {
  if (typeof window !== 'undefined' && window.location?.hostname) return window.location.hostname
  return DEFAULT_UTM_SOURCE
}
function withUtmSource(url) {
  if (!/^https?:\\/\\//i.test(url)) return url
  try {
    const u = new URL(url)
    for (const key of u.searchParams.keys()) {
      if (key.toLowerCase() === 'utm_source') return url
    }
    u.searchParams.set('utm_source', currentUtmSource())
    return u.toString()
  } catch {
    return url
  }
}
"""

_ITEM_ID_HELPER = """
function createWidgetItemId(prefix = 'item') {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return `${prefix}-${c.randomUUID().slice(0, 8)}`
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}
"""

_RMB_UPPER_HELPER = """
const DIGITS = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖']
const IN_UNITS = ['', '拾', '佰', '仟']
const GROUP_UNITS = ['', '万', '亿']
function addOne(s) {
  const arr = s.split('')
  for (let i = arr.length - 1; i >= 0; i--) {
    if (arr[i] < '9') { arr[i] = String(+arr[i] + 1); return arr.join('') }
    arr[i] = '0'
  }
  return '1' + arr.join('')
}
function fourToCn(group) {
  const trimmed = group.replace(/^0+/, '')
  const leadingZero = trimmed.length !== group.length
  if (!trimmed) return { text: '', allZero: true, leadingZero: false }
  let out = ''
  let zeroPending = false
  for (let i = 0; i < trimmed.length; i++) {
    const d = +trimmed[i]
    const unit = IN_UNITS[trimmed.length - 1 - i]
    if (d === 0) {
      zeroPending = true
    } else {
      if (zeroPending) { out += '零'; zeroPending = false }
      out += DIGITS[d] + unit
    }
  }
  return { text: out, allZero: false, leadingZero }
}
function intToCn(intStr) {
  const s = intStr.replace(/^0+/, '') || '0'
  if (s === '0') return '零'
  const groups = []
  for (let i = s.length; i > 0; i -= 4) groups.unshift(s.slice(Math.max(0, i - 4), i))
  let out = ''
  let needZero = false
  groups.forEach((g, gi) => {
    const gu = GROUP_UNITS[groups.length - 1 - gi] ?? ''
    const { text, allZero, leadingZero } = fourToCn(g)
    if (allZero) { if (out) needZero = true; return }
    if (out && (needZero || leadingZero)) out += '零'
    needZero = false
    out += text + gu
  })
  return out
}
function roundTo2(intStr, decRaw) {
  if (decRaw.length <= 2) return [intStr, decRaw.padEnd(2, '0')]
  const d = decRaw.slice(0, 2).split('').map(Number)
  let carry = +(decRaw[2] || 0) >= 5 ? 1 : 0
  for (let i = 1; i >= 0 && carry; i--) {
    const v = d[i] + carry
    if (v >= 10) { d[i] = 0; carry = 1 } else { d[i] = v; carry = 0 }
  }
  return [carry ? addOne(intStr) : intStr, d.join('')]
}
function rmbUpper(raw) {
  const str = String(raw).trim().replace(/[,，\\s]/g, '')
  if (!str || str === '-' || str === '.') return ''
  const neg = str.startsWith('-')
  const body = neg ? str.slice(1) : str
  if (!/^\\d{1,12}(\\.\\d+)?$/.test(body)) return ''
  const [intRaw, decRaw = ''] = body.split('.')
  const [intPart, dec] = roundTo2(intRaw, decRaw)
  const jiao = +dec[0]
  const fen = +dec[1]
  let out = intToCn(intPart) + '圆'
  if (jiao === 0 && fen === 0) {
    out += '整'
  } else if (jiao > 0) {
    out += DIGITS[jiao] + '角'
    out += fen > 0 ? DIGITS[fen] + '分' : '整'
  } else {
    out += '零' + DIGITS[fen] + '分'
  }
  return (neg ? '负' : '') + out
}
"""

_INLINE = {
    "folder": (r"^import \{ withUtmSource \} from '[^']+'\n", _UTM_HELPER),
    "note": (r"^import \{ createWidgetItemId \} from '[^']+'\n", _ITEM_ID_HELPER),
    "numcn": (r"^import \{ rmbUpper \} from '[^']+'\n", _RMB_UPPER_HELPER),
}


def make_self_contained(key: str, source: str) -> str:
    """把系统组件改成可在浏览器 new Function 中执行的自包含源码。"""
    spec = _INLINE.get(key)
    if not spec:
        return source
    pattern, helper = spec
    body, count = re.subn(pattern, "", source, count=1, flags=re.MULTILINE)
    if count != 1:
        raise RuntimeError(f"{key}: 未找到预期 import")
    return body.replace("<script>", f"<script>{helper}", 1)


def main() -> None:
    items = []
    for meta in WIDGETS:
        slug = f"system-{meta['key']}"
        source = (FRONTEND_OFFICIAL / f"{meta['key']}.widget").read_text(encoding="utf-8")
        source = make_self_contained(meta["key"], source)
        if re.search(r"^\s*import\s", source, flags=re.MULTILINE):
            raise RuntimeError(f"{meta['key']}: 仍含静态 import，无法作为社区组件运行")
        items.append({
            "id": str(uuid5(NAMESPACE_URL, f"alsoapp:system-widget:{slug}")),
            "slug": slug,
            "key": meta["key"],
            "name": meta["name"],
            "description": meta["description"],
            "tag": meta["tag"],
            "defaultSize": meta["defaultSize"],
            "permissions": meta["permissions"],
            "source": source,
        })
    OUTPUT.write_text(
        json.dumps({"items": items}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    # 统一用前端编译器生成可执行函数体，发布时前端与系统种子共享同一种运行时产物。
    subprocess.run(
        ["node", str(ROOT / "frontend" / "scripts" / "compile-system-widgets.mjs"), str(OUTPUT)],
        cwd=ROOT,
        check=True,
    )
    print(f"wrote {len(items)} system widgets -> {OUTPUT}")


if __name__ == "__main__":
    main()
