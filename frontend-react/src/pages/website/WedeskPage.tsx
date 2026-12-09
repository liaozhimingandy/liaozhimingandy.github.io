import { useState } from 'react'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Card,
  Chip,
  Paper,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material'
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded'
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded'
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded'
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded'
import BoltRoundedIcon from '@mui/icons-material/BoltRounded'
import SyncAltRoundedIcon from '@mui/icons-material/SyncAltRounded'
import CloudRoundedIcon from '@mui/icons-material/CloudRounded'
import SmartphoneRoundedIcon from '@mui/icons-material/SmartphoneRounded'
import ComputerRoundedIcon from '@mui/icons-material/ComputerRounded'
import TerminalRoundedIcon from '@mui/icons-material/TerminalRounded'
import DesktopWindowsRoundedIcon from '@mui/icons-material/DesktopWindowsRounded'
import PhoneIphoneRoundedIcon from '@mui/icons-material/PhoneIphoneRounded'
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded'
import ScreenShareRoundedIcon from '@mui/icons-material/ScreenShareRounded'
import PrintRoundedIcon from '@mui/icons-material/PrintRounded'
import LockRoundedIcon from '@mui/icons-material/LockRounded'
import StorageRoundedIcon from '@mui/icons-material/StorageRounded'
import UsbRoundedIcon from '@mui/icons-material/UsbRounded'
import EditRoundedIcon from '@mui/icons-material/EditRounded'
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded'
import SecurityRoundedIcon from '@mui/icons-material/SecurityRounded'
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded'
import AssignmentRoundedIcon from '@mui/icons-material/AssignmentRounded'
import MailRoundedIcon from '@mui/icons-material/MailRounded'
import { WebsiteLayout } from '@/components/WebsiteLayout'

const PLANS = [
  { name: '个人版', price: '免费', recommended: false, action: '立即下载', items: ['远程控制与文件传输', '最高 2K 画质', '最多 10 台设备', '社区支持'] },
  { name: '专业版', price: '¥99 / 年', recommended: true, action: '立即升级', items: ['4K 原画 + 60 帧高刷', '专属高速通道', '无限设备管理', '远程打印与隐私屏'] },
  { name: '企业版', price: '按需报价', recommended: false, action: '联系销售', items: ['批量部署与 AD 域对接', '成员权限精细管控', '操作审计与云端录屏', '专属客户经理'] },
]

const FAQS = [
  { q: 'WeDesk 个人版真的免费吗？', a: '个人版永久免费，包含远程控制、文件传输与基础画质，无需绑定支付方式即可使用；画质、通道与设备数量升级需订阅专业版。' },
  { q: '连接需要对方电脑有人操作吗？', a: '不需要。将设备绑定到账号后即可无人值守访问；若设备关机，配合网卡的远程唤醒（WOL）可先开机再连接。' },
  { q: '在内网或弱网环境下能连上吗？', a: '可以。WeLink 传输引擎会智能选路并绕开拥堵链路，30% 以内丢包基本无感；完全隔离的内网环境可选用企业版私有化部署。' },
  { q: '数据传输安全如何保障？', a: '连接采用端到端加密，密钥不落服务端；同时提供新设备验证、一次性临时密码、连接悬浮提醒与云端加密录屏等能力。' },
  { q: '支持哪些系统与外设？', a: '支持 Windows、macOS、Linux、Android、iOS / iPadOS 以及浏览器网页版；键鼠、数位板、手柄、U 盘、摄像头、打印机均可映射使用。' },
]

const SCENES = [
  { name: '远程办公', summary: '在家或出差也能完整使用公司电脑的性能与资料。', points: ['4K 原画画质与超低延时，写文档、敲代码、做设计都精准跟手', '文件不出公司设备，TB 级素材随时调用，保护数字资产', '外出也能远程运行工作站上的大型程序，笔记本不再是性能瓶颈'] },
  { name: 'IT 运维', summary: '设备批量部署与统一管理，提前预警风险。', points: ['命令行静默部署，一条命令完成安装与账号绑定', '设备分组、标签管理与上下线消息推送，状态一手掌握', '后台批量下发文件与补丁，显著降低运维工作量'] },
  { name: '技术支持', summary: '快速响应客户问题，无需到场即可排障。', points: ['生成网页链接发给客户，点击即可接入，沟通成本极低', '支持多开窗口，同时处理多位客户的请求', '内置聊天窗口与云端录屏，处理过程完整留档'] },
  { name: '远程教学', summary: '把屏幕变成课堂，演示与指导同步完成。', points: ['画笔批注与多指针功能，讲解重点一目了然', '手机 / 平板也能作为主控端，随时随地开展指导', '临时密码 + 一次性授权，课后即刻失效，安全可控'] },
]

