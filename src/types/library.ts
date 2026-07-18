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
