"""进程内 TTL 缓存：读多写少、变化不频繁的查询结果复用。

设计要点：
  - 单条记录不可变（dataclass(frozen=True)），缓存命中不会拿到可被调用方
    意外篡改的对象；列表/字典等仍需调用方自行约定只读使用。
  - 时钟用 time.monotonic，不受系统时间回拨影响。
  - get_or_set 的工厂协程在事件循环内执行；同一 key 并发首查时
    （single-flight）只放一个协程进工厂，其余共享同一次结果，
    避免缓存击穿时并发打到数据库。
  - 失效靠 invalidate()/clear() 显式触发；写路径（采集/聚合/生成落库）
    完成后调用，让新数据立即可见而不是等 TTL 过期。
  - 纯进程内存实现，多 worker 部署时各进程独立缓存——对本项目
    "变化少、容忍秒级延迟" 的读场景足够，无需引入 Redis。

用法：
    from ..core.cache import TTLCache
    topics_cache: TTLCache = TTLCache("topics", ttl_seconds=60)
    data = await topics_cache.get_or_set(key, factory)
    topics_cache.invalidate(key)
"""

from __future__ import annotations

import asyncio
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any, Generic, TypeVar

T = TypeVar("T")

__all__ = ["CacheEntry", "TTLCache"]


@dataclass(frozen=True, slots=True)
class CacheEntry:
    """单条缓存记录：值 + 过期时间点（monotonic 秒）。"""

    value: Any
    expires_at: float

    def expired(self, now: float) -> bool:
        return now >= self.expires_at


class TTLCache(Generic[T]):
    """带 TTL 与 single-flight 的进程内异步缓存。

    参数:
        name: 缓存名（日志/调试标识，不同业务各用一个实例）。
        ttl_seconds: 存活秒数；<=0 表示禁用缓存（get_or_set 直接走工厂）。
        max_entries: 容量上限，超限后按最旧过期时间淘汰，防内存无限增长。
    """

    def __init__(self, name: str, ttl_seconds: float, max_entries: int = 256) -> None:
        self.name = name
        self.ttl_seconds = float(ttl_seconds)
        self.max_entries = max(1, int(max_entries))
        self._entries: dict[str, CacheEntry] = {}
        # single-flight：同一 key 的并发 get_or_set 共享同一个工厂协程
        self._inflight: dict[str, asyncio.Task[T]] = {}
        self._lock = asyncio.Lock()

    # ---------------------------------------------------------------- 查询

    def get(self, key: str) -> T | None:
        """命中且未过期返回值；否则返回 None（调用方无法区分未命中与缓存 None）。"""
        entry = self._entries.get(key)
        if entry is None:
            return None
        if entry.expired(time.monotonic()):
            self._entries.pop(key, None)
            return None
        return entry.value  # type: ignore[no-any-return]

    async def get_or_set(
        self,
        key: str,
        factory: Callable[[], Awaitable[T]],
    ) -> T:
        """命中直接返回；未命中执行工厂协程并缓存。

        并发首查同一 key 时只有第一个协程真正执行工厂（single-flight），
        其余协程等待并共享结果；工厂失败不缓存，下次重试。
        """
        if self.ttl_seconds <= 0:  # 显式禁用：永远直查
            return await factory()

        cached = self.get(key)
        if cached is not None:
            return cached

        created = False
        async with self._lock:
            task = self._inflight.get(key)
            if task is None:
                # 第一个到达的协程创建工厂任务（锁内只做登记，不 await，
                # 避免持锁等待把其他 key 的未命中查询也串行化）
                task = asyncio.ensure_future(factory())
                self._inflight[key] = task
                created = True
        # 锁外共享等待：后续到达的协程与首个协程等同一个工厂任务
        try:
            value = await task
        except BaseException:
            # 工厂失败不缓存；仅创建者清理 inflight，让下一次请求重新重试
            if created:
                async with self._lock:
                    if self._inflight.get(key) is task:
                        self._inflight.pop(key, None)
            raise
        if created:
            async with self._lock:
                if self._inflight.get(key) is task:
                    self._inflight.pop(key, None)
            self._store(key, value)
        return value

    # ---------------------------------------------------------------- 写入/失效

    def set(self, key: str, value: T) -> None:
        """显式写入（TTL 从现在起算）。"""
        self._store(key, value)

    def invalidate(self, key: str) -> None:
        """失效单个 key；写路径落库后调用，让新数据立即可见。"""
        self._entries.pop(key, None)

    def clear(self) -> None:
        """清空本缓存全部 key。"""
        self._entries.clear()

    # ---------------------------------------------------------------- 内部

    def _store(self, key: str, value: T) -> None:
        if len(self._entries) >= self.max_entries:
            self._evict_one()
        self._entries[key] = CacheEntry(
            value=value, expires_at=time.monotonic() + self.ttl_seconds)

    def _evict_one(self) -> None:
        """容量满：先清已过期项，仍满则淘汰最早过期的项。"""
        now = time.monotonic()
        expired = [k for k, e in self._entries.items() if e.expired(now)]
        for k in expired:
            self._entries.pop(k, None)
        if expired or not self._entries:
            return
        oldest = min(self._entries, key=lambda k: self._entries[k].expires_at)
        self._entries.pop(oldest, None)
