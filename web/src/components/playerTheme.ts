/**
 * 播放器浮层的统一视觉语言（Apple 玻璃体系）。
 *
 * 播放器里现在有十几种浮层：底部操作栏、清晰度/倍速/字幕小弹层、设置面板、
 * 选集抽屉、弹幕面板、VR 工具条、错误提示……以前每一处都自己写一遍圆角、
 * 边框、透明度，于是同一屏里出现了好几种不同的浮层样式，看起来就「乱」。
 *
 * 这里把冒泡、排版、图标按钮等重复的类名收敛成常量：改一次全部同步，
 * 新加控件也不会再各写一套。
 *
 * 玻璃约定（与全站一致）：
 * - 浮层用半透明深色玻璃 + backdrop-blur + 1px 高光描边 + 大范围柔光阴影
 * - 压在视频上的文字统一用白色系，不透明度不低于 0.8（正文对比度 ≥ 4.5:1）
 * - 控件命中区不小于 32px（移动端 40px），焦点环可见
 */

/** 浮层底色：深色半透明玻璃。模糊失效时由 index.css 的 @supports 降级为实底。 */
const PANEL_BG = 'bg-black/60'

/** 浮层描边：1px 亮色发丝线，让玻璃在暗画面上仍有边界。 */
const PANEL_BORDER = 'border border-white/15'

/** 浮层外圈阴影：暗背景下用大范围柔光，避免出现一圈生硬的黑边。 */
const PANEL_SHADOW = 'shadow-[0_24px_64px_-20px_rgba(0,0,0,0.85),0_2px_8px_rgba(0,0,0,0.4)]'

/** 顶部内高光：玻璃材质的「受光边」。 */
const PANEL_HIGHLIGHT = 'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-white/25'

/** 玻璃模糊：浮层用最强一档（40px）+ 提饱和。 */
const PANEL_BLUR = 'backdrop-blur-3 backdrop-saturate-glass'

/** 小弹层（清晰度/倍速/字幕/设置）：贴着操作栏向上弹出。 */
export const PLAYER_POPOVER =
  `relative z-40 overflow-hidden rounded-glass-md ${PANEL_BORDER} ${PANEL_BG} py-1 text-white ${PANEL_SHADOW} ${PANEL_HIGHLIGHT} ${PANEL_BLUR}`

/**
 * 右侧抽屉（选集/弹幕设置）：整条贴住播放区域右边缘，通到顶底。
 *
 * 小屏上留出 12% 的宽度而不是铺满：这样顶栏的返回按钮和标题仍然露在外面，
 * 用户不用先关抽屉才能返回（铺满时唯一的出口只剩标题栏上的关闭按钮）。
 */
export const PLAYER_DRAWER =
  `relative flex h-full w-[88%] flex-col border-white/15 ${PANEL_BG} text-white ${PANEL_SHADOW} ${PANEL_BLUR} sm:w-[380px] sm:border-l`

/**
 * 底部动作面板（竖屏剧场模式）：贴着整个屏幕底部向上弹出，高度按视口
 * 计算（最高 86dvh），因此手机上能容纳的选项远多于贴视频区弹出的版本。
 *
 * 用 fixed 而不是 absolute：播放区在竖屏剧场模式里只有 16:9 一小块，
 * 若以它为定位基准，面板最高只能到视频高度的 72%，内容会被压得很窄。
 */
export const PLAYER_SHEET =
  `player-sheet-height fixed inset-x-0 bottom-0 z-40 flex min-h-[10rem] flex-col overflow-hidden rounded-t-glass-xl border border-b-0 border-white/15 ${PANEL_BG} text-white ${PANEL_SHADOW} ${PANEL_HIGHLIGHT} ${PANEL_BLUR}`

/** 底部动作面板的标题栏（带关闭按钮）。 */
export const PLAYER_SHEET_HEADER =
  'flex shrink-0 items-center justify-between gap-2 border-b border-white/12 px-4 py-2.5'

