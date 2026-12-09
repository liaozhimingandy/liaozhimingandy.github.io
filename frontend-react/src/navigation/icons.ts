import type { SvgIconComponent } from '@mui/icons-material'
import {
  HomeRounded, AutoAwesomeRounded, PlayCircleRounded, BuildRounded, WorkRounded, SportsEsportsRounded,
  ShoppingBagRounded, ChatBubbleRounded, SupportAgentRounded, BookmarkRounded, SchoolRounded, StarRounded,
  SecurityRounded, ImageRounded, MusicNoteRounded, MovieRounded, CardGiftcardRounded, CodeRounded,
  PaletteRounded, FavoriteRounded, ExploreRounded, PublicRounded, LocationCityRounded, LaptopRounded,
  SmartToyRounded, RocketLaunchRounded, AccountBalanceWalletRounded, PhotoCameraRounded, LanguageRounded,
  CloudRounded,
} from '@mui/icons-material'

export const BOARD_ICON_KEYS = [
  'home', 'ai', 'ent', 'tool', 'office', 'game', 'shop', 'chat', 'service', 'book',
  'edu', 'star', 'secured', 'image', 'music', 'film', 'gift', 'code', 'palette', 'heart',
  'compass', 'earth', 'city', 'laptop', 'robot', 'rocket', 'wallet', 'camera', 'internet', 'cloud',
] as const

const MAP: Record<string, SvgIconComponent> = {
  home: HomeRounded, ai: AutoAwesomeRounded, ent: PlayCircleRounded, tool: BuildRounded,
  office: WorkRounded, game: SportsEsportsRounded, shop: ShoppingBagRounded, chat: ChatBubbleRounded,
  service: SupportAgentRounded, book: BookmarkRounded, edu: SchoolRounded, star: StarRounded,
  secured: SecurityRounded, image: ImageRounded, music: MusicNoteRounded, film: MovieRounded,
  gift: CardGiftcardRounded, code: CodeRounded, palette: PaletteRounded, heart: FavoriteRounded,
  compass: ExploreRounded, earth: PublicRounded, city: LocationCityRounded, laptop: LaptopRounded,
  robot: SmartToyRounded, rocket: RocketLaunchRounded, wallet: AccountBalanceWalletRounded,
  camera: PhotoCameraRounded, internet: LanguageRounded, cloud: CloudRounded,
}

const ALIASES: Record<string, string> = {
  auto_awesome: 'ai', sports_esports: 'game', stadia_controller: 'game', work: 'office',
  bookmarks: 'book', school: 'edu', photo: 'image', movie: 'film', savings: 'wallet',
}

export function boardIcon(key?: string): SvgIconComponent {
  return (key && (MAP[key] || MAP[ALIASES[key]])) || BookmarkRounded
}
