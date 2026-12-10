"""favicon 服务端固化抓取（方案 A，对齐 itab「图标固化 OSS」思路）。

背景：前端多源候选链（favicon.im → cccyun → 站点直连 → Google s2）受浏览器
CORS / 用户网络 / 第三方服务存活影响，长尾域名仍会失败。itab 的做法是服务端
一次性抓取图标转存自家图床，前端直连自家域名，加载永远稳定。本模块以 FastAPI
实现同等能力（无对象存储依赖，磁盘缓存即可）：

  GET /v1/favicon?host=jd.com
    1. 磁盘缓存命中且未过 TTL → 直接返回字节（Cache-Control 7 天 immutable）；
    2. 未命中（或 TTL 过期重抓）→ 并发抓取聚合源链 → 成功转存磁盘并返回；
    3. 全部失败 → 404（no-store；前端回退自身多源链，浏览器层 IndexedDB 固化
       继续作为第三层兜底）。

占位假图防护：favicon.im 对未知域名返回一张 200 的「灰圈 + 斜体 f」SVG
（浏览器会显示成字母 f 并被前端固化）。抓取与缓存读取都会识别并丢弃这类图，
避免假图被 7 天 immutable 缓存毒化。

SSRF 防护（本接口会按用户输入发起出站请求，必须 fail-closed）：
  - host 必须匹配公网域名白名单正则（拒绝 IP 字面量 / 端口 / 凭证 / 下划线）；
  - DNS 解析出的全部地址拒绝私网 / 环回 / 链路本地 / 保留 / 组播段；
  - 抓取一律 follow_redirects=False，杜绝 3xx 跳转绕过校验访问内网；
  - 响应必须 image/*、≤512KB、总超时 5s。

并发防重：同 host 并发请求合并为一次抓取（per-host asyncio.Lock），
避免缓存未热时的高并发穿透打爆出站配额。
"""

from __future__ import annotations

import asyncio
import hashlib
import ipaddress
import json
import re
import socket
import time
from pathlib import Path
from typing import Any

import httpx2
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response

from .core.config import BACKEND_DIR, get_settings
from .core.logger import logger

router = APIRouter(tags=["favicon"])

# --------------------------------------------------------------------------- #
# 配置
# --------------------------------------------------------------------------- #

MAX_ICON_BYTES = 512 * 1024
FETCH_TIMEOUT = 5.0
IMMUTABLE_CACHE = "public, max-age=604800, immutable"

# 公网域名白名单：至少两个标签、TLD 纯字母；天然拒绝 IPv4/IPv6 字面量、
# 端口、用户信息、下划线（SSRF 第一道闸，纯文本校验零成本）。
_HOST_RE = re.compile(
    r"^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$"
)


def favicon_cache_dir() -> Path:
    configured = get_settings().AP_FAVICON_CACHE_DIR.strip()
    return Path(configured) if configured else BACKEND_DIR / "data" / "favicons"


def favicon_ttl_seconds() -> int:
    return max(1, get_settings().AP_FAVICON_TTL_DAYS) * 86400


# --------------------------------------------------------------------------- #
# SSRF 校验
# --------------------------------------------------------------------------- #

def validate_host(host: str) -> str:
    """校验并规范化 host；非法一律 400 fail-closed。返回小写域名。"""
    normalized = host.strip().lower().rstrip(".")
    if not _HOST_RE.match(normalized):
        raise HTTPException(status_code=400, detail="invalid host")
    return normalized


async def _resolve_addresses(host: str) -> set[ipaddress.IPv4Address | ipaddress.IPv6Address]:
    loop = asyncio.get_running_loop()
    infos = await loop.run_in_executor(
        None, lambda: socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    )
    return {ipaddress.ip_address(info[4][0]) for info in infos}


def _assert_public_addresses(addresses: set[ipaddress.IPv4Address | ipaddress.IPv6Address]) -> None:
    for ip in addresses:
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_reserved
            or ip.is_multicast
            or ip.is_unspecified
        ):
            raise HTTPException(status_code=400, detail="host resolves to non-public address")


async def assert_public_host(host: str) -> None:
    """DNS 解析校验：所有解析结果必须是公网地址（SSRF 第二道闸）。"""
    try:
        addresses = await _resolve_addresses(host)
    except OSError as exc:
        raise HTTPException(status_code=404, detail="host not resolvable") from exc
    if not addresses:
        raise HTTPException(status_code=404, detail="host not resolvable")
    _assert_public_addresses(addresses)