const FEATURES = [
  { icon: <ScreenShareRoundedIcon />, title: '多屏控制', desc: '自动识别全部副屏，支持单屏切换与全景同显，超宽屏比例自适应不拉伸。' },
  { icon: <SyncAltRoundedIcon />, title: '文件传输', desc: '拖拽即传，支持批量勾选、断点续传与快捷路径，大文件传输稳定不中断。' },
  { icon: <PrintRoundedIcon />, title: '远程打印', desc: '把远端文件直接输出到身边打印机，异地办公也能立刻拿到纸质件。' },
  { icon: <LockRoundedIcon />, title: '隐私屏', desc: '一键让被控端黑屏并锁死键鼠，防止他人旁观，保护敏感操作过程。' },
  { icon: <StorageRoundedIcon />, title: '无人值守', desc: '绑定设备后随时接入，配合远程唤醒实现巡检、升级、排障全程自动化。' },
  { icon: <UsbRoundedIcon />, title: '外设映射', desc: '数位板、游戏手柄、U 盘、摄像头等外设重定向到远端。' },
  { icon: <EditRoundedIcon />, title: '屏幕标注', desc: '远程演示时用画笔在屏幕上圈画批注，配合多指针让沟通更直观。' },
  { icon: <VolumeUpRoundedIcon />, title: '声音同步', desc: '远端声音与本地麦克风双向同步，语音沟通与影音监听都不掉线。' },
  { icon: <TerminalRoundedIcon />, title: '远程终端', desc: '无需图形界面时直接发起命令行终端，维护服务器快且几乎不占带宽。' },
]

