/** 游戏库加载错误码，用于稳定映射界面状态。 */
export type LibraryErrorCode =
  | 'not_configured'
  | 'game_details_private'
  | 'network_error'
  | 'timeout_error'
  | 'forbidden_error'
  | 'rate_limit_error'
  | 'server_error'
  | 'unknown_error'

/** 游戏库错误状态。原始错误仅作为详情展示，不再兼任错误码。 */
export interface LibraryErrorState {
  code: LibraryErrorCode
  message?: string
}

/** 游戏库同步阶段。扩展数据始终在后台补全。 */
export type LibrarySyncStage = 'idle' | 'core' | 'metadata' | 'achievements' | 'complete'

export interface SyncCounter {
  completed: number
  total: number
  failed: number
}

export interface LibrarySyncProgress {
  metadata: SyncCounter
  achievements: SyncCounter
}

/** 快照中仅保存恢复首屏需要的核心游戏字段。 */
export interface OwnedGameCore {
  appId: number
  name: string
  playtimeForever: number
  playtime2Weeks: number
  playtimeWindows: number
  playtimeMac: number
  playtimeLinux: number
  iconUrl: string
  contentDescriptorIds?: number[]
  rtimeLastPlayed?: number
  communityVisibleStats?: boolean
}

export interface CachedLibrarySnapshot {
  steamId: string
  playerSummary: import('./steam').PlayerSummary | null
  games: OwnedGameCore[]
  cachedAt: number
}
