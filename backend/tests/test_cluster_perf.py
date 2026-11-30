"""cluster 纯函数单测：批量哈希/向量编码/余弦比较。

背景（性能回归守卫）：此前 _simhash_value/_encode 直接跑在事件循环上，
聚合任务（每 3 分钟一轮）会把 FastAPI 所有 HTTP 请求卡住数秒到数十秒
（首次还要加载 SentenceTransformer 模型），前端 15s fetch 超时批量报
"网络请求失败"。修复后这些 CPU 密集计算必须经 run_blocking 在线程池
执行——本文件同时验证计算结果的形状正确性。
"""

from __future__ import annotations

import unittest

from app.article import cluster


class TestSimhashValues(unittest.TestCase):
    def test_batch_consistent_with_single(self) -> None:
        titles = ["AI 大模型发布新版本", "AI大模型发布新版本", "", "iPhone 16 发布"]
        values = cluster._simhash_values(titles)
        self.assertEqual(len(values), len(titles))
        for value in values:
            self.assertIsInstance(value, int)
            self.assertGreaterEqual(value, 0)
            self.assertLessEqual(value, cluster._MASK64)
        # 近重复标题的 SimHash 海明距离应很小
        dist = cluster._hamming(values[0], values[1])
        self.assertLessEqual(dist, cluster.SIMHASH_FAST_MATCH)
        # 空标题哈希为 0
        self.assertEqual(values[2], 0)


class TestEncodeMany(unittest.TestCase):
    def test_missing_numpy_returns_none_list(self) -> None:
        """numpy 缺失（或模型不可用）时长度对齐、全部 None。"""
        if cluster.np is not None and cluster._get_model() is not None:
            self.skipTest("本机装了 numpy+sentence-transformers，跳过降级路径")
        out = cluster._encode_many(["标题A", "标题B"])
        self.assertEqual(len(out), 2)
        self.assertTrue(all(v is None for v in out))

    def test_empty_input(self) -> None:
        out = cluster._encode_many([])
        self.assertEqual(out, [])

    def test_batch_shapes(self) -> None:
        """模型可用时：向量维度一致且已归一化；空串位置为 None。"""
        if cluster.np is None or cluster._get_model() is None:
            self.skipTest("numpy/sentence-transformers 未安装，向量精判本就禁用")
        out = cluster._encode_many(["某公司发布新款 AI 芯片", "", "另一条新闻标题"])
        self.assertEqual(len(out), 3)
        self.assertIsNone(out[1])  # 空串不编码
        vectors = [v for v in out if v is not None]
        self.assertTrue(vectors)
        dim = vectors[0].shape[0]
        for v in vectors:
            self.assertEqual(v.shape[0], dim)
            # 已归一化：模长接近 1
            self.assertAlmostEqual(float(cluster.np.linalg.norm(v)), 1.0, places=5)


class TestCosinePair(unittest.TestCase):
    def test_none_inputs(self) -> None:
        self.assertIsNone(cluster._cosine_pair(None, None))
        self.assertIsNone(cluster._cosine_pair([1.0, 0.0], None))

    def test_identical_vectors_high_similarity(self) -> None:
        if cluster.np is None:
            self.skipTest("numpy 未安装")
        import numpy as np

        v = np.asarray([0.6, 0.8])
        self.assertAlmostEqual(cluster._cosine_pair(v, v), 1.0, places=6)

    def test_orthogonal_vectors_zero(self) -> None:
        if cluster.np is None:
            self.skipTest("numpy 未安装")
        import numpy as np

        a = np.asarray([1.0, 0.0])
        b = np.asarray([0.0, 1.0])
        self.assertAlmostEqual(cluster._cosine_pair(a, b), 0.0, places=6)


if __name__ == "__main__":
    unittest.main()
