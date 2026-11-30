"""article 读缓存实例（router / scheduler / service 共用）。

缓存实例集中在本模块，避免 router -> scheduler 与 scheduler -> router
的循环导入：写路径（scheduler 采集/聚合、service 落库）从这里拿实例
做失效，读路径（router 查询）从这里拿实例做 get_or_set。

TTL 运行期刷新：每次请求前调用 refresh_ttls()，让 reload_settings()
（测试/改配置重启进程）后新 TTL 立即生效；TTL<=0 时 TTLCache 自动
退化为直查（get_or_set 直接走工厂）。
"""

from __future__ import annotations

from .. import config
from ..core.cache import TTLCache

# 话题列表缓存：key=f"limit={limit}"；值=list[TopicItem dict]（generating 占位 False）
topics: TTLCache = TTLCache("article-topics", ttl_seconds=0, max_entries=16)

# 文章列表缓存：key=f"{event_id or 0}:{limit}"；值=list[Article dict]
articles: TTLCache = TTLCache("article-list", ttl_seconds=0, max_entries=64)


def refresh_ttls() -> None:
    """按当前 Settings 刷新各缓存 TTL（请求入口调用，代价可忽略）。"""
    topics.ttl_seconds = float(config.article_topics_cache_ttl())
    articles.ttl_seconds = float(config.article_list_cache_ttl())
