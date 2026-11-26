/**
 * MeBox 前端 UI 预览用的临时 Mock API（仅用于本地联调，不参与生产构建）。
 *
 *   node dev-mock-api.mjs            # 监听 8080，供 vite 的 /api 代理转发
 *
 * 数据全部是内存里的演示数据，海报由本服务直接产出 SVG，不依赖外网。
 * 账号：任意用户名 / 任意密码（默认 admin 角色）。
 */
import http from 'node:http'

const PORT = Number(process.env.MOCK_API_PORT || 8080)

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
const ACCESS_TOKEN = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({
  sub: 'u-admin',
  role: 'admin',
  exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365,
})}.mock-signature`

const USER = {
  id: 'u-admin',
  username: 'admin',
  role: 'admin',
  tier: 'plus',
  nickname: 'Preview',
  force_password_reset: false,
  is_active: true,
  hide_adult: true,
  allowed_library_ids: [],
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
}

const TOKENS = {
  access_token: ACCESS_TOKEN,
  refresh_token: 'mock-refresh-token',
  expires_in: 86400 * 365,
  token_type: 'Bearer',
}

// ── 演示媒体数据 ────────────────────────────────────────────────
const posterSVG = (id) => `/api/mock-art/poster-${id}.svg`
const backdropSVG = (id) => `/api/mock-art/backdrop-${id}.svg`

let seq = 0
function makeMedia(title, lib, { year = 2024, rating = 8.4, overview = '', backdrop = true } = {}) {
  seq += 1
  return {
    id: `m-${lib.id}-${seq}`,
    library_id: lib.id,
    library_name: lib.name,
    display_library_id: lib.id,
    display_library_name: lib.name,
    title,
    original_name: title,
    path: `/media/${lib.name}/${title}.mkv`,
    size_bytes: 8_000_000_000,
    duration_sec: 7200,
    width: 3840,
    height: 2160,
    video_codec: 'hevc',
    audio_codec: 'eac3',
    container: 'mkv',
    poster_url: posterSVG(seq),
    backdrop_url: backdrop ? backdropSVG(seq) : '',
    overview:
      overview ||
      '这是一段用于界面预览的示例简介。画面、排版、间距与真实媒体条目保持一致，方便确认真实数据下的观感。',
    rating,
    year,
    release_date: `${year}-06-01`,
    season_num: 0,
    episode_num: 0,
    availability_state: 'available',
    updated_at: '2024-06-01T00:00:00Z',
    created_at: '2024-06-01T00:00:00Z',
  }
}

const LIBRARY_SEEDS = [
  {
    id: 'lib-movie',
    name: '电影',
    type: 'movie',
    carousel: true,
    titles: ['星际穿越', '沙丘 2', '银翼杀手 2049', '奥本海默', '盗梦空间', '蝙蝠侠', '蜘蛛侠：纵横宇宙', '疯狂的麦克斯', '降临', '寄生虫', '小丑', '信条'],
  },
  {
    id: 'lib-tv',
    name: '电视剧',
    type: 'series',
    carousel: true,
    titles: ['三体', '最后生还者', '继承之战', '怪奇物语', '王冠', '曼达洛人', '风骚律师', '暗黑', '西部世界', '切尔诺贝利', '黑镜', '毒枭'],
  },
  {
    id: 'lib-anime',
    name: '动漫',
    type: 'anime',
    carousel: true,
    titles: ['进击的巨人', '鬼灭之刃', '咒术回战', '权力的游戏', '赛博朋克：边缘行者', '葬送的芙莉莲', '孤独摇滚', '灵能百分百'],
  },
  {
    id: 'lib-variety',
    name: '综艺',
    type: 'shows',
    carousel: false,
    titles: ['乐队的夏天', '脱口秀大会', '向往的生活', '圆桌派', '奔跑吧', '极限挑战'],
  },
  {
    id: 'lib-doc',
    name: '纪录片',
    type: 'movie',
    carousel: false,
    titles: ['地球脉动', '宇宙时空之旅', '寿司之神', '徒手攀岩', '蓝色星球'],
  },
  {
    id: 'lib-music',
    name: '音乐现场',
    type: 'music',
    carousel: false,
    titles: ['科切拉现场', '蓝色音符之夜', '维也纳新年音乐会'],
  },
]

const LIBRARIES = []
const CATALOG = {}
for (const seed of LIBRARY_SEEDS) {
  const lib = {
    id: seed.id,
    name: seed.name,
    path: `/media/${seed.name}`,
    type: seed.type,
    enabled: true,
    sort_order: LIBRARIES.length,
    carousel_enabled: seed.carousel,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-06-01T00:00:00Z',
  }
  lib.cards = seed.titles.map((title, index) =>
    makeMedia(title, lib, {
      year: 2024 - (index % 8),
      rating: 7.6 + ((index * 3) % 20) / 10,
      backdrop: seed.carousel,
    }),
  )
  lib.total = lib.cards.length
  CATALOG[seed.id] = lib.cards
  LIBRARIES.push(lib)
}

function libraryPayload(lib, withPreview, limit = 10) {
  const base = { ...lib, total: lib.total }
  delete base.cards
  if (!withPreview) return base
  return {
    ...base,
    cards: lib.cards.slice(0, limit).map((media) => ({
      key: media.id,
      rep: media,
      count: 1,
      last_added_at: media.updated_at,
    })),
  }
}

const CONTINUE = LIBRARIES[0].cards.slice(0, 6).map((media, index) => ({
  history: {
    id: `h-${index}`,
    media_id: media.id,
    position_ms: (index + 1) * 12 * 60 * 1000,
    duration_ms: 120 * 60 * 1000,
    completed: false,
    watched_at: '2024-06-02T00:00:00Z',
    created_at: '2024-06-01T00:00:00Z',
    updated_at: '2024-06-02T00:00:00Z',
  },
  media: { ...media, season_num: 1, episode_num: index + 1 },
}))

// ── SVG 占位物料 ────────────────────────────────────────────────
const PALETTES = [
  ['#1f2937', '#0b1220', '#3b82f6'],
  ['#2b1b17', '#120a08', '#f59e0b'],
  ['#1b2a24', '#08120f', '#34d399'],
  ['#241b2f', '#0e0912', '#a78bfa'],
  ['#2a1b1f', '#120a0c', '#fb7185'],
  ['#1b2230', '#080b12', '#38bdf8'],
]

function escapeXML(text) {
  return String(text).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c])
}

function artworkSVG(kind, name) {
  const index = Number(String(name).replace(/\D/g, '')) || 0
  const [from, to, accent] = PALETTES[index % PALETTES.length]
  const wide = kind === 'backdrop'
  const w = wide ? 1600 : 600
  const h = wide ? 900 : 900
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>
    </linearGradient>
    <radialGradient id="glow" cx="78%" cy="18%" r="62%">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.55"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>
  <rect width="${w}" height="${h}" fill="url(#glow)"/>
  <circle cx="${w * 0.82}" cy="${h * 0.22}" r="${wide ? 260 : 180}" fill="${accent}" opacity="0.16"/>
  <circle cx="${w * 0.2}" cy="${h * 0.78}" r="${wide ? 200 : 140}" fill="#ffffff" opacity="0.05"/>
  <text x="${w * 0.08}" y="${h * 0.9}" fill="#ffffff" opacity="0.9" font-size="${wide ? 54 : 40}"
        font-family="PingFang SC, Microsoft YaHei, Noto Sans CJK SC, sans-serif" font-weight="600">MeBox Preview</text>
  <text x="${w * 0.08}" y="${h * 0.95}" fill="#ffffff" opacity="0.45" font-size="${wide ? 24 : 20}"
        font-family="PingFang SC, Microsoft YaHei, sans-serif">Demo artwork · ${escapeXML(kind)}</text>
</svg>`
}

