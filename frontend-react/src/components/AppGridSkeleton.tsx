import { Card, Grid, Skeleton, Stack } from '@mui/material'

/** 目录加载骨架：与卡片布局一致，避免加载完成后的跳动。 */
export function AppGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <Grid container spacing={2} aria-label="正在加载应用目录" role="status">
      {Array.from({ length: count }, (_, i) => (
        <Grid key={i} size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card sx={{ p: 1.75, height: 84, bgcolor: 'background.paper' }}>
            <Stack direction="row" spacing={1.5}>
              <Skeleton variant="rounded" width={46} height={46} />
              <Stack sx={{ flex: 1 }} spacing={0.75}>
                <Skeleton width="55%" height={18} />
                <Skeleton width="90%" height={14} />
              </Stack>
            </Stack>
          </Card>
        </Grid>
      ))}
    </Grid>
  )
}
