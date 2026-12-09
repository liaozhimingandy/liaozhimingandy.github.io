import { Box, Button, Chip, Paper, Stack, Typography } from '@mui/material'
import MailRoundedIcon from '@mui/icons-material/MailRounded'
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded'
import { Link as RouterLink } from 'react-router-dom'
import { WebsiteLayout } from '@/components/WebsiteLayout'

const TOC = [
  ['section-1', '一', '我们收集的信息'],
  ['section-2', '二', '信息的使用'],
  ['section-3', '三', 'Cookie 与同类技术'],
  ['section-4', '四', '信息共享与披露'],
  ['section-5', '五', '数据存储与安全'],
  ['section-6', '六', '第三方服务与外部链接'],
  ['section-7', '七', '未成年人保护'],
  ['section-8', '八', '隐私政策的更新'],
  ['section-9', '九', '如何联系我们'],
] as const

const SUMMARY = [
  'alsoapp.com 是静态站点，不提供注册登录，不主动收集您的身份信息；',
  '本系统会记录必要的服务器访问日志，用于安全防护；',
  '我们使用百度统计了解匿名聚合的页面访问情况，以便改进内容；',
  '只有您主动发送邮件时，我们才会收到您的邮箱与来信内容；我们绝不出售、出租您的个人信息。',
]

