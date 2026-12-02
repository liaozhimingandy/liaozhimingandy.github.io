"""Bing 每日壁纸代理（官方 HPImageArchive 服务端转发）。

背景：前端原走 60s.viki.moe 第三方开源接口，存在第三方服务存活风险；
Bing 官方接口 HPImageArchive.aspx 不返回 CORS 头，浏览器直连必失败
（fetch 被 CORS 拦截，img/CSS 背景虽可加载但 JSON 拿不到）。因此由
后端代理：服务端请求官方接口 → 归一化 → 内存缓存直出。

  GET /v1/bing
    1. 内存缓存未过 TTL（3h，官方每日 16:00 CST 更新，3h 足够新鲜）→ 直出；
    2. 未命中/过期 → 服务端抓官方接口（idx=0&n=8 近 8 天）→ 归一化后缓存返回；
    3. 抓取失败且有过期缓存 → 回落 stale 旧数据（可用性优先于新鲜度）；
    4. 全失败 → 502（no-store；前端回落旧第三方接口 60s.viki.moe）。

响应带 Cache-Control: public, max-age=1800 —— 浏览器/中间层半小时内
零请求；壁纸地址为 bing.com/th?id=...（img/CSS 背景加载不受 CORS 限制）。
"""

from __future__ import annotations

import asyncio
import time
from typing import Any

import httpx2
from fastapi import APIRouter
from fastapi.responses import JSONResponse

from .core.logger import logger

router = APIRouter(tags=["bing"])

# --------------------------------------------------------------------------- #
# 配置
# --------------------------------------------------------------------------- #

BING_API = "https://www.bing.com/HPImageArchive.aspx"
"""Bing 官方每日壁纸接口（n=8 取近 8 天，mkt=zh-CN 中国市场）。"""

FETCH_TIMEOUT = 8.0
"""官方接口总超时（秒）。"""

CACHE_TTL = 3 * 3600
"""内存缓存 TTL：官方接口每日 16:00 CST 更新一次，3h 保证当天必刷到新图。"""

BROWSER_CACHE = "public, max-age=1800"
"""浏览器缓存半小时：一天之内 8 天列表基本不变，减少重复回源。"""

_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"

# --------------------------------------------------------------------------- #
# 内存缓存
# --------------------------------------------------------------------------- #

_cache_lock = asyncio.Lock()
_cache: tuple[float, list[dict[str, str]]] = (0.0, [])
"""(缓存写入时刻, 归一化壁纸列表)。TTL 过期后仅作 stale 回落数据源。"""

# --------------------------------------------------------------------------- #
# 归一化
# --------------------------------------------------------------------------- #

_BING_HOST = "https://www.bing.com"


def normalize_image(item: dict[str, Any]) -> dict[str, str] | None:
    """官方条目 → 归一化壁纸对象；url 缺失丢弃，字段全部字符串化兜底。

    分辨率体系（实测）：
      url   = urlbase + '_1920x1080.jpg'（官方 url 字段即此，含 rf/pid 参数）
      url4k = urlbase + '_UHD.jpg&pid=hp'（3840x2160，约 2~4MB）
      thumb = urlbase + '_400x240.jpg'（约 12KB，设置面板网格缩略图）
    """
    urlbase = item.get("urlbase")
    url = item.get("url")
    if not isinstance(urlbase, str) or not isinstance(url, str) or not url:
        return None
    # 官方 url 为相对路径（/th?id=...），统一补全绝对地址
    full = url if url.startswith("http") else _BING_HOST + url
    return {
        "title": str(item.get("title") or "Bing 每日壁纸"),
        "copyright": str(item.get("copyright") or ""),
        "url": full,
        "url4k": f"{_BING_HOST}{urlbase}_UHD.jpg&pid=hp",
        "thumb": f"{_BING_HOST}{urlbase}_400x240.jpg",
        # startdate 形如 20261130 → 2026-11-30
        "date": f"{str(item.get('startdate') or '')[:4]}-{str(item.get('startdate') or '')[4:6]}-{str(item.get('startdate') or '')[6:8]}",
    }


def normalize_payload(body: Any) -> list[dict[str, str]]:
    """校验官方响应并归一化为壁纸列表；结构异常抛 ValueError 由调用方转 502。"""
    images = (body if isinstance(body, dict) else {}).get("images")
    if not isinstance(images, list) or not images:
        raise ValueError("官方接口响应缺少 images 数组")
    out: list[dict[str, str]] = []
    for item in images[:8]:
        if isinstance(item, dict):
            normalized = normalize_image(item)
            if normalized:
                out.append(normalized)
    if not out:
        raise ValueError("官方接口 images 全部无法归一化")
    return out


# --------------------------------------------------------------------------- #
# 抓取
# --------------------------------------------------------------------------- #

async def _fetch_official() -> list[dict[str, str]]:
    """请求官方接口并归一化；网络失败/结构异常抛异常由路由统一处理。"""
    async with httpx2.AsyncClient(
        timeout=FETCH_TIMEOUT,
        headers={"User-Agent": _UA},
        follow_redirects=True,  # bing.com 站内 302 可信（官方接口偶发跳 cn.bing.com）
    ) as client:
        resp = await client.get(
            BING_API, params={"format": "js", "idx": "0", "n": "8", "mkt": "zh-CN"}
        )
        resp.raise_for_status()
        return normalize_payload(resp.json())


# --------------------------------------------------------------------------- #
# 路由
# --------------------------------------------------------------------------- #

@router.get("/v1/bing")
async def bing_wallpapers() -> JSONResponse:
    """近 8 天 Bing 每日壁纸列表（当日排首）。"""
    global _cache
    now = time.time()
    cached_at, cached_list = _cache
    if cached_list and now - cached_at < CACHE_TTL:
        return JSONResponse(
            content={"images": cached_list},
            headers={"Cache-Control": BROWSER_CACHE},
        )
    async with _cache_lock:  # 并发未命中合并为一次官方请求
        cached_at, cached_list = _cache
        now = time.time()
        if cached_list and now - cached_at < CACHE_TTL:
            return JSONResponse(content={"images": cached_list}, headers={"Cache-Control": BROWSER_CACHE})
        try:
            wallpapers = await _fetch_official()
            _cache = (time.time(), wallpapers)
            return JSONResponse(content={"images": wallpapers}, headers={"Cache-Control": BROWSER_CACHE})
        except Exception as exc:  # noqa: BLE001 —— 官方接口抖动/结构变更，回落 stale
            logger.warning(f"[bing] 官方接口抓取失败: {exc!r}")
            if cached_list:
                # stale 回落：浏览器层不缓存本次响应，便于下个请求窗口重试刷新
                return JSONResponse(
                    content={"images": cached_list},
                    headers={"Cache-Control": "no-store"},
                )
            return JSONResponse(
                content={"detail": "Bing 官方壁纸接口不可用"},
                status_code=502,
                headers={"Cache-Control": "no-store"},
            )
