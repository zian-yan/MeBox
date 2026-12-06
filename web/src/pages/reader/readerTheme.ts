/**
 * 阅读器浮层的统一视觉语言（Apple 玻璃体系），与 playerTheme.ts 同构。
 *
 * 阅读器里同样有十几种浮层：顶部栏、底部控制条、目录抽屉、设置气泡、
 * 听书面板、换源面板……集中在常量里改一次即可全同步，也避免在
 * ReaderViewPage.tsx（≈2300 行）里散落硬编码类名。
 *
 * 玻璃约定：
 * - 浮层用半透明玻璃 + backdrop-blur + 1px 高光描边 + 大范围柔光阴影
 * - 压在正文/漫画/视频之上的文字统一白色系，不透明度不低于 0.8
 * - 重复内容（书架卡、章节行）不开 backdrop-filter
 */

/** 浮层底色：阅读器始终是暗底（正文区自带深色背景），所以用深色玻璃。 */
const PANEL_BG = 'bg-black/60'

/** 浮层描边：1px 亮色发丝线。 */
const PANEL_BORDER = 'border border-white/15'

/** 浮层外圈阴影：暗背景下用大范围柔光。 */
const PANEL_SHADOW = 'shadow-[0_24px_64px_-20px_rgba(0,0,0,0.85),0_2px_8px_rgba(0,0,0,0.4)]'

/** 顶部内高光：玻璃材质的「受光边」。 */
const PANEL_HIGHLIGHT = 'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-white/25'

/** 玻璃模糊：浮层用最强一档（40px）+ 提饱和。 */
const PANEL_BLUR = 'backdrop-blur-3 backdrop-saturate-glass'

/** 顶部栏：贴在正文之上，随滚动渐显。 */
export const READER_TOP_BAR =
  `pointer-events-auto absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-3 border-b border-white/12 ${PANEL_BG} px-3 py-2.5 text-white ${PANEL_BLUR}`

/** 底部控制条：进度 + 上一章/下一章 + 目录/设置入口。 */
export const READER_BOTTOM_BAR =
  `pointer-events-auto absolute inset-x-0 bottom-0 z-30 border-t border-white/12 ${PANEL_BG} px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] pt-2 text-white ${PANEL_BLUR}`

/** 目录 / 换源 / 设置这类从侧边或底部滑出的面板。 */
export const READER_DRAWER =
  `relative flex h-full w-[88%] flex-col border-white/15 ${PANEL_BG} text-white ${PANEL_SHADOW} ${PANEL_BLUR} sm:w-[380px] sm:border-l`

/** 底部动作面板（设置、换源、听书控制）：贴屏幕底部向上弹出。 */
export const READER_SHEET =
  `fixed inset-x-0 bottom-0 z-40 flex max-h-[86dvh] flex-col overflow-hidden rounded-t-glass-xl border border-b-0 border-white/15 ${PANEL_BG} text-white ${PANEL_SHADOW} ${PANEL_HIGHLIGHT} ${PANEL_BLUR}`

/** 底部动作面板标题栏。 */
export const READER_SHEET_HEADER =
  'flex shrink-0 items-center justify-between gap-2 border-b border-white/12 px-4 py-2.5'

/** 底部动作面板内容区：垫安全区，抬高按钮命中区。 */
export const READER_SHEET_BODY =
  'min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-2 [&_button]:min-h-10'

/** 图标按钮：所有图标按钮同尺寸同反馈，排在一起才整齐。 */
export const READER_ICON_BUTTON =
  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/85 transition-all duration-200 ease-apple hover:bg-white/15 hover:text-white active:scale-[0.94] disabled:cursor-not-allowed disabled:text-white/30 disabled:hover:bg-transparent sm:h-10 sm:w-10'

/** 带文字的按钮（目录/设置/换源）。与图标按钮同高，基线才对得齐。 */
export const READER_TEXT_BUTTON =
  'flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-medium text-white/85 transition-all duration-200 ease-apple hover:bg-white/15 hover:text-white active:scale-[0.97] disabled:cursor-not-allowed disabled:text-white/30 disabled:hover:bg-transparent sm:h-10 sm:px-3.5'

/** 面板里的一行选项（章节、书源、设置项）。 */
export const READER_LIST_ITEM =
  'flex w-full items-center gap-2 rounded-glass-sm px-2.5 py-2 text-left text-xs text-white/85 transition-colors duration-150 hover:bg-white/12 hover:text-white'

/** 面板里的小标题（分组名）。 */
export const READER_SECTION_LABEL =
  'px-3 pb-1 pt-2 text-[10px] uppercase tracking-wide text-white/60'

/** 分组分隔线。 */
export const READER_DIVIDER = 'my-1 h-px bg-white/12'

/** 面板标题栏。 */
export const READER_PANEL_HEADER =
  'flex shrink-0 items-center justify-between gap-2 border-b border-white/12 px-4 py-3'

/** 选中态（当前章节、当前书源、当前主题）。 */
export const READER_ACTIVE = 'bg-white/15 text-white'
export const READER_IDLE = 'text-white/85 hover:bg-white/12 hover:text-white'

/** 迷你播放条（全局常驻，覆盖在所有页面底部）。 */
export const READER_MINI_BAR =
  `pointer-events-auto fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] z-40 flex items-center gap-3 rounded-glass-xl ${PANEL_BORDER} ${PANEL_BG} px-3 py-2.5 text-white ${PANEL_SHADOW} ${PANEL_HIGHLIGHT} ${PANEL_BLUR}`

/** 卡片内的重复内容（章节行、书源行）：不开 backdrop-filter。 */
export const READER_FLAT_ROW =
  'rounded-glass-md border border-white/12 bg-white/[0.06] text-white transition-colors duration-200 hover:bg-white/12'