export function PrivacyPage() {
  return (
    <WebsiteLayout title="隐私政策">
      <Box sx={{ maxWidth: 900, mx: 'auto' }}>
        <Typography variant="h4" sx={{ fontWeight: 700 }}>隐私政策</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>更新日期：2026 年 10 月 28 日 · 生效日期：2026 年 10 月 28 日</Typography>

        <Paper sx={{ p: 3, my: 4, borderRadius: 3 }}>
          <Typography sx={{ fontWeight: 650, mb: 1.5 }}>概要</Typography>
          <Stack spacing={1}>
            {SUMMARY.map((line) => (
              <Stack key={line} direction="row" spacing={1}>
                <CheckCircleRoundedIcon color="success" fontSize="small" />
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.8 }}>{line}</Typography>
              </Stack>
            ))}
          </Stack>
        </Paper>

        <Paper sx={{ p: 3, mb: 4, borderRadius: 3 }}>
          <Typography sx={{ fontWeight: 650, mb: 1.5 }}>目录</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1 }}>
            {TOC.map(([id, no, title]) => (
              <Typography key={id} component="a" href={`#${id}`} variant="body2" sx={{ color: 'text.secondary', textDecoration: 'none', '&:hover': { color: 'primary.main' } }}>
                {no}、{title}
              </Typography>
            ))}
          </Box>
        </Paper>

        <Stack spacing={4} sx={{ '& h2': { fontSize: 18, fontWeight: 650, mb: 1.5 }, '& p': { fontSize: 14, lineHeight: 1.9, color: 'text.secondary', mb: 1.5 } }}>
          <Typography component="p">
            alsoapp.com（以下简称「本网站」）是 alsoapp 团队的官方站点，用于展示团队开发的软件产品（如 WeDesk 远程桌面、「在吗」定时签到 App）及团队信息。我们深知个人信息对您的重要性，将按照法律法规的要求，并参照业界成熟的安全标准，尽力保护您的信息安全。
          </Typography>

          <Box id="section-1">
            <Typography component="h2">一、我们收集的信息</Typography>
            <Typography component="p">本网站为静态站点，不提供账户注册功能，我们不会主动收集您的个人身份信息。仅在以下情形下，您的信息可能被接触或记录：</Typography>
            <Typography component="p"><b>1、服务器访问日志。</b>当您访问本网站时，站点托管服务商和 CDN / 安全防护服务商会自动记录您的 IP 地址、浏览器类型与版本、操作系统、访问时间、请求的页面等日志信息，用于保障服务安全与排查故障。</Typography>
            <Typography component="p"><b>2、网站流量统计。</b>我们使用百度统计了解页面的匿名聚合访问数据，用于改进网站内容与产品介绍。</Typography>
            <Typography component="p"><b>3、邮件往来。</b>当您主动发送邮件至我们的联系邮箱时，我们会收到您的邮箱地址、邮件主题与内容，仅用于回复咨询、处理反馈与必要的售后支持。</Typography>
          </Box>

          <Box id="section-2">
            <Typography component="h2">二、信息的使用</Typography>
            <Typography component="p">我们仅在必要范围内使用上述信息，用于保障本网站的安全、稳定与正常运行；分析聚合流量，改进网站内容；回复您的邮件咨询、处理反馈；以及遵守法律法规及监管要求的其他情形。</Typography>
          </Box>

          <Box id="section-3">
            <Typography component="h2">三、Cookie 与同类技术</Typography>
            <Typography component="p">本网站自身不设置用于追踪的 Cookie。为提供安全防护与流量统计，站点托管服务商可能设置安全验证类 Cookie（如 __cf_bm），百度统计会设置统计类 Cookie。</Typography>
            <Typography component="p">您可以通过浏览器设置清除或拒绝接受 Cookie，这通常不影响正常浏览，但可能导致统计功能失效或安全验证重复出现。</Typography>
          </Box>

          <Box id="section-4">
            <Typography component="h2">四、信息共享与披露</Typography>
            <Typography component="p">我们不会出售、出租或以其他方式将您的个人信息用于商业牟利。仅在以下情形下，我们才可能共享或披露相关信息：服务提供商（站点托管、CDN 与安全防护、百度统计）；根据法律法规、司法或行政机关的强制性要求提供；为维护您、其他用户或公众的生命、财产等重大合法权益所合理必需。</Typography>
          </Box>

          <Box id="section-5">
            <Typography component="h2">五、数据存储与安全</Typography>
            <Typography component="p">本网站部署于阿里云，服务器日志等数据可能存储于中国境外（如美国）的服务器；数据在网络传输过程中均使用 HTTPS 加密。我们将尽商业上合理的努力保障信息安全，防止信息遭到未经授权的访问、篡改或泄露。</Typography>
            <Typography component="p">如不幸发生信息安全事件，我们将按照法律法规的要求，及时向您告知事件基本情况、可能的影响、已采取的处置措施及您可自主防范的建议。</Typography>
            <Typography component="p">请您理解：互联网并非绝对安全的环境，通过邮件等渠道交流时，请妥善保护自己的敏感信息，仅在必要情形下提供。</Typography>
          </Box>

          <Box id="section-6">
            <Typography component="h2">六、第三方服务与外部链接</Typography>
            <Typography component="p">本网站可能包含指向第三方网站或服务的链接。该等第三方服务由相关方独立运营，其信息处理活动不适用本政策，而是适用第三方自己的隐私声明。</Typography>
            <Typography component="p">本政策适用于 alsoapp.com 网站本身。对于 WeDesk、「在吗」等独立应用产品，其个人信息处理规则以相应应用内另行公布的隐私政策为准。</Typography>
          </Box>

          <Box id="section-7">
            <Typography component="h2">七、未成年人保护</Typography>
            <Typography component="p">我们高度重视未成年人个人信息保护。若您是未成年人，请在监护人的陪同下阅读本政策并使用本网站；监护人有权对未成年人的相关信息进行查询、更正与删除。</Typography>
          </Box>

          <Box id="section-8">
            <Typography component="h2">八、隐私政策的更新</Typography>
            <Typography component="p">我们可能适时修订本政策。对于重大变更，我们将通过本页面公布修订后的政策，并在页面顶部更新「更新日期」。修订生效后您继续使用本网站，即表示同意受修订后政策的约束。</Typography>
          </Box>

          <Box id="section-9">
            <Typography component="h2">九、如何联系我们</Typography>
            <Typography component="p">如您对本政策有任何疑问、意见或投诉，或希望行使查询、更正、删除您的个人信息等权利，请通过以下方式与我们联系：</Typography>
            <Paper sx={{ p: 2.5, borderRadius: 3, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
              <Box sx={{ p: 1.25, borderRadius: 2, bgcolor: 'var(--md-sys-color-primary-container)', color: 'var(--md-sys-color-on-primary-container)' }}><MailRoundedIcon /></Box>
              <Box sx={{ flex: 1, minWidth: 200 }}>
                <Typography variant="body2" sx={{ fontWeight: 650 }}>alsoapp 团队</Typography>
                <Typography component="a" href="mailto:contact@alsoapp.com" variant="body2" color="primary" sx={{ textDecoration: 'none' }}>contact@alsoapp.com</Typography>
              </Box>
              <Button variant="contained" href="mailto:contact@alsoapp.com?subject=隐私政策咨询" startIcon={<MailRoundedIcon />} sx={{ borderRadius: 999 }}>发送邮件</Button>
            </Paper>
            <Typography component="p" sx={{ mt: 2 }}>为保障安全，在处理涉及您个人信息的请求前，我们可能需要先核实您的身份。我们将在收到请求后的 15 个工作日内核实并回复。</Typography>
          </Box>
        </Stack>
      </Box>
    </WebsiteLayout>
  )
}