# --------------------------------------------------------------------------- #
# 抓取
# --------------------------------------------------------------------------- #

def sniff_image_type(body: bytes) -> str | None:
    """按魔数嗅探图片类型：部分站点 favicon.ico 不带 Content-Type 头，
    仅凭响应头前缀校验会误杀（实测 docs.qq.com 直连 200 但无 Content-Type）。"""
    if body.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if body.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if body.startswith(b"GIF8"):
        return "image/gif"
    if body.startswith(b"RIFF") and body[8:12] == b"WEBP":
        return "image/webp"
    if body[:4] in (b"\x00\x00\x01\x00", b"\x00\x00\x02\x00"):
        return "image/x-icon"
    if body.lstrip()[:4] in (b"<svg", b"<?xm") or body.lstrip().startswith(b"<!DOCTYPE svg"):
        return "image/svg+xml"
    return None


def is_placeholder_icon(body: bytes, content_type: str) -> bool:
    """识别聚合源的默认占位图（尤其 favicon.im 的「灰圈 + 斜体 f」SVG）。

    这类图 HTTP 200 + image/*，魔数嗅探完全合法，但并不是站点真实图标。
    特征来自实测响应：<circle> 灰底 + <text> 单个 f/viewBox 100x100。
    只对小体积 SVG 生效，避免误杀站点自己的正规 SVG logo。
    """
    if not content_type.startswith("image/svg+xml") or len(body) > 4096:
        return False
    head = body[:4096].decode("utf-8", "ignore").lower()
    if "<svg" not in head:
        return False
    if "<circle" in head and "<text" in head and re.search(r">\s*f\s*<", head):
        return True
    if 'viewbox="0 0 100 100"' in head and "#808080" in head:
        return True
    return False


async def _fetch_one(url: str) -> tuple[bytes, str] | None:
    """抓单个候选：不跟随重定向、限图片内容、限量 512KB。失败返回 None（不抛）。

    content_type 判定：响应头是 image/* 直接用；缺失或非 image 前缀时按魔数
    嗅探兜底（嗅探不出即拒绝，杜绝把 HTML 错误页当图标转存）。"""
    try:
        async with httpx2.AsyncClient(
            follow_redirects=False, timeout=FETCH_TIMEOUT, headers={"User-Agent": "Mozilla/5.0 (AP favicon)"}
        ) as client:
            async with client.stream("GET", url) as resp:
                if resp.status_code != 200:
                    return None
                body = bytearray()
                async for chunk in resp.aiter_bytes(64 * 1024):
                    body.extend(chunk)
                    if len(body) > MAX_ICON_BYTES:
                        return None
                if not body:
                    return None
                content_type = resp.headers.get("content-type", "").split(";")[0].strip().lower()
                if not content_type.startswith("image/"):
                    sniffed = sniff_image_type(bytes(body[:64]))
                    if not sniffed:
                        return None
                    content_type = sniffed
                if is_placeholder_icon(bytes(body), content_type):
                    return None
                return bytes(body), content_type
    except Exception:  # noqa: BLE001 —— 抓取链任何失败都只是「换下一候选」
        return None


# 聚合源链：favicon.im 高清优先（后端过滤其占位图），再补直连苹果图标 / ico /
# svg / 国内 cccyun / DuckDuckGo / Google。全部由已校验的公网 host 拼出。
# 注意：favicon.im 根域会 302 到 a.favicon.im，而抓取为避免 SSRF 不跟随重定向，
# 因此直接请求 a.favicon.im，避免这一条候选永远拿不到 200。
FAVICON_CANDIDATE_TEMPLATES = (
    "https://a.favicon.im/{host}?larger=true",
    "https://{host}/apple-touch-icon.png",
    "https://{host}/favicon.ico",
    "https://{host}/favicon.svg",
    "https://favicon.cccyun.cc/{host}",
    "https://icons.duckduckgo.com/ip3/{host}.ico",
    "https://www.google.com/s2/favicons?domain={host}&sz=128",
)


def parent_host(host: str) -> str | None:
    """返回末两级父域；对 a.b.c 这类子域用于最后兜底品牌图标。"""
    labels = host.split(".")
    return ".".join(labels[-2:]) if len(labels) > 2 else None


