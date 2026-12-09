import { Box, Button, Stack, Typography } from '@mui/material'
import SearchOffRoundedIcon from '@mui/icons-material/SearchOffRounded'

interface EmptyStateProps {
  title?: string
  description?: string
  actionLabel?: string
  onAction?: () => void
}

export function EmptyState({
  title = '没有找到匹配的应用',
  description = '试试更短的关键词，或清除分类筛选。',
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <Stack
      spacing={1.5}
      sx={{ py: { xs: 8, md: 12 }, px: 2, textAlign: 'center', color: 'text.secondary', alignItems: 'center' }}
    >
      <Box
        sx={{
          width: 64,
          height: 64,
          borderRadius: 4,
          display: 'grid',
          placeItems: 'center',
          bgcolor: 'var(--md-sys-color-surface-container)',
          color: 'var(--md-sys-color-on-surface-variant)',
        }}
      >
        <SearchOffRoundedIcon />
      </Box>
      <Typography variant="h6" color="text.primary">
        {title}
      </Typography>
      <Typography variant="body2">{description}</Typography>
      {actionLabel && onAction && (
        <Button variant="outlined" onClick={onAction} sx={{ mt: 1 }}>
          {actionLabel}
        </Button>
      )}
    </Stack>
  )
}
