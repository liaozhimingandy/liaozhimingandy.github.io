"""favicon 固化接口测试（unittest + TestClient，不依赖真实网络/DNS）。

覆盖：host 文本校验（IP 字面量/端口/下划线拒绝）、DNS 私网段拒绝（SSRF）、
缓存命中直返（零网络）、抓取成功转存、抓取失败 404 no-store、
TTL 过期重抓失败回落旧缓存（stale）。
"""

from __future__ import annotations

import asyncio
import json
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock
from unittest.mock import AsyncMock

from fastapi.testclient import TestClient

from app import favicon
from main import app


def _client() -> TestClient:
    return TestClient(app)


class TestHostValidation(unittest.TestCase):
    """host 文本校验 fail-closed。"""

    def setUp(self) -> None:
        self.client = _client()

    def test_rejects_ip_literal(self) -> None:
        for host in ("127.0.0.1", "10.0.0.1", "169.254.1.1", "::1", "0.0.0.0"):
            resp = self.client.get("/v1/favicon", params={"host": host})
            # ::1 长度 3 被 Query(min_length=4) 挡为 422，其余为 400
            self.assertIn(resp.status_code, (400, 422), host)

    def test_rejects_port_credentials_underscore_single_label(self) -> None:
        for host in ("jd.com:8080", "user@jd.com", "bad_host.com", "localhost", "localhost.localdomain"):
            resp = self.client.get("/v1/favicon", params={"host": host})
            self.assertIn(resp.status_code, (400, 404), host)

    def test_accepts_public_domain_shape(self) -> None:
        # 形状合法但 DNS 不可达 → 404（非 400）
        resp = self.client.get("/v1/favicon", params={"host": "no-such-domain-abcxyz.example.com"})
        self.assertEqual(resp.status_code, 404)


class TestSsrfDnsGuard(unittest.TestCase):
    """DNS 解析出私网地址一律拒绝。"""

    def setUp(self) -> None:
        self.client = _client()

    def test_rejects_private_resolution(self) -> None:
        import ipaddress

        private = {ipaddress.ip_address("10.1.2.3")}
        with mock.patch.object(favicon, "_resolve_addresses", AsyncMock(return_value=private)):
            resp = self.client.get("/v1/favicon", params={"host": "intranet.example.com"})
        self.assertEqual(resp.status_code, 400)

    def test_rejects_loopback_and_link_local(self) -> None:
        import ipaddress

        for addr in ("127.0.0.1", "169.254.169.254"):
            with mock.patch.object(
                favicon, "_resolve_addresses", AsyncMock(return_value={ipaddress.ip_address(addr)})
            ):
                resp = self.client.get("/v1/favicon", params={"host": "evil.example.com"})
            self.assertEqual(resp.status_code, 400)