async def fetch_candidates(host: str) -> tuple[bytes, str] | None:
    """并发抓取全部候选，按优先级返回第一个有效图标（占位图已由 _fetch_one 过滤）。

    并发而非串行：慢站点的 5s 超时不再累加成 30s 首图标延迟；per-host 锁与
    7 天缓存保证 misses 不会反复打爆出站配额。
    """
    urls = [template.format(host=host) for template in FAVICON_CANDIDATE_TEMPLATES]
    parent = parent_host(host)
    if parent:
        # 子域常没有独立图标（如 login.123pan.com）；父域品牌图通常可用。
        # 只把父域作为第三方聚合源的查询参数，不直接请求父域站点，避免新增 SSRF 面。
        urls.append(f"https://a.favicon.im/{parent}?larger=true")
    results = await asyncio.gather(*(_fetch_one(url) for url in urls), return_exceptions=True)
    for result in results:
        # _fetch_one 已过滤一次；这里再兜一层，避免 mock/代理层绕过导致假图被固化
        if isinstance(result, tuple) and result[0] and not is_placeholder_icon(result[0], result[1]):
            return result
    return None


# --------------------------------------------------------------------------- #
# 磁盘缓存
# --------------------------------------------------------------------------- #

def _cache_paths(host: str) -> tuple[Path, Path]:
    digest = hashlib.sha256(host.encode()).hexdigest()[:40]
    base = favicon_cache_dir()
    return base / f"{digest}.bin", base / f"{digest}.json"


def _load_cache(host: str, ignore_ttl: bool = False) -> tuple[bytes, str] | None:
    """读取缓存；ignore_ttl=True 用于「过期重抓失败回落旧文件」的可用性兜底。"""
    bin_path, meta_path = _cache_paths(host)
    try:
        meta: dict[str, Any] = json.loads(meta_path.read_text(encoding="utf-8"))
        if meta.get("host") != host:
            return None
        if not ignore_ttl and time.time() - float(meta.get("fetched_at", 0)) > favicon_ttl_seconds():
            return None
        body = bin_path.read_bytes()
        if not body:
            return None
        content_type = str(meta.get("content_type") or "image/png")
        # 历史版本可能固化过 favicon.im 的假图：读取时也拦截，让本次请求重抓真实图标
        if is_placeholder_icon(body, content_type):
            return None
        return body, content_type
    except (OSError, ValueError, json.JSONDecodeError):
        return None


def _store_cache(host: str, body: bytes, content_type: str) -> None:
    bin_path, meta_path = _cache_paths(host)
    try:
        bin_path.parent.mkdir(parents=True, exist_ok=True)
        bin_path.write_bytes(body)
        meta_path.write_text(
            json.dumps({"host": host, "content_type": content_type, "fetched_at": time.time()}),
            encoding="utf-8",
        )
    except OSError as exc:  # 缓存写失败不影响本次响应
        logger.warning("[favicon] cache write failed for %s: %s", host, exc)


# --------------------------------------------------------------------------- #
# 接口
# --------------------------------------------------------------------------- #

_per_host_locks: dict[str, asyncio.Lock] = {}


@router.get("/v1/favicon")
async def get_favicon(host: str = Query(min_length=4, max_length=253)) -> Response:
    normalized = validate_host(host)
    await assert_public_host(normalized)

    cached = _load_cache(normalized)
    if cached:
        body, content_type = cached
        return Response(
            content=body,
            media_type=content_type,
            headers={"Cache-Control": IMMUTABLE_CACHE, "X-Favicon-Source": "cache"},
        )

    # 同 host 并发合并：拿到锁的抓取，其余等待后直接读缓存
    lock = _per_host_locks.setdefault(normalized, asyncio.Lock())
    async with lock:
        cached = _load_cache(normalized)
        if cached:
            body, content_type = cached
            return Response(
                content=body,
                media_type=content_type,
                headers={"Cache-Control": IMMUTABLE_CACHE, "X-Favicon-Source": "cache"},
            )

        result = await fetch_candidates(normalized)
        if not result:
            # 重抓失败回落过期旧缓存（有总比没有强，下次请求再试重抓）；
            # 从未有缓存才 404 no-store（浏览器不缓存失败结论，前端失败缓存自管节奏）
            stale = _load_cache(normalized, ignore_ttl=True)
            if stale:
                body, content_type = stale
                return Response(
                    content=body,
                    media_type=content_type,
                    headers={"Cache-Control": IMMUTABLE_CACHE, "X-Favicon-Source": "stale"},
                )
            raise HTTPException(
                status_code=404,
                detail="favicon not available",
                headers={"Cache-Control": "no-store"},
            )

        body, content_type = result
        _store_cache(normalized, body, content_type)
        return Response(
            content=body,
            media_type=content_type,
            headers={"Cache-Control": IMMUTABLE_CACHE, "X-Favicon-Source": "fetch"},
        )