export function TermsPage() {
  return (
    <WebsiteLayout title="服务条款">
      <Box sx={{ maxWidth: 900, mx: 'auto' }}>
        <Typography variant="h4" sx={{ fontWeight: 700 }}>服务条款</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>更新日期：2026 年 11 月 23 日 · 生效日期：2026 年 11 月 23 日</Typography>

        <Paper sx={{ p: 3, my: 4, borderRadius: 3 }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
            <CheckCircleRoundedIcon color="success" />
            <Stack spacing={1}>
              {[
                'alsoapp.com 提供「按现状」的免费在线服务与应用导航；服务可用性不作承诺，可能因维护、故障等原因中断；',
                '您使用本站产品与服务时，应遵守所在地区法律法规，不得用于任何违法或侵害他人权益的用途；',
                '数据保护与个人信息处理，详见《隐私政策》；',
                '在法律允许的最大范围内，我们对因使用本站产生的间接损失不承担责任；',
                '本条款可能适时更新，更新后将在本页发布并标注生效日期。',
              ].map((line) => <Typography key={line} variant="body2" color="text.secondary" sx={{ lineHeight: 1.8 }}>{line}</Typography>)}
            </Stack>
          </Stack>
        </Paper>

        <Paper sx={{ p: 3, borderRadius: 3 }}>
          <Chip label="条款正文" sx={{ mb: 2 }} />
          <Stack spacing={3} sx={{ '& h2': { fontSize: 16, fontWeight: 650, mb: 1 }, '& p': { fontSize: 14, lineHeight: 1.9, color: 'text.secondary' } }}>
            <Box id="section-1"><Typography component="h2">一、服务说明</Typography><Typography component="p">alsoapp.com（下称「本站」）是 Also Apps 的官方站点，提供产品介绍、应用导航与在线工具服务。本站的部分能力（如锦囊 SafeKeep 的云端同步）依赖第三方基础设施（阿里云等），相应服务可能受其服务状态影响。</Typography></Box>
            <Box id="section-2"><Typography component="h2">二、账号与安全</Typography><Typography component="p">需要登录的服务统一使用 Also Account（账户中心）认证。您应妥善保管账号凭据，并对账号下的操作负责。发现账号被盗用时，请及时通过 contact@alsoapp.com 与我们联系。</Typography></Box>
            <Box id="section-3"><Typography component="h2">三、用户行为规范</Typography><Typography component="p">您承诺不利用本站从事危害国家安全、泄露国家秘密、侵犯他人合法权益的活动；不上传、传播含有违法、侵权内容的信息；不对本站进行恶意攻击、爬取或干扰其正常运行。</Typography></Box>
            <Box id="section-4"><Typography component="h2">四、知识产权</Typography><Typography component="p">本站的页面设计、文案、图标与代码，除注明开源许可的部分外，均归本站所有。未经书面许可，不得复制、转载或用于商业用途。</Typography></Box>
            <Box id="section-5"><Typography component="h2">五、免责声明</Typography><Typography component="p">本站内容仅作参考，不构成任何专业建议。对于因不可抗力、第三方服务中断、您的误操作等原因造成的损失，本站不承担责任。</Typography></Box>
            <Box id="section-6">
              <Typography component="h2">六、联系我们</Typography>
              <Typography component="p">对本条款有任何疑问，请联系 <Typography component="a" href="mailto:contact@alsoapp.com" color="primary" sx={{ textDecoration: 'none' }}>contact@alsoapp.com</Typography>。</Typography>
            </Box>
          </Stack>
        </Paper>
        <Typography sx={{ mt: 2 }}><RouterLink to="/privacy/">查看隐私政策</RouterLink></Typography>
      </Box>
    </WebsiteLayout>
  )
}
