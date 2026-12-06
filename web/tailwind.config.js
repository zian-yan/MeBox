/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  future: {
    // hover 样式只对真正能悬停的设备（鼠标/触控板）生效。触屏点击会让浏览器
    // 保留 :hover 状态，导致海报墙上的卡片被放大、上移、盖上「立即观影」遮罩，
    // 看起来像是整行错位、海报显示不全。
    hoverOnlyWhenSupported: true,
  },
  theme: {
    extend: {
      // Apple 风格字体栈：优先系统 SF Pro（macOS/iOS 原生观感），
      // 其他平台回落到自托管 Geist，再接中文字体。
      fontFamily: {
        display: [
          '"SF Pro Display"', '-apple-system', 'BlinkMacSystemFont', 'Geist',
          'system-ui', '"PingFang SC"', '"Hiragino Sans GB"', '"Microsoft YaHei"', 'sans-serif',
        ],
        body: [
          '"SF Pro Text"', '-apple-system', 'BlinkMacSystemFont', 'Geist',
          'system-ui', '"PingFang SC"', '"Hiragino Sans GB"', '"Microsoft YaHei"', 'sans-serif',
        ],
        mono: ['"SF Mono"', '"JetBrains Mono"', '"Fira Code"', 'ui-monospace', 'monospace'],
      },
      colors: {
        // ── Brand: Apple System Blue ──
        brand: {
          DEFAULT: '#0071e3',
          50:  '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#4aa8ff',
          500: '#0071e3',
          600: '#0066cc',
          700: '#0055ab',
          800: '#00448a',
          900: '#003a75',
          950: '#00244d',
        },
        // ── Sage: 保留语义，映射为 Apple 系统灰绿 ──
        sage: {
          DEFAULT: '#6e7d76',
          50:  '#f2f6f4',
          100: '#e4ece8',
          200: '#c9d8d1',
          300: '#a4bab0',
          400: '#6e7d76',
          500: '#56645d',
          600: '#414d47',
          700: '#333d38',
          800: '#272f2b',
          950: '#121715',
        },
        // ── Ink: Apple 文本灰阶 ──
        ink: {
          DEFAULT: '#1d1d1f',
          50:  '#6e6e73', // 次级文本
          100: '#424245', // 正文
          200: '#333336',
          300: '#1d1d1f',
          400: '#1d1d1f',
          500: '#1d1d1f',
          600: '#1d1d1f', // 标题
          700: '#000000',
          800: '#000000',
          900: '#000000',
        },
        // ── Sand: Apple 浅色中性面 ──
        sand: {
          DEFAULT: '#f5f5f7',
          50:  '#ffffff',
          100: '#f5f5f7', // 系统底色
          200: '#ececf0',
          300: '#e3e3e8', // 细分隔线
          400: '#d2d2d7',
          500: '#8e8e93',
          600: '#6e6e73',
          700: '#48484a',
          800: '#333336',
          900: '#1d1d1f',
        },
        // ── Surface: 兼容映射 ──
        surface: {
          DEFAULT: '#ffffff',
          50:  '#ffffff',
          100: '#f5f5f7',
          200: '#ececf0',
          300: '#e3e3e8',
          400: '#d2d2d7',
          500: '#8e8e93',
          600: '#3a3a3c',
          700: '#1c1c1e',
          800: '#141416',
          900: '#0a0a0b',
          950: '#000000',
        },
        // Backward compatibility colors
        primary: {
          400: '#4aa8ff',
          500: '#0071e3',
          600: '#0066cc',
        },
        accent: {
          400: '#6e7d76',
          500: '#56645d',
        },
        cream: {
          DEFAULT: '#fbfbfd',
          50:  '#ffffff',
          100: '#fbfbfd',
          200: '#f5f5f7',
          300: '#ececf0',
          400: '#8e8e93',
          500: '#6e6e73',
          600: '#48484a',
          700: '#1d1d1f',
          800: '#000000',
          900: '#000000',
        },
        // ── 玻璃材质三层（映射 index.css 的 CSS 变量，随主题自动切换）──
        glass: {
          1: 'var(--app-glass-1)',
          2: 'var(--app-glass-2)',
          3: 'var(--app-glass-3)',
        },
        // ── 玻璃上 / 图片视频上的文字色 ──
        'on-glass': 'var(--app-on-glass)',
        'on-glass-muted': 'var(--app-on-glass-muted)',
        'on-media': 'var(--app-on-media)',
        'on-media-muted': 'var(--app-on-media-muted)',
      },
      fontSize: {
        '2xs': ['0.625rem', { lineHeight: '0.875rem' }],
      },
      borderRadius: {
        '4xl': '2rem',
        '5xl': '2.5rem',
        // 玻璃圆角阶梯。刻意用 glass- 前缀，避免覆盖 Tailwind 自带的
        // rounded-sm/md/lg/xl/2xl（现有 60+ 页面在用）。
        'glass-xs': 'var(--app-radius-xs)',
        'glass-sm': 'var(--app-radius-sm)',
        'glass-md': 'var(--app-radius-md)',
        'glass-lg': 'var(--app-radius-lg)',
        'glass-xl': 'var(--app-radius-xl)',
        'glass-2xl': 'var(--app-radius-2xl)',
      },
      spacing: {
        '18': '4.5rem',
        '88': '22rem',
      },
      transitionTimingFunction: {
        // Apple 常用的「平滑收尾」曲线，动效收得更柔
        apple: 'cubic-bezier(0.16, 1, 0.3, 1)',
        'apple-emphasis': 'cubic-bezier(0.32, 0.72, 0, 1)',
      },
      transitionDuration: {
        '400': '400ms',
        '600': '600ms',
        '150': '150ms',
        '250': '250ms',
      },
      boxShadow: {
        // 极浅的分层阴影，靠圆角与描边建立层级（Abyss / Apple TV 思路）
        'card': '0 1px 2px rgba(0,0,0,0.04), 0 8px 24px -12px rgba(0,0,0,0.14)',
        'card-hover': '0 2px 6px rgba(0,0,0,0.06), 0 24px 48px -18px rgba(0,0,0,0.28)',
        'elevated': '0 24px 64px -20px rgba(0,0,0,0.36), 0 2px 8px rgba(0,0,0,0.06)',
        'sidebar': '1px 0 0 rgba(0,0,0,0.06)',
        'glass': '0 8px 40px -12px rgba(0,0,0,0.32)',
        'hero': '0 40px 120px -40px rgba(0,0,0,0.65)',
        // 玻璃三层阴影（随主题变量切换）
        'glass-1': 'var(--app-glass-1-shadow)',
        'glass-2': 'var(--app-glass-2-shadow)',
        'glass-3': 'var(--app-glass-3-shadow)',
      },
      backdropBlur: {
        '2.5xl': '40px',
        // 玻璃三层模糊强度
        1: 'var(--app-glass-blur-1)',
        2: 'var(--app-glass-blur-2)',
        3: 'var(--app-glass-blur-3)',
      },
      backdropSaturate: {
        glass: '180%',
      },
    },
  },
  plugins: [],
}
