-- 014: 小组件版本增加「发布时前端预编译产物」三列
-- 服务端不编译，只原样存档；运行时接口优先返回 compiled，历史空值回退 script。
-- 可重复执行。

ALTER TABLE widget_versions
    ADD COLUMN IF NOT EXISTS compiled TEXT NOT NULL DEFAULT '';
ALTER TABLE widget_versions
    ADD COLUMN IF NOT EXISTS compiled_sha256 VARCHAR(64) NOT NULL DEFAULT '';
ALTER TABLE widget_versions
    ADD COLUMN IF NOT EXISTS compiled_size INTEGER NOT NULL DEFAULT 0;

COMMENT ON COLUMN widget_versions.compiled IS '前端发布时生成的 function 模式可执行函数体；空值表示历史版本，运行时回退源码编译';
COMMENT ON COLUMN widget_versions.compiled_sha256 IS 'compiled 的 sha256；源码仍有独立 sha256';
COMMENT ON COLUMN widget_versions.compiled_size IS 'compiled 的 UTF-8 字节数';
