"""小组件发布 API 契约测试：草稿包 → 上传版本 → 发布 → 公开目录/脚本权限。"""

from __future__ import annotations

import asyncio
import unittest

from tests.helpers import USER_A, USER_B, api_client, user_headers

SCRIPT = "export default class extends HTMLElement { connectedCallback(){ this.textContent='hi' } }\ncustomElements.define('x-demo-widget', this.constructor)"
COMPILED = "/* precompiled */\nreturn { widget: class extends HTMLElement {}, manifest: { tag } }"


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
                "compiled": COMPILED,
            })
            self.assertEqual(draft.status_code, 200, draft.text)
            self.assertEqual(draft.json()["item"]["version"], 1)
            self.assertEqual(draft.json()["item"]["status"], "draft")
            self.assertTrue(draft.json()["item"]["has_compiled"])
            self.assertTrue(draft.json()["item"]["compiled_sha256"])
            self.assertGreater(draft.json()["item"]["compiled_size"], 0)

            # 完全相同的源码 + manifest 不重复生成版本
            same_draft = c.post(f"/v1/widgets/{widget_id}/versions/", headers=user_headers(USER_A), json={
                "manifest": {"name": "演示组件", "tag": "x-demo-widget", "defaultSize": "small",
                             "permissions": ["storage", "clipboard"]},
                "script": SCRIPT, "publish": False,
                "compiled": COMPILED,
            })
            self.assertEqual(same_draft.status_code, 200, same_draft.text)
            self.assertTrue(same_draft.json()["reused"])
            self.assertTrue(same_draft.json()["unchanged"])
            self.assertEqual(same_draft.json()["item"]["version"], 1)

            # 同一草稿点击发布：复用该版本，不额外生成 v2
            publish_same = c.post(f"/v1/widgets/{widget_id}/versions/", headers=user_headers(USER_A), json={
                "manifest": {"name": "演示组件", "tag": "x-demo-widget", "defaultSize": "small",
                             "permissions": ["storage", "clipboard"]},
                "script": SCRIPT, "publish": True,
                "compiled": COMPILED,
            })
            self.assertEqual(publish_same.status_code, 200, publish_same.text)
            self.assertTrue(publish_same.json()["reused"])
            self.assertFalse(publish_same.json()["unchanged"])
            self.assertEqual(publish_same.json()["item"]["version"], 1)
            self.assertEqual(publish_same.json()["item"]["status"], "published")
            self.assertEqual(publish_same.json()["package"]["latest_version"], 1)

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

            runtime = c.get(f"/v1/widgets/{widget_id}/versions/1/runtime/")
            self.assertEqual(runtime.status_code, 200)
            self.assertEqual(runtime.headers["X-Widget-Format"], "function")
            self.assertEqual(runtime.text, COMPILED)
            self.assertTrue(runtime.headers["X-Widget-Source-SHA256"])

            # 草稿（未发布）可返回源码供作者调试；正式组件不在客户端编译
            fallback = c.get(f"/v1/widgets/{widget_id}/versions/2/runtime/", headers=user_headers(USER_A))
            self.assertEqual(fallback.status_code, 200)
            self.assertEqual(fallback.headers["X-Widget-Format"], "sfc")
            self.assertIn("connectedCallback", fallback.text)

            # 没有预编译产物禁止发布，编译器只存在于 Widget Studio
            rejected_publish = c.post(
                f"/v1/widgets/{widget_id}/versions/2/publish/", headers=user_headers(USER_A),
            )
            self.assertEqual(rejected_publish.status_code, 422)
            self.assertEqual(rejected_publish.json()["error"], "COMPILED_REQUIRED")

            # 草稿后补交编译产物再发布
            published2 = c.post(
                f"/v1/widgets/{widget_id}/versions/2/publish/",
                headers=user_headers(USER_A),
                json={"compiled": COMPILED},
            )
            self.assertEqual(published2.status_code, 200, published2.text)
            self.assertTrue(published2.json()["item"]["has_compiled"])
            runtime2 = c.get(f"/v1/widgets/{widget_id}/versions/2/runtime/")
            self.assertEqual(runtime2.headers["X-Widget-Format"], "function")
            self.assertEqual(runtime2.text, COMPILED)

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
            no_compiled = c.post(f"/v1/widgets/{widget_id}/versions/", headers=user_headers(USER_A), json={
                "manifest": {"tag": "also-sfc-demo", "defaultSize": "medium"},
                "script": sfc, "publish": True,
            })
            self.assertEqual(no_compiled.status_code, 422, no_compiled.text)
            self.assertEqual(no_compiled.json()["error"], "COMPILED_REQUIRED")

            draft = c.post(f"/v1/widgets/{widget_id}/versions/", headers=user_headers(USER_A), json={
                "manifest": {"tag": "also-sfc-demo", "defaultSize": "medium"},
                "script": sfc, "publish": False,
            })
            self.assertEqual(draft.status_code, 200, draft.text)
            draft_version = draft.json()["item"]["version"]

            accepted = c.post(
                f"/v1/widgets/{widget_id}/versions/{draft_version}/publish/",
                headers=user_headers(USER_A),
                json={"compiled": COMPILED},
            )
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

            runtime = c.get(
                f"/v1/widgets/{note['id']}/versions/{note['latest_version']}/runtime/",
            )
            self.assertEqual(runtime.status_code, 200)
            self.assertEqual(runtime.headers["X-Widget-Format"], "function")
            self.assertTrue(runtime.headers["X-Widget-Source-SHA256"])
            self.assertIn("return { widget: __Widget, manifest: __manifest }", runtime.text)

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


class TestWidgetPrompt(unittest.TestCase):
    def test_prompt_endpoint_uses_cached_template_and_context(self) -> None:
        with api_client() as c:
            resp = c.post("/v1/widgets/prompt/", json={
                "slug": "demo-widget", "tag": "also-demo-widget",
                "source": "<template><div>hi</div></template>",
            })
            self.assertEqual(resp.status_code, 200, resp.text)
            self.assertIn("先等需求，不要立即写代码", resp.text)
            self.assertIn("slug: demo-widget", resp.text)
            self.assertIn("tag: also-demo-widget", resp.text)
            self.assertIn("<template><div>hi</div></template>", resp.text)
            self.assertTrue(resp.headers["X-Prompt-Template-SHA256"])
            self.assertEqual(resp.headers["Cache-Control"], "no-store")

            # 非法 slug/tag 不报错，收敛为可用默认值（提示词不是写接口）
            fallback = c.post("/v1/widgets/prompt/", json={"slug": "BAD SLUG", "tag": "Bad Tag"})
            self.assertEqual(fallback.status_code, 200, fallback.text)
            self.assertIn("slug: my-widget", fallback.text)
            self.assertIn("tag: also-my-widget", fallback.text)

    def test_auth_permission_is_accepted_in_manifest(self) -> None:
        with api_client() as c:
            widget_id = c.post("/v1/widgets/", headers=user_headers(USER_A), json={
                "slug": "auth-demo", "name": "登录态组件",
            }).json()["item"]["id"]
            resp = c.post(f"/v1/widgets/{widget_id}/versions/", headers=user_headers(USER_A), json={
                "manifest": {
                    "name": "登录态组件", "tag": "also-auth-demo", "defaultSize": "medium",
                    "permissions": ["auth", "storage"],
                },
                "script": SCRIPT, "publish": False,
            })
            self.assertEqual(resp.status_code, 200, resp.text)
            self.assertIn("auth", resp.json()["item"]["manifest"]["permissions"])


if __name__ == "__main__":
    unittest.main()