// ── HTTP ────────────────────────────────────────────────────────
function send(res, status, body, headers = {}) {
  if (Buffer.isBuffer(body)) {
    res.writeHead(status, headers)
    res.end(body)
    return
  }
  const payload = JSON.stringify(body ?? null)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  })
  res.end(payload)
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
    })
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        resolve({})
      }
    })
  })
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
  const path = url.pathname
  const method = (req.method || 'GET').toUpperCase()

  // 缩略图直接由 mock 产出，离线下也能看到完整海报墙
  if (path.startsWith('/api/mock-art/')) {
    const file = path.slice('/api/mock-art/'.length)
    const kind = file.startsWith('backdrop') ? 'backdrop' : 'poster'
    res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'max-age=3600' })
    res.end(artworkSVG(kind, file))
    return
  }

  // 一键预览入口：写入本地会话后跳首页（仅 Mock 使用，方便直接看媒体库首页）
  if (path === '/api/dev-login') {
    const session = JSON.stringify({
      state: { token: ACCESS_TOKEN, refreshToken: TOKENS.refresh_token, user: USER, tier: 'plus' },
      version: 0,
    })
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(`<!doctype html><meta charset="utf-8"><script>
try { localStorage.setItem('mebox-auth', ${JSON.stringify(session)}) } catch (e) {}
location.replace('/')
</script>正在进入预览…`)
    return
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const body = await readBody(req)
    const username = String(body.username || 'admin')
    send(res, 200, { user: { ...USER, username }, tokens: TOKENS })
    return
  }
  if (path === '/api/auth/refresh' && method === 'POST') {
    send(res, 200, {
      code: 0,
      message: 'ok',
      data: { token: ACCESS_TOKEN, refresh_token: TOKENS.refresh_token, expires_in: TOKENS.expires_in, token_type: 'Bearer' },
    })
    return
  }
  if (path === '/api/auth/permissions' && method === 'GET') {
    const all = [
      'can_view_dashboard', 'can_play_media', 'can_cast', 'can_external_player', 'can_favorite',
      'can_view_history', 'can_edit_media', 'can_rescrape', 'can_use_ai', 'can_capture_frames',
      'can_manage_downloads', 'can_manage_subscriptions', 'can_manage_sites', 'can_use_ai_assistant',
      'can_manage_users', 'can_manage_files', 'can_manage_strm', 'can_access_settings',
    ]
    send(res, 200, {
      role: 'admin',
      tier: 'plus',
      is_super: true,
      permissions: Object.fromEntries(all.map((key) => [key, true])),
    })
    return
  }

  if (path === '/api/me' && method === 'GET') {
    send(res, 200, USER)
    return
  }
  if (path === '/api/me/pinned-libraries') {
    if (method === 'PUT') {
      const body = await readBody(req)
      send(res, 200, { library_ids: body.library_ids ?? [] })
    } else {
      send(res, 200, { library_ids: [] })
    }
    return
  }
  if (path === '/api/me/library-tags') {
    if (method === 'PUT') {
      const body = await readBody(req)
      send(res, 200, { tags: body.tags ?? null })
    } else {
      send(res, 200, { tags: null })
    }
    return
  }

  if (path === '/api/play-profiles') {
    send(res, 200, [])
    return
  }

  if (path === '/api/reader/profile') {
    if (method === 'PUT') {
      const body = await readBody(req)
      send(res, 200, { profile: body })
    } else {
      send(res, 200, { profile: null })
    }
    return
  }
  if (path === '/api/reader/book-groups') {
    send(res, 200, { groups: [] })
    return
  }

  if (path === '/api/libraries' && method === 'GET') {
    const ids = (url.searchParams.get('ids') || '').split(',').filter(Boolean)
    const withPreview = url.searchParams.get('with_preview') === '1' || ids.length > 0
    const limit = Number(url.searchParams.get('preview_limit') || 10)
    const rows = (ids.length > 0 ? LIBRARIES.filter((lib) => ids.includes(lib.id)) : LIBRARIES).map((lib) =>
      libraryPayload(lib, withPreview, Number.isFinite(limit) && limit > 0 ? limit : 10),
    )
    send(res, 200, rows)
    return
  }

  const libMatch = path.match(/^\/api\/libraries\/([^/]+)$/)
  if (libMatch && method === 'GET') {
    const lib = LIBRARIES.find((item) => item.id === libMatch[1])
    if (lib) {
      send(res, 200, { ...libraryPayload(lib, false), total: lib.total })
      return
    }
  }

  if (path === '/api/watch-history/continue' && method === 'GET') {
    const limit = Number(url.searchParams.get('limit') || 12)
    send(res, 200, CONTINUE.slice(0, Number.isFinite(limit) ? limit : 12))
    return
  }
  if (path === '/api/watch-history' && method === 'GET') {
    send(res, 200, CONTINUE.map((row) => row.history))
    return
  }
  if (path === '/api/watch-history/stats') {
    send(res, 200, { total: 0, completed: 0, incomplete: 0, total_duration_ms: 0, days: [] })
    return
  }

  const episodesMatch = path.match(/^\/api\/media\/([^/]+)\/episodes$/)
  if (episodesMatch && method === 'GET') {
    const found = Object.values(CATALOG).flat().find((media) => media.id === episodesMatch[1])
    const isSeries = found && (found.library_id === 'lib-tv' || found.library_id === 'lib-anime')
    if (found && isSeries) {
      const source = CATALOG[found.library_id].slice(0, 8)
      const episodes = source.map((media, index) => ({
        ...media,
        id: `${media.id}-ep${index + 1}`,
        title: found.title,
        episode_title: `第 ${index + 1} 集`,
        season_num: 1,
        episode_num: index + 1,
      }))
      send(res, 200, { items: episodes, total: episodes.length })
      return
    }
    send(res, 200, { items: [], total: 0 })
    return
  }

  const mediaMatch = path.match(/^\/api\/media\/([^/]+)$/)
  if (mediaMatch && method === 'GET') {
    const found = Object.values(CATALOG).flat().find((media) => media.id === mediaMatch[1])
    if (found) {
      send(res, 200, found)
      return
    }
  }

  // 未实现的接口统一返回空数组，保证首页各区块的加载链路不中断
  if (method === 'GET') {
    send(res, 200, [])
    return
  }
  send(res, 200, {})
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[mock-api] listening on http://127.0.0.1:${PORT}`)
  console.log(`[mock-api] libraries=${LIBRARIES.length} media=${Object.values(CATALOG).flat().length}`)
})
