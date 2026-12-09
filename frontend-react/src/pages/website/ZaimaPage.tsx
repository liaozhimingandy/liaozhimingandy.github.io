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
import RocketLaunchRoundedIcon from '@mui/icons-material/RocketLaunchRounded'
import MailRoundedIcon from '@mui/icons-material/MailRounded'
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded'
import FavoriteRoundedIcon from '@mui/icons-material/FavoriteRounded'
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded'
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded'
import PeopleRoundedIcon from '@mui/icons-material/PeopleRounded'
import LocationOnRoundedIcon from '@mui/icons-material/LocationOnRounded'
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded'
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded'
import PersonRoundedIcon from '@mui/icons-material/PersonRounded'
import SecurityRoundedIcon from '@mui/icons-material/SecurityRounded'
import FingerprintRoundedIcon from '@mui/icons-material/FingerprintRounded'
import LockRoundedIcon from '@mui/icons-material/LockRounded'
import { WebsiteLayout } from '@/components/WebsiteLayout'

const SCENES = [
  { name: '独居老人', summary: '让远方的子女每天都知道父母安好。', points: ['早间签到即报平安，晚间断签自动提醒子女', '大字界面 + 温柔铃声，不需要智能机使用经验', 'SOS 长按拨号，意外时刻争取最宝贵的时间'] },
  { name: '家有学龄孩子', summary: '放学、补习、晚归，每一步都有确定回音。', points: ['到校、到家分别设签到时间，超时即通知家长', '孩子一按即完成，不打断写作业', '守护圈里爸妈爷爷奶奶都能同步看到'] },
  { name: '异地打拼的子女', summary: '把牵挂变成一句轻松的日常问候。', points: ['不用每天打电话追问「吃了吗」，签到即安心', '断签趋势异常时主动提示，防患于未然', '留言功能让爸妈也能给你留句语音'] },
  { name: '术后康复与慢病', summary: '出院后的观察期，需要更密集的关注。', points: ['按医嘱设置服药、复健等多个签到时段', '历史记录可导出，复诊时给医生参考', '多位守护人分工接收，谁有空谁响应'] },
]

const FAQS = [
  { q: '双方都需要安装「在吗」吗？', a: '被守护的老人或孩子安装主 App 完成签到；守护人安装后即可接收签到状态与超时通知，不需要额外设备。' },
  { q: '老人用的是功能机，可以用吗？', a: '目前需要 Android 5.0 及以上或 iOS 13 及以上。功能机短信签到已在规划中，上线后会第一时间支持。' },
  { q: '超时通知通过什么方式发送？', a: 'App 推送与短信双通道并行。即使守护人手机静音或断网，短信也能确保消息送达。' },
  { q: '会一直在后台定位吗？', a: '不会。位置共享默认关闭，仅在开启后于签到时段内获取位置，退出时段后自动停止，也不会常驻后台。' },
  { q: '收费吗？', a: '个人版永久免费，支持 1 位被守护人与 2 位守护人。守护人数更多或需要短信通道时，可订阅家庭版。' },
]

