/**
 * 渲染层 favicon 多源回退（NavCard / NavDock / FolderWidget 共用）。
 *
 * 痛点：img 的 onerror 只在请求失败返回时触发；候选（如被墙站点的 /favicon.ico）
 * 挂起时浏览器连接超时可长达 30~120 秒，期间图标一直空白、永远不切下一个候选。
 * 解法：
 *  - 每个候选展示时挂一个看门狗定时器，超时未 onload 即切换下一个候选；
 *  - 失败候选写入 faviconCache（30 分钟内渲染与探测都直接跳过，短 TTL 防毒化）；
 *  - 三态跟踪（loading / ok / text）：加载中渲染骨架图、加载成功显示图片、
 *    候选全部失败回退文字图标，任何阶段都不出现浏览器「破图 X」。
 */
import { ref } from 'vue'
import { faviconChain } from './metadata.ts'
import { isRecentFailure, markFailure, markSuccess } from './faviconCache.ts'
import { cacheIcon, getCachedIcon } from './faviconStore.ts'

/** 单候选展示超时：超过仍未 onload 视为挂起，切下一个候选。 */
const STEP_TIMEOUT = 4000

export type FaviconPhase = 'loading' | 'ok' | 'text'

export interface FaviconView {
  /** 当前候选地址（text 阶段为空串，组件回退文字图标）。 */
  src: string
  /** 加载中（骨架图）/ 已加载（显示图片）/ 全部失败（文字图标）。 */
  phase: FaviconPhase
}

export function useFaviconFallback() {
  /** 组件内已试失败的候选（链接 url → 失败候选 src 集合），重挂载后由持久缓存接管。 */
  const tried = ref(new Map<string, ReadonlySet<string>>())
  /** 展示阶段（链接 url → phase），驱动骨架图/图片/文字切换。 */
  const phases = ref(new Map<string, FaviconPhase>())
  /** 看门狗定时器（链接 url → timer）。 */
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  /** 当前已武装看门狗的候选（链接 url → 候选 src），重渲染不重置定时器。 */
  const armed = new Map<string, string>()

  function clearTimer(url: string): void {
    const t = timers.get(url)
    if (t !== undefined) {
      clearTimeout(t)
      timers.delete(url)
    }
  }

  /** 过滤持久失败记录 + 组件内已试失败候选；全被过滤时返回空（回退文字图标）。 */
  function chainOf(url: string, custom?: string): string[] {
    const triedSet = tried.value.get(url)
    return faviconChain(url, custom)
      .filter((src) => !isRecentFailure(src) && !(triedSet?.has(src) ?? false))
  }

  function setPhase(url: string, phase: FaviconPhase): void {
    if (phases.value.get(url) === phase) return
    const map = new Map(phases.value)
    map.set(url, phase)
    phases.value = map
  }

  /**
   * 当前展示视图（模板直接调用；armed 幂等，重渲染不会重置看门狗）。
   * 无可用候选 → src='' + phase='text'。
   */
  function view(url: string, custom?: string): FaviconView {
    if (!url) return { src: '', phase: 'text' }
    // 本地固化优先（对齐 itab 图标固化思路）：成功过一次的图标直接用本地
    // dataURL 秒开 —— 零网络请求、离线可用，不再进入多源轮询。
    const cached = getCachedIcon(url)
    if (cached) {
      clearTimer(url)
      armed.delete(url)
      setPhase(url, 'ok')
      return { src: cached, phase: 'ok' }
    }
    const chain = chainOf(url, custom)
    if (!chain.length) {
      clearTimer(url)
      armed.delete(url)
      setPhase(url, 'text')
      return { src: '', phase: 'text' }
    }
    const src = chain[0]!
    if (armed.get(url) !== src) {
      armed.set(url, src)
      setPhase(url, 'loading')
      clearTimer(url)
      timers.set(
        url,
        setTimeout(() => {
          timers.delete(url)
          fail(url, src)
        }, STEP_TIMEOUT),
      )
    }
    return { src, phase: phases.value.get(url) ?? 'loading' }
  }

  /** 当前展示候选失败：写失败缓存（统一 30 分钟短 TTL，防源故障毒化）
   * + 组件内排除，切下一个候选（无候选则回退文字）。 */
  function fail(url: string, src: string): void {
    markFailure(src)
    const next = new Set(tried.value.get(url) ?? [])
    next.add(src)
    const map = new Map(tried.value)
    map.set(url, next)
    tried.value = map
    clearTimer(url)
    if (!chainOf(url).length) setPhase(url, 'text')
    else setPhase(url, 'loading')
  }

  /** img 触发 onerror：按当前展示候选处理失败。 */
  function onError(url: string): void {
    const src = armed.get(url)
    if (src) fail(url, src)
  }

  /** img onload 成功：解除看门狗、清除持久失败记录并进入图片展示阶段。
   * naturalWidth === 0（无固有尺寸）视为占位假图 —— favicon.im 对未知域名会返回
   * 一张「灰圈 + 斜体 f」的 SVG 占位图（请求 200 正常 onload），必须识别并跳过。
   * 成功后异步固化到本地（IndexedDB，对齐 itab 图标固化）—— 下次渲染本地秒开。 */
  function onLoad(url: string, naturalWidth?: number): void {
    const src = armed.get(url)
    // 双重判定：无固有尺寸的图 + 历史数据里手填的 favicon.im 直链（该源对未知
    // 域名返回「灰圈 f」占位 SVG，可能带 width/height 而绕过 naturalWidth 判定），
    // 都视为失败，切下一候选，最终回退名称文字而不是难看的 f。
    if (src && (naturalWidth === 0 || /^https:\/\/favicon\.im\//i.test(src))) {
      fail(url, src)
      return
    }
    clearTimer(url)
    if (src) {
      markSuccess(src)
      cacheIcon(url, src)
    }
    setPhase(url, 'ok')
  }

  return { view, onLoad, onError }
}