export function WedeskPage() {
  const [scene, setScene] = useState(0)
  const [expanded, setExpanded] = useState<number | false>(0)

  return (
    <WebsiteLayout title="WeDesk 远程桌面">
      <Paper
        elevation={0}
        sx={{
          p: { xs: 3, sm: 6 },
          borderRadius: 5,
          color: '#fff',
          background: 'linear-gradient(135deg,#0b1b3a,#123a7a 55%,#0052d9)',
          mb: 6,
          overflow: 'hidden',
        }}
      >
        <Box sx={{ display: 'grid', gridTemplateColumns: { lg: '1.1fr .9fr' }, gap: 4, alignItems: 'center' }}>
          <Box>
            <Chip label="远程桌面 · 免费可用" sx={{ bgcolor: 'rgba(255,255,255,.14)', color: '#fff', mb: 2 }} />
            <Typography variant="h3" sx={{ fontWeight: 750, fontSize: { xs: '1.8rem', sm: '2.4rem' } }}>WeDesk 远程桌面</Typography>
            <Typography sx={{ mt: 1.5, opacity: 0.85, lineHeight: 1.8, maxWidth: 520 }}>
              4K 原画 · 60 帧流畅 · 毫秒级延迟。<br />随时随地，安全连接你的电脑、服务器与移动设备。
            </Typography>
            <Stack direction="row" spacing={1.5} sx={{ mt: 3, flexWrap: 'wrap' }}>
              <Button variant="contained" sx={{ bgcolor: '#fff', color: '#0052d9', borderRadius: 999, '&:hover': { bgcolor: '#f1f5ff' } }} startIcon={<DownloadRoundedIcon />} onClick={() => window.alert('下载功能开发中，敬请期待')}>
                免费下载
              </Button>
              <Button variant="outlined" sx={{ color: '#fff', borderColor: 'rgba(255,255,255,.5)', borderRadius: 999 }} startIcon={<GroupsRoundedIcon />} href="mailto:contact@alsoapp.com?subject=WeDesk 咨询">
                了解企业版
              </Button>
            </Stack>
            <Typography variant="caption" sx={{ display: 'block', mt: 2, opacity: 0.65 }}>个人版永久免费 · 无需注册即可连接</Typography>
          </Box>

          <Paper elevation={0} sx={{ p: 1.5, bgcolor: 'rgba(255,255,255,.10)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,.22)', borderRadius: 3 }}>
            <Stack direction="row" spacing={0.75} sx={{ mb: 1.5, alignItems: 'center' }}>
              {['#f87171', '#facc15', '#4ade80'].map((c) => <Box key={c} sx={{ width: 9, height: 9, borderRadius: 99, bgcolor: c }} />)}
              <Typography variant="caption" sx={{ ml: 1, opacity: 0.8 }}>WeDesk - 远程主机</Typography>
            </Stack>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 1 }}>
              {Array.from({ length: 9 }).map((_, i) => <Box key={i} sx={{ height: 56, borderRadius: 2, bgcolor: i % 4 === 0 ? 'rgba(255,255,255,.30)' : 'rgba(255,255,255,.16)' }} />)}
            </Box>
            <Stack direction="row" spacing={2} sx={{ mt: 1.5, justifyContent: 'center' }}>
              <Typography variant="caption">延迟 8ms</Typography>
              <Typography variant="caption">4K 60fps</Typography>
              <Typography variant="caption">已加密</Typography>
            </Stack>
          </Paper>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4,1fr)' }, gap: 2, mt: 5, pt: 4, borderTop: '1px solid rgba(255,255,255,.2)' }}>
          {[['<10ms', '端到端平均延迟'], ['60fps', '最高画面帧率'], ['40%', '带宽利用率提升'], ['30%', '丢包无感阈值']].map(([v, l]) => (
            <Box key={l}><Typography variant="h5" sx={{ fontWeight: 700 }}>{v}</Typography><Typography variant="caption" sx={{ opacity: .7 }}>{l}</Typography></Box>
          ))}
        </Box>
      </Paper>

      <SectionTitle title="自研传输架构，为远控而生" subtitle="从编解码到网络选路全链路自研，弱网也能稳定流畅" />
      <Box sx={{ display: 'grid', gridTemplateColumns: { sm: 'repeat(3,1fr)' }, gap: 2, mb: 6 }}>
        {[
          { icon: <BoltRoundedIcon color="primary" />, title: 'WeLink 传输引擎', desc: '自研 RTC 传输引擎，毫秒级低延迟架构，端到端延迟稳定控制在 10ms 以内，操作响应如同本地。' },
          { icon: <SyncAltRoundedIcon color="primary" />, title: '自适应编解码', desc: '支持 H.264 / AV1 编码与 4:4:4 真彩模式，弱网自动降码率保流畅，强网自动拉满画质与帧率。' },
          { icon: <CloudRoundedIcon color="primary" />, title: '边缘加速网络', desc: '全球加速节点就近接入，智能选路绕开拥堵链路，拥塞率下降约 90%，跨地域连接同样稳定。' },
        ].map((x) => (
          <Card key={x.title} sx={{ p: 3 }}>
            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', mb: 1 }}>{x.icon}<Typography sx={{ fontWeight: 650 }}>{x.title}</Typography></Stack>
            <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.8 }}>{x.desc}</Typography>
          </Card>
        ))}
      </Box>

      <SectionTitle title="全平台覆盖，一处登录处处可达" />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2,1fr)', sm: 'repeat(3,1fr)', lg: 'repeat(6,1fr)' }, gap: 1.5, mb: 6 }}>
        {[
          [<DesktopWindowsRoundedIcon />, 'Windows'], [<ComputerRoundedIcon />, 'macOS'], [<TerminalRoundedIcon />, 'Linux'],
          [<PhoneIphoneRoundedIcon />, 'Android'], [<SmartphoneRoundedIcon />, 'iOS / iPadOS'], [<LanguageRoundedIcon />, '网页版'],
        ].map(([icon, name], i) => (
          <Paper key={i} variant="outlined" sx={{ py: 2.5, textAlign: 'center', borderRadius: 3 }}>
            <Box sx={{ color: 'primary.main' }}>{icon}</Box>
            <Typography variant="body2" sx={{ mt: 1 }}>{name as string}</Typography>
          </Paper>
        ))}
      </Box>

      <SectionTitle title="核心功能" />
      <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr', lg: 'repeat(3,1fr)' }, gap: 2, mb: 6 }}>
        {FEATURES.map((f) => (
          <Paper key={f.title} variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
              <Box sx={{ p: 1, borderRadius: 2, bgcolor: 'var(--md-sys-color-primary-container)', color: 'var(--md-sys-color-on-primary-container)' }}>{f.icon}</Box>
              <Box><Typography sx={{ fontWeight: 650 }}>{f.title}</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: .5, lineHeight: 1.7 }}>{f.desc}</Typography></Box>
            </Stack>
          </Paper>
        ))}
      </Box>

      <SectionTitle title="深入不同场景，解决真实问题" />
      <Tabs value={scene} onChange={(_, v) => setScene(v)} variant="scrollable" allowScrollButtonsMobile sx={{ mb: 2 }}>
        {SCENES.map((s) => <Tab key={s.name} label={s.name} />)}
      </Tabs>
      <Paper sx={{ p: 3, bgcolor: 'var(--md-sys-color-surface-container-low)', borderRadius: 3, mb: 6 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{SCENES[scene].summary}</Typography>
        <Stack spacing={1.25}>
          {SCENES[scene].points.map((p) => (
            <Stack key={p} direction="row" spacing={1}><CheckCircleRoundedIcon color="success" fontSize="small" /><Typography variant="body2">{p}</Typography></Stack>
          ))}
        </Stack>
      </Paper>

      <SectionTitle title="多层安全保障，连接可管可控" />
      <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr', lg: 'repeat(4,1fr)' }, gap: 2, mb: 6 }}>
        {[
          [<SecurityRoundedIcon />, '端到端加密', '连接全程高强度加密，密钥不落服务端，第三方无法解密。'],
          [<VerifiedUserRoundedIcon />, '新设备验证', '陌生设备登录需手机二次确认，即使密码泄露也无法接入。'],
          [<LockRoundedIcon />, '临时密码', '生成一次性连接密码，用完自动刷新，避免长期暴露风险。'],
          [<AssignmentRoundedIcon />, '操作审计', '连接日志与云端加密录屏完整留档，行为可追溯、可回放。'],
        ].map(([icon, title, desc], i) => (
          <Paper key={i} variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
            <Box sx={{ color: 'success.main' }}>{icon}</Box>
            <Typography sx={{ mt: 1.5, fontWeight: 650 }}>{title as string}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: .5, lineHeight: 1.7 }}>{desc as string}</Typography>
          </Paper>
        ))}
      </Box>

      <SectionTitle title="选择适合你的版本" />
      <Box sx={{ display: 'grid', gridTemplateColumns: { md: 'repeat(3,1fr)' }, gap: 2, mb: 6 }}>
        {PLANS.map((plan) => (
          <Card key={plan.name} sx={{ p: 3, borderRadius: 4, borderColor: plan.recommended ? 'primary.main' : undefined }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography sx={{ fontWeight: 700, flex: 1 }}>{plan.name}</Typography>
              {plan.recommended && <Chip size="small" label="推荐" color="primary" />}
            </Stack>
            <Typography variant="h5" color="primary" sx={{ mt: 1.5, fontWeight: 700 }}>{plan.price}</Typography>
            <Stack spacing={1} sx={{ my: 2 }}>
              {plan.items.map((item) => (
                <Stack key={item} direction="row" spacing={1}><CheckCircleRoundedIcon color="success" fontSize="small" /><Typography variant="body2">{item}</Typography></Stack>
              ))}
            </Stack>
            <Button fullWidth variant={plan.recommended ? 'contained' : 'outlined'} sx={{ borderRadius: 999 }} href="mailto:contact@alsoapp.com?subject=WeDesk 版本咨询">
              {plan.action}
            </Button>
          </Card>
        ))}
      </Box>

      <SectionTitle title="常见问题" />
      <Box sx={{ mb: 6 }}>
        {FAQS.map((faq, i) => (
          <Accordion key={faq.q} expanded={expanded === i} onChange={(_, v) => setExpanded(v ? i : false)}>
            <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}><Typography sx={{ fontWeight: 550 }}>{faq.q}</Typography></AccordionSummary>
            <AccordionDetails><Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.8 }}>{faq.a}</Typography></AccordionDetails>
          </Accordion>
        ))}
      </Box>

      <Paper sx={{ p: { xs: 3, md: 5 }, borderRadius: 4, textAlign: 'center', color: '#fff', background: 'linear-gradient(90deg,#0052d9,#4086ff)' }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>现在开始，免费远程你的第一台设备</Typography>
        <Typography variant="body2" sx={{ mt: 1, opacity: .8 }}>安装包不到 20MB，一分钟完成安装与连接</Typography>
        <Stack direction="row" spacing={1.5} sx={{ mt: 3, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Button variant="contained" startIcon={<DownloadRoundedIcon />} sx={{ bgcolor: '#fff', color: '#0052d9', borderRadius: 999 }} onClick={() => window.alert('下载功能开发中，敬请期待')}>下载 WeDesk</Button>
          <Button variant="outlined" startIcon={<MailRoundedIcon />} href="mailto:contact@alsoapp.com?subject=WeDesk 咨询" sx={{ color: '#fff', borderColor: 'rgba(255,255,255,.6)', borderRadius: 999 }}>联系我们</Button>
        </Stack>
      </Paper>
    </WebsiteLayout>
  )
}

function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <Box sx={{ textAlign: 'center', mb: 3 }}>
      <Typography variant="h5" sx={{ fontWeight: 700 }}>{title}</Typography>
      {subtitle && <Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{subtitle}</Typography>}
    </Box>
  )
}
