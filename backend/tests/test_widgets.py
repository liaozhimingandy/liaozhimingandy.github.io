"""小组件发布 API 契约测试：草稿包 → 上传版本 → 发布 → 公开目录/脚本权限。"""

from __future__ import annotations

import asyncio
import unittest

from tests.helpers import USER_A, USER_B, api_client, user_headers

SCRIPT = "export default class extends HTMLElement { connectedCallback(){ this.textContent='hi' } }\ncustomElements.define('x-demo-widget', this.constructor)"


class TestWidgetPublish(unittest.TestCase):
    def test_create_version_publish_catalog_and_script_permissions(self) -> None:
        with api_client() as c:
            created = c.post("/v1/widgets/", headers=user_headers(USER_A), json={
                "slug": "demo-widget",
                "name": "演示组件",
                "description": "测试用",
                "visibility": "private",
            })
            self.assertEqual(created.status_code, 200, created.text)
            widget_id = created.json()["item"]["id"]

            dup = c.post("/v1/widgets/", headers=user_headers(USER_A), json={
                "slug": "demo-widget", "name": "重复",
            })
            self.assertEqual(dup.status_code, 409)

            bad_tag = c.post(f"/v1/widgets/{widget_id}/versions/", headers=user_headers(USER_A), json={
                "manifest": {"tag": "nodash"}, "script": SCRIPT,
            })
            self.assertEqual(bad_tag.status_code, 422)

            draft = c.post(f"/v1/widgets/{widget_id}/versions/", headers=user_headers(USER_A), json={
                "manifest": {"name": "演示组件", "tag": "x-demo-widget", "defaultSize": "small",
                             "permissions": ["storage", "clipboard"]},
                "script": SCRIPT, "publish": False,
            })
            self.assertEqual(draft.status_code, 200, draft.text)
            self.assertEqual(draft.json()["item"]["version"], 1)
            self.assertEqual(draft.json()["item"]["status"], "draft")

            # 连续保存草稿：版本号必须递增，不能撞 (widget_id, version) 唯一约束
            draft2 = c.post(f"/v1/widgets/{widget_id}/versions/", headers=user_headers(USER_A), json={
                "manifest": {"name": "演示组件", "tag": "x-demo-widget-v2"},
                "script": SCRIPT, "publish": False,
            })
            self.assertEqual(draft2.status_code, 200, draft2.text)
            self.assertEqual(draft2.json()["item"]["version"], 2)

            # 草稿脚本只有作者能读
            self.assertEqual(
                c.get(f"/v1/widgets/{widget_id}/versions/1/script/", headers=user_headers(USER_B)).status_code,
                404,
            )
            self.assertEqual(
                c.get(f"/v1/widgets/{widget_id}/versions/1/script/", headers=user_headers(USER_A)).status_code,
                200,
            )

            # 发布 + 改为 public 后才进入公开目录，匿名可下载脚本
            patched = c.patch(f"/v1/widgets/{widget_id}/", headers=user_headers(USER_A), json={
                "visibility": "public",
            })
            self.assertEqual(patched.status_code, 200)
            published = c.post(f"/v1/widgets/{widget_id}/versions/1/publish/", headers=user_headers(USER_A))
            self.assertEqual(published.status_code, 200)
            self.assertEqual(published.json()["package"]["latest_version"], 1)

            catalog = c.get("/v1/widgets/catalog/")
            self.assertEqual(catalog.status_code, 200)
            slugs = {item["slug"] for item in catalog.json()["items"]}
            self.assertIn("demo-widget", slugs)

            script = c.get(f"/v1/widgets/{widget_id}/versions/1/script/")
            self.assertEqual(script.status_code, 200)
            self.assertIn("x-demo-widget", script.text)
            self.assertTrue(script.headers["X-Widget-SHA256"])

    def test_widget_sfc_source_can_be_published(self) -> None:
        sfc = (
            "<template><div>hi</div></template>\n"
            "<script>export default { state() { return {} } }</script>\n"
            "<manifest>{\"tag\":\"also-sfc-demo\"}</manifest>\n"
            "<style>:host{display:block}</style>"
        )
        with api_client() as c:
            created = c.post("/v1/widgets/", headers=user_headers(USER_A), json={
                "slug": "sfc-demo-widget", "name": "SFC 组件",
            })
            self.assertEqual(created.status_code, 200, created.text)
            widget_id = created.json()["item"]["id"]
            accepted = c.post(f"/v1/widgets/{widget_id}/versions/", headers=user_headers(USER_A), json={
                "manifest": {"tag": "also-sfc-demo", "defaultSize": "medium"},
                "script": sfc, "publish": True,
            })
            self.assertEqual(accepted.status_code, 200, accepted.text)
            self.assertEqual(accepted.json()["item"]["status"], "published")

            rejected = c.post(f"/v1/widgets/{widget_id}/versions/", headers=user_headers(USER_A), json={
                "manifest": {"tag": "also-sfc-demo-v2"},
                "script": "console.log('</script>')",
            })
            self.assertEqual(rejected.status_code, 422, rejected.text)
            self.assertEqual(rejected.json()["error"], "INVALID_SCRIPT")

    def test_system_catalog_reads_backend_widgets_and_excludes_community_catalog(self) -> None:
        async def _seed() -> None:
            from app.core.database import session_factory
            from app.widgets.seed import seed_system_widgets

            async with session_factory()() as session:
                await seed_system_widgets(session)

        with api_client() as c:
            asyncio.run(_seed())
            system = c.get("/v1/widgets/system/")
            self.assertEqual(system.status_code, 200, system.text)
            items = {item["slug"]: item for item in system.json()["items"]}
            self.assertIn("system-note", items)
            self.assertIn("system-hotsearch", items)
            self.assertNotIn("system-clock", items)
            self.assertNotIn("system-offwork", items)
            self.assertNotIn("system-weather", items)

            public = c.get("/v1/widgets/catalog/")
            self.assertEqual(public.status_code, 200)
            self.assertNotIn("system-note", {item["slug"] for item in public.json()["items"]})

            note = items["system-note"]
            script = c.get(
                f"/v1/widgets/{note['id']}/versions/{note['latest_version']}/script/",
            )
            self.assertEqual(script.status_code, 200)
            self.assertIn("<template>", script.text)
            self.assertTrue(script.headers["X-Widget-SHA256"])

    def test_owner_isolation_and_delete(self) -> None:
        with api_client() as c:
            created = c.post("/v1/widgets/", headers=user_headers(USER_A), json={
                "slug": "private-demo", "name": "私有",
            }).json()["item"]
            widget_id = created["id"]
            self.assertEqual(c.get(f"/v1/widgets/{widget_id}/", headers=user_headers(USER_B)).status_code, 404)
            self.assertEqual(c.delete(f"/v1/widgets/{widget_id}/", headers=user_headers(USER_B)).status_code, 404)
            self.assertEqual(c.delete(f"/v1/widgets/{widget_id}/", headers=user_headers(USER_A)).status_code, 200)
            self.assertEqual(c.get(f"/v1/widgets/{widget_id}/", headers=user_headers(USER_A)).status_code, 404)


if __name__ == "__main__":
    unittest.main()
