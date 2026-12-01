-- 012: 补种 NAV_HOME（Also 导航）门户应用
--
-- 背景：导航首页（/nav/）的用户布局与设置开始走 tool_configs 云同步，
-- tool_id 准入语义是「portal_apps 中存在该 code 且 status=published 的应用」
-- （见 007 注释）。NAV_HOME 必须在 portal_apps 存在且已发布，
-- 否则 /v1/configs/nav-home/* 全部 404。
-- 若该 code 已存在（例如已通过管理后台手工创建），保留现有记录不覆盖。

INSERT INTO portal_apps
    (code, name, subtitle, description, detail, icon_url, cover_url, launch_url,
     app_type, open_mode, status, visibility, auth_required, is_featured, show_on_home, is_new, sort_order, published_at)
VALUES
    ('NAV_HOME', 'Also 导航', '浏览器导航主页',
     '自定义卡片导航首页：分类画布、小组件、文件夹收纳与多端同步。',
     'Also 导航：自定义卡片导航首页。分类画布、桌面小组件、文件夹收纳，登录后布局与设置多端同步。',
     '', '', '/nav/',
     'tool', 'new_tab', 'published', 'public', FALSE, FALSE, FALSE, FALSE, 15, now())
ON CONFLICT (code) DO NOTHING;