class TestFaviconServing(unittest.TestCase):
    """缓存/抓取/回落链路（mock 网络，临时目录缓存）。"""

    def setUp(self) -> None:
        self.client = _client()
        self.tmp = tempfile.TemporaryDirectory()
        self.cache_dir = Path(self.tmp.name)
        # 全部用例不做真实 DNS / 真实出站请求
        patcher_dns = mock.patch.object(favicon, "assert_public_host", AsyncMock(return_value=None))
        patcher_dir = mock.patch.object(favicon, "favicon_cache_dir", return_value=self.cache_dir)
        patcher_dns.start()
        patcher_dir.start()
        self.addCleanup(patcher_dns.stop)
        self.addCleanup(patcher_dir.stop)

    def tearDown(self) -> None:
        favicon._per_host_locks.clear()
        self.tmp.cleanup()

    def test_sniff_image_type(self) -> None:
        """魔数嗅探：无 Content-Type 的站点 favicon 兜底判定。"""
        sniff = favicon.sniff_image_type
        self.assertEqual(sniff(b"\x89PNG\r\n\x1a\n" + b"rest"), "image/png")
        self.assertEqual(sniff(b"\xff\xd8\xff\xe0jpeg"), "image/jpeg")
        self.assertEqual(sniff(b"GIF89a"), "image/gif")
        self.assertEqual(sniff(b"RIFF\x00\x00\x00\x00WEBP"), "image/webp")
        self.assertEqual(sniff(b"\x00\x00\x01\x00\x01\x00"), "image/x-icon")
        self.assertEqual(sniff(b"<svg xmlns=..."), "image/svg+xml")
        self.assertIsNone(sniff(b"<html><body>403 Forbidden</body></html>"), "HTML 错误页必须拒绝")
        self.assertIsNone(sniff(b""), "空体拒绝")

    def _write_cache(
        self, host: str, body: bytes = b"icon-bytes", fetched_at: float | None = None,
        content_type: str = "image/png",
    ) -> None:
        bin_path, meta_path = favicon._cache_paths(host)
        bin_path.parent.mkdir(parents=True, exist_ok=True)
        bin_path.write_bytes(body)
        meta_path.write_text(json.dumps({
            "host": host,
            "content_type": content_type,
            "fetched_at": fetched_at if fetched_at is not None else time.time(),
        }), encoding="utf-8")

    def test_cache_hit_returns_without_network(self) -> None:
        self._write_cache("hit.example.com")
        with mock.patch.object(
            favicon, "fetch_candidates",
            AsyncMock(side_effect=AssertionError("network must not be hit")),
        ):
            resp = self.client.get("/v1/favicon", params={"host": "hit.example.com"})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.content, b"icon-bytes")
        self.assertEqual(resp.headers["x-favicon-source"], "cache")
        self.assertIn("immutable", resp.headers["cache-control"])

    def test_fetch_success_stores_cache(self) -> None:
        with mock.patch.object(
            favicon, "fetch_candidates", AsyncMock(return_value=(b"fresh-icon", "image/png"))
        ):
            resp = self.client.get("/v1/favicon", params={"host": "fresh.example.com"})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.content, b"fresh-icon")
        self.assertEqual(resp.headers["x-favicon-source"], "fetch")
        # 转存成功：下一次直接缓存命中
        resp2 = self.client.get("/v1/favicon", params={"host": "fresh.example.com"})
        self.assertEqual(resp2.headers["x-favicon-source"], "cache")

    def test_fetch_failure_returns_404_no_store(self) -> None:
        with mock.patch.object(favicon, "fetch_candidates", AsyncMock(return_value=None)):
            resp = self.client.get("/v1/favicon", params={"host": "dead.example.com"})
        self.assertEqual(resp.status_code, 404)
        self.assertIn("no-store", resp.headers.get("cache-control", ""))

    def test_expired_cache_falls_back_to_stale_when_refetch_fails(self) -> None:
        old = time.time() - 30 * 86400  # 30 天前，远超默认 TTL
        self._write_cache("stale.example.com", b"old-icon", fetched_at=old)
        with mock.patch.object(favicon, "fetch_candidates", AsyncMock(return_value=None)):
            resp = self.client.get("/v1/favicon", params={"host": "stale.example.com"})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.content, b"old-icon")
        self.assertEqual(resp.headers["x-favicon-source"], "stale")

    def test_expired_cache_refetch_success_replaces(self) -> None:
        old = time.time() - 30 * 86400
        self._write_cache("renew.example.com", b"old-icon", fetched_at=old)
        with mock.patch.object(
            favicon, "fetch_candidates", AsyncMock(return_value=(b"new-icon", "image/png"))
        ):
            resp = self.client.get("/v1/favicon", params={"host": "renew.example.com"})
        self.assertEqual(resp.content, b"new-icon")
        self.assertEqual(resp.headers["x-favicon-source"], "fetch")

    def test_placeholder_svg_detection(self) -> None:
        """favicon.im 的「灰圈+斜体 f」占位 SVG 必须被识别，正常 SVG logo 不误杀。"""
        fake = (
            b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
            b'<circle cx="50" cy="50" r="40" fill="#808080" />'
            b'<text x="50" y="65" font-size="50" fill="white" font-style="italic">f</text></svg>'
        )
        self.assertTrue(favicon.is_placeholder_icon(fake, "image/svg+xml"))
        real = b'<svg width="32" height="32" viewBox="0 0 32 32"><path d="M16 0C7 0 0 7 0 16"/></svg>'
        self.assertFalse(favicon.is_placeholder_icon(real, "image/svg+xml"))
        self.assertFalse(favicon.is_placeholder_icon(fake, "image/png"))
        self.assertFalse(favicon.is_placeholder_icon(b"<html>403</html>", "image/svg+xml"))

    def test_cached_placeholder_is_ignored_and_refetched(self) -> None:
        """历史版本固化的假图不再命中，本次请求重新抓真实图标。"""
        fake = (
            b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
            b'<circle cx="50" cy="50" r="40" fill="#808080" />'
            b'<text font-style="italic">f</text></svg>'
        )
        self._write_cache("fake.example.com", fake, content_type="image/svg+xml")
        with mock.patch.object(
            favicon, "fetch_candidates", AsyncMock(return_value=(b"real-icon", "image/png"))
        ):
            resp = self.client.get("/v1/favicon", params={"host": "fake.example.com"})
        self.assertEqual(resp.content, b"real-icon")
        self.assertEqual(resp.headers["x-favicon-source"], "fetch")

    def test_candidates_are_fetched_concurrently_and_placeholder_skipped(self) -> None:
        """候选并发抓取；favicon.im 占位图被跳过，取下一个有效图标。"""
        fake = (
            b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
            b'<circle cx="50" r="40" fill="#808080" /><text font-style="italic">f</text></svg>'
        )
        calls: list[str] = []

        async def fake_fetch(url: str) -> tuple[bytes, str] | None:
            calls.append(url)
            if "favicon.im" in url:
                return fake, "image/svg+xml"
            if "apple-touch-icon" in url:
                return b"apple-icon", "image/png"
            return None

        with mock.patch.object(favicon, "_fetch_one", side_effect=fake_fetch):
            result = asyncio.run(favicon.fetch_candidates("a.example.com"))
        self.assertEqual(result, (b"apple-icon", "image/png"))
        # 固定候选 + 子域的父域兜底候选
        self.assertEqual(len(calls), len(favicon.FAVICON_CANDIDATE_TEMPLATES) + 1)
        self.assertTrue(any("apple-touch-icon" in u for u in calls))
        self.assertTrue(any("icons.duckduckgo.com" in u for u in calls))
        self.assertTrue(any("a.favicon.im/example.com" in u for u in calls))

    def test_parent_host_for_subdomain_fallback(self) -> None:
        self.assertEqual(favicon.parent_host("login.123pan.com"), "123pan.com")
        self.assertIsNone(favicon.parent_host("gptibo.com"))


if __name__ == "__main__":
    unittest.main()
