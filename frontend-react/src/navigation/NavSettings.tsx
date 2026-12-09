import { useEffect, useState } from 'react'
import {
  Dialog, DialogTitle, DialogContent, Tabs, Tab, Box, Typography, Button, IconButton, Slider, Switch,
  TextField, Select, MenuItem, Alert, Stack, Divider,
} from '@mui/material'
import { CloseRounded, CloudDownloadRounded, DeleteForeverRounded, FileUploadRounded, RefreshRounded } from '@mui/icons-material'
import { BUILTIN_WALLPAPERS } from './defaults'
import type { NavSettings, SearchEngineId } from './types'
import type { Navigation } from './useNavigation'

interface Props {
  open: boolean
  initialTab?: string
  settings: NavSettings
  onClose: () => void
  update: (patch: Partial<NavSettings>) => void
  onRefreshBing: () => void
  nav: Navigation
}

function Row({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '150px minmax(0,1fr)', gap: 2, alignItems: 'center', py: 1 }}>
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{label}</Typography>
        {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
      </Box>
      <Box sx={{ minWidth: 0 }}>{children}</Box>
    </Box>
  )
}

export function NavSettings({ open, initialTab, settings, onClose, update, onRefreshBing, nav }: Props) {
  const [tab, setTab] = useState(initialTab ?? 'wallpaper')
  const [importText, setImportText] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => { if (open) { setTab(initialTab ?? 'wallpaper'); setMessage('') } }, [open, initialTab])

  const uploadWallpaper = (file?: File) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => update({ wallpaperId: 'custom', customWallpaper: String(reader.result), wallpaperAutoDaily: false })
    reader.readAsDataURL(file)
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth slotProps={{ paper: { sx: { borderRadius: 4, maxHeight: '88vh' } } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ flex: 1 }}>导航设置</Box>
        <IconButton aria-label="关闭设置" onClick={onClose}><CloseRounded /></IconButton>
      </DialogTitle>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ px: 3, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="wallpaper" label="壁纸" />
        <Tab value="theme" label="主题" />
        <Tab value="layout" label="布局" />
        <Tab value="clock" label="时间日期" />
        <Tab value="icons" label="图标与Dock" />
        <Tab value="data" label="数据备份" />
      </Tabs>
      <DialogContent dividers sx={{ px: 3 }}>
        {tab === 'wallpaper' && (
          <Box>
            <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: 'center', flexWrap: 'wrap' }}>
              <Button variant={settings.wallpaperAutoDaily ? 'contained' : 'outlined'} startIcon={<CloudDownloadRounded />} onClick={() => { update({ wallpaperAutoDaily: true, wallpaperId: 'bing' }); onRefreshBing() }}>Bing 每日自动</Button>
              <Button variant="outlined" startIcon={<RefreshRounded />} onClick={onRefreshBing}>立即刷新</Button>
              <Button component="label" variant="outlined" startIcon={<FileUploadRounded />}>上传图片<input hidden type="file" accept="image/*" onChange={(e) => uploadWallpaper(e.target.files?.[0])} /></Button>
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>当前：{settings.wallpaperAutoDaily ? 'Bing 每日自动更换' : settings.wallpaperId === 'custom' ? '自定义壁纸' : '内置壁纸'} · {String(settings.bingWallpaperDate || '等待同步')}</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(140px,1fr))', gap: 1.5 }}>
              {BUILTIN_WALLPAPERS.map((w) => (
                <Box key={w.id} component="button" type="button" onClick={() => update({ wallpaperId: w.id, wallpaperAutoDaily: false })}
                  sx={{ border: settings.wallpaperId === w.id && !settings.wallpaperAutoDaily ? '2px solid' : '2px solid transparent', borderColor: 'primary.main', borderRadius: 3, p: 0, cursor: 'pointer', overflow: 'hidden', background: 'none' }}>
                  <Box sx={{ height: 76, background: w.css }} />
                  <Typography variant="caption" sx={{ display: 'block', py: .5 }}>{w.name}</Typography>
                </Box>
              ))}
            </Box>
            <Divider sx={{ my: 2 }} />
            <Row label="壁纸蒙层"><Slider value={settings.overlay} min={0} max={0.8} step={0.02} onChange={(_, v) => update({ overlay: v as number })} /></Row>
            <Row label="壁纸模糊"><Slider value={settings.wallpaperBlur} min={0} max={30} step={1} onChange={(_, v) => update({ wallpaperBlur: v as number })} /></Row>
          </Box>
        )}
        {tab === 'theme' && (
          <Box>
            <Row label="明暗模式">
              <Select size="small" fullWidth value={settings.mode} onChange={(e) => update({ mode: e.target.value as NavSettings['mode'] })}>
                <MenuItem value="light">浅色</MenuItem><MenuItem value="dark">深色</MenuItem><MenuItem value="system">跟随系统</MenuItem>
              </Select>
            </Row>
            <Row label="侧栏位置">
              <Select size="small" fullWidth value={settings.sidebarPosition ?? 'left'} onChange={(e) => update({ sidebarPosition: e.target.value as 'left' | 'right' })}>
                <MenuItem value="left">左侧</MenuItem><MenuItem value="right">右侧</MenuItem>
              </Select>
            </Row>
            <Row label="侧栏自动隐藏"><Switch checked={!!settings.sidebarAutoHide} onChange={(_, v) => update({ sidebarAutoHide: v })} /></Row>
          </Box>
        )}
        {tab === 'layout' && (
          <Box>
            <Row label="布局模式">
              <Select size="small" fullWidth value={settings.layout} onChange={(e) => update({ layout: e.target.value as 'full' | 'simple' })}>
                <MenuItem value="full">完整模式</MenuItem><MenuItem value="simple">简洁模式</MenuItem>
              </Select>
            </Row>
            <Row label="列数" hint="0 = 跟随窗口自动"><Slider value={settings.deskColumns} min={0} max={14} step={1} onChange={(_, v) => update({ deskColumns: v as number })} /></Row>
            <Row label="格子间距"><Slider value={settings.deskGap} min={6} max={40} step={1} onChange={(_, v) => update({ deskGap: v as number })} /></Row>
            <Row label="左边距"><Slider value={settings.deskMargin} min={16} max={160} step={4} onChange={(_, v) => update({ deskMargin: v as number })} /></Row>
            <Row label="卡片圆角"><Slider value={settings.cardRadius} min={0} max={32} step={1} onChange={(_, v) => update({ cardRadius: v as number })} /></Row>
            <Row label="卡片透明度"><Slider value={settings.cardOpacity} min={0.4} max={1} step={0.02} onChange={(_, v) => update({ cardOpacity: v as number })} /></Row>
          </Box>
        )}
        {tab === 'clock' && (
          <Box>
            {([
              ['显示时钟', 'clockShow'], ['显示秒', 'clockShowSeconds'], ['24 小时制', 'clockUse24h'],
              ['显示日期', 'clockShowDate'], ['显示星期', 'clockShowWeek'], ['显示农历', 'clockShowLunar'],
              ['时间加粗', 'clockBold'],
            ] as const).map(([label, key]) => (
              <Row key={key} label={label}><Switch checked={!!settings[key]} onChange={(_, v) => update({ [key]: v } as Partial<NavSettings>)} /></Row>
            ))}
            <Row label="字号"><Slider value={Number(settings.clockSize ?? 56)} min={36} max={96} step={2} onChange={(_, v) => update({ clockSize: v as number })} /></Row>
            <Row label="向下偏移"><Slider value={settings.clockOffset} min={0} max={120} step={2} onChange={(_, v) => update({ clockOffset: v as number })} /></Row>
            <Row label="日期颜色"><TextField size="small" fullWidth placeholder="#ffffff，留空默认" value={settings.clockDateColor ?? ''} onChange={(e) => update({ clockDateColor: e.target.value })} /></Row>
          </Box>
        )}
        {tab === 'icons' && (
          <Box>
            <Row label="图标尺寸"><Slider value={settings.iconSize} min={40} max={88} step={2} onChange={(_, v) => update({ iconSize: v as number })} /></Row>
            <Row label="图标圆角"><Slider value={settings.iconRadius} min={0} max={30} step={1} onChange={(_, v) => update({ iconRadius: v as number })} /></Row>
            <Row label="显示提示"><Switch checked={!!settings.showTooltip} onChange={(_, v) => update({ showTooltip: v })} /></Row>
            <Row label="常用应用 Dock"><Switch checked={settings.bottomDockEnabled !== false} onChange={(_, v) => update({ bottomDockEnabled: v })} /></Row>
            <Row label="搜索打开新标签"><Switch checked={!!settings.openLinkNewTab} onChange={(_, v) => update({ openLinkNewTab: v })} /></Row>
            <Row label="搜索引擎">
              <Select size="small" fullWidth value={settings.searchEngine} onChange={(e) => update({ searchEngine: e.target.value as SearchEngineId })}>
                <MenuItem value="baidu">百度</MenuItem><MenuItem value="google">Google</MenuItem><MenuItem value="bing">必应</MenuItem><MenuItem value="sogou">搜狗</MenuItem>
              </Select>
            </Row>
          </Box>
        )}
        {tab === 'data' && (
          <Box>
            {message && <Alert severity="info" sx={{ mb: 2 }}>{message}</Alert>}
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1, mb: 2 }}>
              <Button variant="outlined" onClick={() => { nav.backup(); setMessage('已导出 JSON 备份') }}>导出备份</Button>
              <Button variant="outlined" component="label">选择文件<input hidden type="file" accept="application/json,.json" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setMessage(nav.restore(await f.text()) ? '导入成功' : '导入失败') }} /></Button>
              <Button variant="contained" onClick={() => { if (importText.trim()) setMessage(nav.restore(importText) ? '导入成功' : '导入失败') }}>从文本导入</Button>
            </Stack>
            <TextField multiline minRows={5} maxRows={12} fullWidth placeholder="粘贴备份 JSON…" value={importText} onChange={(e) => setImportText(e.target.value)} />
            <Divider sx={{ my: 2 }} />
            <Stack direction="row" spacing={1}>
              <Button color="warning" variant="outlined" onClick={() => { if (confirm('清空所有画布和卡片？不可恢复。')) { nav.clearAll(); setMessage('已清空') } }}><DeleteForeverRounded /> 清空画布</Button>
              <Button color="error" variant="outlined" onClick={() => { if (confirm('恢复默认导航数据？当前数据会被覆盖。')) { nav.resetAll(); setMessage('已恢复默认') } }}>恢复默认</Button>
            </Stack>
          </Box>
        )}
      </DialogContent>
    </Dialog>
  )
}