/**
 * 底部动作面板的可滚动内容区：底部垫上安全区高度避免 iPhone 小横条遮挡，
 * 并把面板内所有按钮抬到 40px，手机上手指点得准。
 */
export const PLAYER_SHEET_BODY =
  'min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-2 [&_button]:min-h-10'

/** 操作栏里的图标按钮。所有图标按钮共用同一尺寸与悬停反馈，排在一起才整齐。 */
export const PLAYER_ICON_BUTTON =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/85 transition-all duration-200 ease-apple hover:bg-white/15 hover:text-white active:scale-[0.94] disabled:cursor-not-allowed disabled:text-white/30 disabled:hover:bg-transparent sm:h-9 sm:w-9'

/** 带文字的按钮（清晰度/倍速/选集）。文字按钮和图标按钮同高，基线才对得齐。 */
export const PLAYER_TEXT_BUTTON =
  'flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium text-white/85 transition-all duration-200 ease-apple hover:bg-white/15 hover:text-white active:scale-[0.97] disabled:cursor-not-allowed disabled:text-white/30 disabled:hover:bg-transparent sm:h-9 sm:px-3 sm:text-xs'

/** 弹层/面板里的一行选项。 */
export const PLAYER_MENU_ITEM =
  'flex w-full items-center gap-2 rounded-glass-sm px-2.5 py-2 text-left text-xs text-white/85 transition-colors duration-150 hover:bg-white/12 hover:text-white'

/** 弹层里的小标题（「115 云端」「本地 HLS」这类分组名）。 */
export const PLAYER_MENU_LABEL =
  'px-3 pb-1 pt-2 text-[10px] uppercase tracking-wide text-white/55'

/** 分组之间的分隔线。 */
export const PLAYER_MENU_DIVIDER = 'my-1 h-px bg-white/12'

/** 抽屉/面板的标题栏。 */
export const PLAYER_PANEL_HEADER =
  'flex shrink-0 items-center justify-between gap-2 border-b border-white/12 px-4 py-3'

/** 分段选择（播放方式、投影方式这类互斥选项）。 */
export const PLAYER_SEGMENT_GROUP = 'flex items-center gap-1 rounded-full bg-white/10 p-0.5'
export const PLAYER_SEGMENT = 'flex-1 rounded-full px-2 py-1 text-[11px] font-medium transition-all duration-200 ease-apple'
export const PLAYER_SEGMENT_ON = 'bg-white text-black shadow-sm'
export const PLAYER_SEGMENT_OFF = 'text-white/80 hover:bg-white/12 hover:text-white'

/** 开关状态的绿色小点（例如弹幕已加载、VR 素材已识别）。 */
export const PLAYER_STATUS_DOT = 'h-1.5 w-1.5 shrink-0 rounded-full'

/**
 * 进度条/音量条上的隐形 range 输入。
 *
 * 视觉部分（轨道、已播放段、圆点手柄）全部自己画，原生 range 只负责三件事：
 * 点击定位、拖拽、键盘与无障碍语义。所以它必须完全透明——但**不能**
 * pointer-events-none，否则拖不动。
 */
export const PLAYER_RANGE_OVERLAY =
  'absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent outline-none ' +
  'focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent ' +
  '[&::-webkit-slider-runnable-track]:bg-transparent ' +
  '[&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none ' +
  '[&::-moz-range-track]:bg-transparent ' +
  '[&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:border-0 ' +
  '[&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:bg-transparent'

/** 自绘的细轨道。悬停时整条轨道加粗，是 B 站进度条最直观的那点反馈。 */
export const PLAYER_TRACK =
  'pointer-events-none absolute inset-x-0 h-[3px] rounded-full bg-white/30 transition-[height] duration-150'
export const PLAYER_TRACK_FILL = 'pointer-events-none absolute inset-y-0 left-0 rounded-full'
