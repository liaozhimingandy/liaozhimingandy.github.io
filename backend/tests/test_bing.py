"""Bing 每日壁纸代理测试（/v1/bing）。

覆盖：官方响应归一化（相对路径补全 / UHD / 缩略图 / 日期格式化）、
结构异常拒收、内存缓存直出零回源、官方失败回落 stale、全失败 502。
官方出站请求一律 mock（AsyncClient.get 打桩），不打真实网络。
"""

from __future__ import annotations

import unittest
from typing import Any
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app import bing
from main import app

_OFFICIAL_BODY: dict[str, Any] = {
    "images": [
        {
            "startdate": "20261130",
            "url": "/th?id=OHR.a_ZH-CN1_1920x1080.jpg&rf=LaDigue_1920x1080.jpg&pid=hp",
            "urlbase": "/th?id=OHR.a_ZH-CN1",
            "copyright": "帝企鹅，南极洲 (© x)",
            "title": "帝企鹅的家园",
        },
        {
            "startdate": "20261129",
            "url": "/th?id=OHR.b_ZH-CN2_1920x1080.jpg",
            "urlbase": "/th?id=OHR.b_ZH-CN2",
            "copyright": "奎雷英，苏格兰 (© y)",
            "title": "天空之岛",
        },
    ]
}


def _patch_fetch(body: dict[str, Any] | Exception) -> Any:
    """打桩 _fetch_official：成功返回归一化列表 / 失败抛异常。"""
    if isinstance(body, Exception):
        return patch.object(bing, "_fetch_official", AsyncMock(side_effect=body))
    return patch.object(bing, "_fetch_official", AsyncMock(return_value=bing.normalize_payload(body)))


class TestNormalize(unittest.TestCase):
    """官方条目归一化（纯函数，零网络）。"""

    def test_relative_url_completed(self) -> None:
        item = _OFFICIAL_BODY["images"][0]
        out = bing.normalize_image(item)
        assert out is not None
        self.assertTrue(out["url"].startswith("https://www.bing.com/th?id=OHR.a_ZH-CN1_1920x1080.jpg"))
        self.assertEqual(out["url4k"], "https://www.bing.com/th?id=OHR.a_ZH-CN1_UHD.jpg&pid=hp")
        self.assertEqual(out["thumb"], "https://www.bing.com/th?id=OHR.a_ZH-CN1_400x240.jpg")
        self.assertEqual(out["date"], "2026-11-30")
        self.assertEqual(out["title"], "帝企鹅的家园")

    def test_drops_items_without_urlbase(self) -> None:
        self.assertIsNone(bing.normalize_image({"url": "/th?id=x.jpg"}))
        self.assertIsNone(bing.normalize_image({"urlbase": "/th?id=x"}))

    def test_payload_rejects_bad_structure(self) -> None:
        for bad in ({}, {"images": []}, {"images": [{"foo": 1}]}):
            with self.assertRaises(ValueError):
                bing.normalize_payload(bad)


class TestRoute(unittest.TestCase):
    """路由链路：缓存直出 / 失败回落 / 全失败 502（官方请求打桩）。"""

    def setUp(self) -> None:
        self.client = TestClient(app)
        bing._cache = (0.0, [])  # 每个用例重置缓存

    def tearDown(self) -> None:
        bing._cache = (0.0, [])

    def test_fetch_and_cache(self) -> None:
        with _patch_fetch(_OFFICIAL_BODY):
            resp = self.client.get("/v1/bing")
        self.assertEqual(resp.status_code, 200)
        images = resp.json()["images"]
        self.assertEqual(len(images), 2)
        self.assertEqual(images[0]["title"], "帝企鹅的家园")
        self.assertIn("max-age=1800", resp.headers["cache-control"])
        # 缓存命中：第二次零回源（打桩移除后仍 200）
        resp2 = self.client.get("/v1/bing")
        self.assertEqual(resp2.status_code, 200)
        self.assertEqual(resp2.json()["images"], images)

    def test_stale_fallback(self) -> None:
        with _patch_fetch(_OFFICIAL_BODY):
            self.client.get("/v1/bing")
        # 缓存过期（TTL 3h）+ 官方失败 → 回落 stale 列表
        bing._cache = (bing.time.time() - bing.CACHE_TTL - 10, bing._cache[1])
        with _patch_fetch(Exception("bing down")):
            resp = self.client.get("/v1/bing")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(resp.json()["images"]), 2)
        self.assertIn("no-store", resp.headers["cache-control"])

    def test_total_failure_502(self) -> None:
        with _patch_fetch(Exception("bing down")):
            resp = self.client.get("/v1/bing")
        self.assertEqual(resp.status_code, 502)


if __name__ == "__main__":
    unittest.main()