export function ZaimaPage() {
  const [scene, setScene] = useState(0)
  const [expanded, setExpanded] = useState<number | false>(0)

  return (
    <WebsiteLayout title="在吗 · 定时签到">
      <Paper
        elevation={0}
        sx={{
          p: { xs: 3, sm: 6 },
          borderRadius: 5,
          color: '#fff',
          background: 'linear-gradient(135deg,#7c2d12,#c2410c 55%,#f59e0b)',
          mb: 6,
        }}
      >
        <Box sx={{ display: 'grid', gridTemplateColumns: { lg: '1.15fr .85fr' }, gap: 4, alignItems: 'center' }}>
          <Box>
            <Chip label="为牵挂而生的签到 App" sx={{ bgcolor: 'rgba(255,255,255,.18)', color: '#fff', mb: 2 }} />
            <Typography variant="h3" sx={{ fontWeight: 750, fontSize: { xs: '2rem', sm: '2.6rem' } }}>在吗</Typography>
            <Typography variant="h6" sx={{ mt: 1, fontWeight: 550 }}>每天一句「我在」，让牵挂有回应。</Typography>
            <Typography sx={{ mt: 2, opacity: .82, lineHeight: 1.85, maxWidth: 520 }}>
              为独居老人、孩子和远方亲人设计的定时签到工具。到点温柔提醒，一键报平安；若超时未签到，自动通知你在意的人。
            </Typography>
            <Stack direction="row" spacing={1.5} sx={{ mt: 3, flexWrap: 'wrap' }}>
              <Button variant="contained" startIcon={<DownloadRoundedIcon />} sx={{ bgcolor: '#fff', color: '#c2410c', borderRadius: 999 }} onClick={() => window.alert('安装包准备中，留下邮箱可第一时间获得下载链接')}>免费下载 Android</Button>
              <Button variant="outlined" startIcon={<RocketLaunchRoundedIcon />} sx={{ color: '#fff', borderColor: 'rgba(255,255,255,.6)', borderRadius: 999 }} href="mailto:contact@alsoapp.com?subject=在吗 iOS 内测申请">加入 iOS 内测</Button>
            </Stack>
            <Typography variant="caption" sx={{ display: 'block', mt: 2, opacity: .7 }}>个人版永久免费 · 无需注册即可试用 · 安装包不到 15MB</Typography>
          </Box>

          <Box sx={{ display: { xs: 'none', lg: 'flex' }, justifyContent: 'center' }}>
            <Paper sx={{ width: 250, p: 2.5, borderRadius: 6, color: '#1f2937' }}>
              <Typography sx={{ textAlign: 'center', fontWeight: 650 }}>今天已签到</Typography>
              <Box sx={{ my: 2.5, display: 'grid', placeItems: 'center' }}>
                <Box sx={{ width: 110, height: 110, borderRadius: '50%', bgcolor: '#f97316', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 24, fontWeight: 700 }}>我在</Box>
              </Box>
              {[['早间签到', '已完成', '#16a34a'], ['晚间签到', '19:30 提醒', '#f97316'], ['守护人', '2 位已通知', '#6b7280']].map(([a, b, c]) => (
                <Stack key={a} direction="row" sx={{ justifyContent: 'space-between', bgcolor: '#f3f4f6', borderRadius: 2, px: 1.5, py: 1, mb: 1 }}>
                  <Typography variant="caption">{a}</Typography><Typography variant="caption" sx={{ color: c }}>{b}</Typography>
                </Stack>
              ))}
            </Paper>
          </Box>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4,1fr)' }, gap: 2, mt: 5, pt: 4, borderTop: '1px solid rgba(255,255,255,.2)' }}>
          {[['3 步', '完成一次签到'], ['1 键', '一键报平安'], ['30 秒', '超时通知守护人'], ['0 广告', '无广告无弹窗']].map(([v, l]) => (
            <Box key={l}><Typography variant="h5" sx={{ fontWeight: 700 }}>{v}</Typography><Typography variant="caption" sx={{ opacity: .75 }}>{l}</Typography></Box>
          ))}
        </Box>
      </Paper>

      <Title title="有些担心，不该等到出事才说出口" subtitle="三件小事，是「在吗」被做出来的全部理由" />
      <Box sx={{ display: 'grid', gridTemplateColumns: { sm: 'repeat(3,1fr)' }, gap: 2, mb: 6 }}>
        {[
          [<FavoriteRoundedIcon />, '报喜不报忧', '父母总说「没事」，真有事的时候，你却往往是最后一个知道的。一句定时签到，把这份信息差补上。'],
          [<ScheduleRoundedIcon />, '悬着的心', '孩子说放学就回家，晚了半小时，你已经开始胡思乱想。设个签到时间，到点就有确定答案。'],
          [<PersonRoundedIcon />, '远水解不了近渴', '异地打拼想关心却不知从何开口。「在吗」把牵挂变成一句轻松的日常问候。'],
        ].map(([icon, title, desc], i) => (
          <Card key={i} sx={{ p: 3 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1, color: '#c2410c' }}>{icon}<Typography sx={{ fontWeight: 650, color: 'text.primary' }}>{title as string}</Typography></Stack>
            <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.8 }}>{desc as string}</Typography>
          </Card>
        ))}
      </Box>

      <Title title="四步跑通，剩下的交给我们" />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4,1fr)' }, gap: 2, mb: 6 }}>
        {[
          ['设置签到时间', '早、中、晚可分别设置，支持仅工作日、周末等重复规则。'],
          ['到点温柔提醒', '大字提醒配合轻柔铃声，长辈不需要学习也会用。'],
          ['一键「我在」', '首页一个大按钮，一按完成签到，顺手还能写句留言。'],
          ['超时自动通知', '超过设定时长未签到，推送 + 短信双通道告知全部守护人。'],
        ].map(([title, desc], i) => (
          <Paper key={title} variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
            <Box sx={{ width: 34, height: 34, borderRadius: '50%', bgcolor: '#f97316', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700, mb: 1.5 }}>{i + 1}</Box>
            <Typography sx={{ fontWeight: 650 }}>{title}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: .5, lineHeight: 1.7 }}>{desc}</Typography>
          </Paper>
        ))}
      </Box>

      <Title title="核心功能" />
      <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr', lg: 'repeat(3,1fr)' }, gap: 2, mb: 6 }}>
        {[
          [<ScheduleRoundedIcon />, '多时段定时签到', '一天可设多个签到时段，支持按周重复，节假日可一键暂停。'],
          [<NotificationsActiveRoundedIcon />, '超时自动告警', '未按时签到自动通知守护圈所有人，短信通道确保不漏消息。'],
          [<FavoriteRoundedIcon />, '一键报平安', '首页超大按钮，一按即签到，长辈零学习成本，也能附一句留言。'],
          [<PeopleRoundedIcon />, '守护圈', '多位家人共同关注同一位亲人，谁收到提醒、谁处理了都一目了然。'],
          [<LocationOnRoundedIcon />, '位置共享（可选）', '仅在授权并开启后于签到时段共享，随时可关闭，不常驻后台。'],
          [<HistoryRoundedIcon />, '签到历史与周报', '连续签到天数、月度出勤率一眼看清，异常时段自动标红。'],
          [<WarningAmberRoundedIcon />, '紧急求助 SOS', '长按首页按钮直接拨打紧急联系人，并同步当前位置信息。'],
          [<PersonRoundedIcon />, '大字极简界面', '大字体、高对比度、无广告弹窗，专为长辈与孩子设计的清爽界面。'],
        ].map(([icon, title, desc], i) => (
          <Paper key={i} variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
              <Box sx={{ p: 1, borderRadius: 2, bgcolor: '#fff7ed', color: '#c2410c' }}>{icon}</Box>
              <Box><Typography sx={{ fontWeight: 650 }}>{title as string}</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: .5, lineHeight: 1.7 }}>{desc as string}</Typography></Box>
            </Stack>
          </Paper>
        ))}
      </Box>

      <Title title="为谁而设计" />
      <Tabs value={scene} onChange={(_, v) => setScene(v)} variant="scrollable" allowScrollButtonsMobile sx={{ mb: 2 }}>
        {SCENES.map((s) => <Tab key={s.name} label={s.name} />)}
      </Tabs>
      <Paper sx={{ p: 3, borderRadius: 3, bgcolor: '#fff7ed', mb: 6 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{SCENES[scene].summary}</Typography>
        <Stack spacing={1.25}>
          {SCENES[scene].points.map((p) => <Stack key={p} direction="row" spacing={1}><CheckCircleRoundedIcon color="success" fontSize="small" /><Typography variant="body2">{p}</Typography></Stack>)}
        </Stack>
      </Paper>

      <Title title="隐私承诺" />
      <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr', lg: 'repeat(4,1fr)' }, gap: 2, mb: 6 }}>
        {[
          [<SecurityRoundedIcon />, '最小化收集', '只收集签到时间与状态，不读取通讯录、相册等无关信息。'],
          [<FingerprintRoundedIcon />, '传输与存储加密', '全链路加密传输，本地数据落盘加密，守护关系需双向确认。'],
          [<LockRoundedIcon />, '位置默认关闭', '位置共享默认关闭，仅在开启后于签到时段使用，可随时撤回。'],
          [<PersonRoundedIcon />, '绝不出售数据', '不做广告变现，不向任何第三方出售或共享个人数据。'],
        ].map(([icon, title, desc], i) => (
          <Paper key={i} variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
            <Box sx={{ color: 'success.main' }}>{icon}</Box>
            <Typography sx={{ mt: 1.5, fontWeight: 650 }}>{title as string}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: .5, lineHeight: 1.7 }}>{desc as string}</Typography>
          </Paper>
        ))}
      </Box>

      <Title title="常见问题" />
      <Box sx={{ mb: 6 }}>
        {FAQS.map((faq, i) => (
          <Accordion key={faq.q} expanded={expanded === i} onChange={(_, v) => setExpanded(v ? i : false)}>
            <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}><Typography sx={{ fontWeight: 550 }}>{faq.q}</Typography></AccordionSummary>
            <AccordionDetails><Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.8 }}>{faq.a}</Typography></AccordionDetails>
          </Accordion>
        ))}
      </Box>

      <Paper sx={{ p: { xs: 3, md: 5 }, borderRadius: 4, textAlign: 'center', color: '#fff', background: 'linear-gradient(90deg,#c2410c,#f59e0b)' }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>今晚就设好第一个签到时间</Typography>
        <Typography variant="body2" sx={{ mt: 1, opacity: .85 }}>每天一句「我在」，换成一夜安稳的睡眠</Typography>
        <Stack direction="row" spacing={1.5} sx={{ mt: 3, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Button variant="contained" startIcon={<DownloadRoundedIcon />} sx={{ bgcolor: '#fff', color: '#c2410c', borderRadius: 999 }} onClick={() => window.alert('安装包准备中，留下邮箱可第一时间获得下载链接')}>下载「在吗」</Button>
          <Button variant="outlined" startIcon={<MailRoundedIcon />} href="mailto:contact@alsoapp.com?subject=在吗 App 咨询" sx={{ color: '#fff', borderColor: 'rgba(255,255,255,.6)', borderRadius: 999 }}>联系我们</Button>
        </Stack>
      </Paper>
    </WebsiteLayout>
  )
}

function Title({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <Box sx={{ textAlign: 'center', mb: 3 }}>
      <Typography variant="h5" sx={{ fontWeight: 700 }}>{title}</Typography>
      {subtitle && <Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{subtitle}</Typography>}
    </Box>
  )
}
