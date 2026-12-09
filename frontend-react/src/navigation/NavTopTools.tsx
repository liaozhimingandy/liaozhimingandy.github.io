import { useNavigate } from 'react-router-dom'
import { DashboardRounded, DoneRounded, EditRounded, AppsRounded, ImageRounded, SettingsRounded, OpenWithRounded } from '@mui/icons-material'

interface Props {
  editing: boolean
  layout: 'full' | 'simple'
  onToggleEdit: () => void
  onArrange: () => void
  onToggleLayout: () => void
  onOpenSettings: (tab?: string) => void
  error?: string
}

export function NavTopTools({ editing, layout, onToggleEdit, onArrange, onToggleLayout, onOpenSettings, error }: Props) {
  const navigate = useNavigate()
  return (
    <header className="wt-topbar">
      <div className="wt-topbar__actions" role="toolbar" aria-label="页面操作">
        {!!error && <span className="wt-topbar__error" title={error}>保存异常</span>}
        <button className="wt-topbar__btn" type="button" title={layout === 'full' ? '切换到简洁模式' : '切换到完整模式'} onClick={onToggleLayout}>
          <DashboardRounded sx={{ fontSize: 17 }} />
        </button>
        {editing && (
          <button className="wt-topbar__btn wt-topbar__btn--arrange" type="button" title="一键整理（苹果风格）" onClick={onArrange}>
            <OpenWithRounded sx={{ fontSize: 17 }} />
          </button>
        )}
        <button className={`wt-topbar__btn wt-topbar__btn--edit${editing ? ' wt-topbar__btn--done' : ''}`} type="button" title={editing ? '完成编辑' : '进入编辑'} onClick={onToggleEdit}>
          {editing ? <DoneRounded sx={{ fontSize: 17 }} /> : <EditRounded sx={{ fontSize: 17 }} />}
        </button>
        <button className="wt-topbar__btn" type="button" title="Widget Studio" onClick={() => navigate('/widget-studio/')}>
          <AppsRounded sx={{ fontSize: 17 }} />
        </button>
        <button className="wt-topbar__btn" type="button" title="壁纸" onClick={() => onOpenSettings('wallpaper')}>
          <ImageRounded sx={{ fontSize: 17 }} />
        </button>
        <button className="wt-topbar__btn nav-mobile-only" type="button" title="设置" onClick={() => onOpenSettings('general')}>
          <SettingsRounded sx={{ fontSize: 17 }} />
        </button>
      </div>
    </header>
  )
}
