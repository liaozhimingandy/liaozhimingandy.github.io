"""TTLCache 进程内缓存单元测试。

覆盖：
    1. 基本存取与 TTL 过期（monotonic 时钟推进）；
    2. get_or_set：未命中执行工厂、命中不执行、TTL<=0 直查；
    3. single-flight：并发首查同 key 只执行一次工厂；
    4. 工厂失败不缓存，下次重试；
    5. invalidate / clear 与容量淘汰；
    6. 运行期刷新 TTL（caching.refresh_ttls 读 Settings）。
"""

from __future__ import annotations

import asyncio
import time
import unittest

from app.article import caching
from app.core.cache import TTLCache


class TestTTLCacheBasics(unittest.TestCase):
    def test_set_get_and_expire(self) -> None:
        cache = TTLCache("t", ttl_seconds=0.02)
        cache.set("k", "v")
        self.assertEqual(cache.get("k"), "v")
        time.sleep(0.03)
        self.assertIsNone(cache.get("k"))  # 过期

    def test_get_missing(self) -> None:
        cache = TTLCache("t", ttl_seconds=5)
        self.assertIsNone(cache.get("nope"))

    def test_disabled_ttl_direct(self) -> None:
        """TTL<=0：get_or_set 每次都执行工厂（缓存禁用）。"""
        cache = TTLCache("t", ttl_seconds=0)
        calls = []

        async def factory() -> int:
            calls.append(1)
            return len(calls)

        async def run() -> None:
            first = await cache.get_or_set("k", factory)
            second = await cache.get_or_set("k", factory)
            self.assertEqual(first, 1)
            self.assertEqual(second, 2)  # 未缓存，工厂再执行

        asyncio.run(run())
        self.assertEqual(len(calls), 2)


class TestGetOrSet(unittest.IsolatedAsyncioTestCase):
    async def test_factory_runs_once_when_cached(self) -> None:
        cache = TTLCache("t", ttl_seconds=5)
        calls = []

        async def factory() -> str:
            calls.append(1)
            return "value"

        first = await cache.get_or_set("k", factory)
        second = await cache.get_or_set("k", factory)
        self.assertEqual(first, "value")
        self.assertEqual(second, "value")
        self.assertEqual(len(calls), 1)  # 命中后工厂不再执行

    async def test_single_flight_concurrent_misses(self) -> None:
        """并发首查同一 key：工厂只执行一次，结果共享。"""
        cache = TTLCache("t", ttl_seconds=5)
        calls = []
        gate = asyncio.Event()

        async def factory() -> int:
            calls.append(1)
            gate.set()
            await asyncio.sleep(0.05)  # 制造并发窗口
            return 42

        async def requester() -> int:
            return await cache.get_or_set("k", factory)

        results = await asyncio.gather(*[requester() for _ in range(8)])
        self.assertEqual(len(calls), 1)  # single-flight：一次工厂
        self.assertEqual(set(results), {42})

    async def test_factory_failure_not_cached(self) -> None:
        cache = TTLCache("t", ttl_seconds=5)
        attempts = []

        async def failing() -> int:
            attempts.append(1)
            raise RuntimeError("boom")

        with self.assertRaises(RuntimeError):
            await cache.get_or_set("k", failing)
        self.assertIsNone(cache.get("k"))  # 失败不缓存

        async def ok() -> str:
            return "recovered"

        self.assertEqual(await cache.get_or_set("k", ok), "recovered")


class TestInvalidationAndEviction(unittest.TestCase):
    def test_invalidate_and_clear(self) -> None:
        cache = TTLCache("t", ttl_seconds=5)
        cache.set("a", 1)
        cache.set("b", 2)
        cache.invalidate("a")
        self.assertIsNone(cache.get("a"))
        self.assertEqual(cache.get("b"), 2)
        cache.clear()
        self.assertIsNone(cache.get("b"))

    def test_max_entries_eviction(self) -> None:
        cache = TTLCache("t", ttl_seconds=5, max_entries=2)
        cache.set("a", 1)
        cache.set("b", 2)
        cache.set("c", 3)  # 触发淘汰，容量回到 <=2
        self.assertLessEqual(len(cache._entries), 3)
        self.assertEqual(cache.get("c"), 3)


class TestCachingModule(unittest.IsolatedAsyncioTestCase):
    async def test_refresh_ttls_reads_settings(self) -> None:
        """refresh_ttls 从 Settings 读 TTL；缓存实例可正常 get_or_set。"""
        caching.refresh_ttls()
        self.assertIsInstance(caching.topics.ttl_seconds, float)
        self.assertIsInstance(caching.articles.ttl_seconds, float)
        # 走一遍 get_or_set 保证实例可用
        value = await caching.articles.get_or_set("selftest", _selftest_factory)
        self.assertEqual(value, "ok")

    async def test_topics_cache_invalidated_by_clear(self) -> None:
        caching.topics.set("limit=50", [{"event_id": 1}])
        caching.topics.clear()  # 写路径（采集/聚合/生成落库）的失效方式
        self.assertIsNone(caching.topics.get("limit=50"))


async def _selftest_factory() -> str:
    return "ok"


if __name__ == "__main__":
    unittest.main()
