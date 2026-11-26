# 刮削产物统一存储

所有刮削生成的内容（元数据文件、海报 / 背景 / 剧照、演员头像、演员数据）统一写入一个
**独立产物目录**，媒体库目录（含 STRM 目录、云盘挂载、只读媒体库）默认**只读**，
不会再产生或被写入任何文件。

## 1. 目录配置

| 方式 | 键 | 说明 |
| --- | --- | --- |
| 配置文件 | `scrape.artifact_dir` | `config.yaml` / `config/*.yaml` |
| 环境变量 | `MEBOX_SCRAPE_ARTIFACT_DIR` | 容器部署推荐 |
| 设置项 | `scrape.artifact_dir` | `PUT /api/admin/settings`，保存后即时生效 |
| 默认值 | `<app.data_dir>/artifacts` | 未显式配置时使用 |

镜像开关（是否额外把 sidecar 写进媒体目录）：

| 方式 | 键 | 默认 |
| --- | --- | --- |
| 配置文件 | `scrape.mirror_media_sidecars` | `false` |
| 设置项 | `scrape.mirror_media_sidecars` | `false` |

- `false`（默认）：媒体目录零写入，适合 STRM / 网盘 / 只读库。
- `true`：在写产物目录之外，**额外**把 NFO 与 `<base>-poster.jpg` / `<base>-backdrop.jpg`
  镜像到媒体目录，供 Jellyfin / Kodi 直接扫描目录。此模式下旧行为完全保留。

Docker 部署时把该目录挂到持久卷：

```yaml
services:
  mebox:
    environment:
      MEBOX_SCRAPE_ARTIFACT_DIR: /data/artifacts
    volumes:
      - ./data:/data
```

## 2. 目录结构

```
<artifact_dir>/
├── movies/
│   └── <标题 (年份)> [<id8>]/
│       ├── movie.nfo           电影元数据（Kodi movie 结构，含 director/actor）
│       ├── poster.jpg          海报
│       └── backdrop.jpg        背景图
├── tv/
│   └── <剧名 (年份)> [<seriesKey8>]/
│       ├── tvshow.nfo          整剧元数据（plot = series_overview，含整剧演员表）
│       ├── poster.jpg          剧集海报
│       ├── backdrop.jpg        剧集背景
│       ├── S01E01.nfo          单集元数据（plot = 该集简介）
│       └── S01E01-thumb.jpg    单集剧照
└── people/
    └── <person_id>/
        ├── profile.jpg         演员头像（原始字节，扩展名按内容类型）
        └── person.json         演员数据
```

### 2.1 命名规则

| 产物 | 命名 | 说明 |
| --- | --- | --- |
| 电影目录 | `movies/<标题> (<年份>) [<id8>]` | `id8` 是媒体 ID 的 SHA-256 前 8 位，保证同名同年的不同影片不冲突 |
| 剧集目录 | `tv/<剧名> (<年份>) [<seriesKey8>]` | key 依次取 `series_id` → `tmdb-<id>` → `library_id` |
| 电影元数据 | `movie.nfo` | 固定名，Kodi/Jellyfin 通用 |
| 单集元数据 | `S<季两位>E<集号>.nfo` | 半集写作 `S01E11.5.nfo` |
| 整剧元数据 | `tvshow.nfo` | 每集刮削时按最新数据刷新 |
| 电影图片 | `poster.<ext>` / `backdrop.<ext>` | 扩展名按下载内容的 MIME 决定（jpg/png/webp） |
| 单集剧照 | `S01E01-thumb.<ext>` | 按集命名，避免同剧多集互相覆盖 |
| 演员目录 | `people/<person_id>` | `person_id` 与 Emby `People[].Id` 完全一致 |
| 演员头像 | `profile.<ext>` | 同一演员全库只有一份 |
| 演员数据 | `person.json` | 见 2.2 |

标题中的非法字符（`/ \ : * ? " < > |`）会被替换为空格并压缩空白，长度截断到 72 个字符；
目录名末尾的点与空格会被裁掉（Windows 限制）。中文、括号、方括号均保留。

### 2.2 `person.json`

```json
{
  "person_id": "person~tmdb~123",
  "name": "演员名",
  "type": "Actor",
  "role": "角色名",
  "biography": "人物简介",
  "birthday": "1970-01-01",
  "deathday": "",
  "place_of_birth": "出生地",
  "profile_path": "/abc.jpg",
  "source_image_url": "https://image.tmdb.org/t/p/w300/abc.jpg",
  "source": "tmdb",
  "updated_at": "2026-11-26T12:00:00Z"
}
```

## 3. 写入策略

| 环节 | 行为 |
| --- | --- |
| 匹配后写元数据 | `ArtifactStore.WriteNFO`：电影写 `movie.nfo`；单集写 `SxxEyy.nfo` 并刷新 `tvshow.nfo` |
| 匹配后写图片 | `poster` / `backdrop` / `SxxEyy-thumb`，按内容类型决定扩展名；内容未变时不重写（保住缩略图缓存 mtime） |
| 演职员落库 | `media_credits` 按归属键整体替换，成功后写演员产物 |
| 演员头像 | 前 24 位演员（与简介补全同批），4 并发、20 秒预算；失败只记日志，不影响元数据落库 |
| 原子性 | NFO 先写临时文件再 rename，避免读到半截文件 |
| 失败降级 | 产物目录不可写只记录警告，刮削结果仍写入数据库，界面展示不受影响 |

媒体目录写入的唯一入口是 `scrape.mirror_media_sidecars=true` 的镜像分支，且云路径
（`cloud://`）在该分支中依然跳过。

## 4. 与 Emby / Jellyfin 的关系

- 第三方客户端连接 MeBox 的 Emby 兼容 API 时，元数据与演员来自数据库，
  **不依赖**产物目录，也不需要在媒体目录放 sidecar。
- 演员头像：`GET /Items/{personId}/Images/Primary` 优先返回产物目录里的 `profile.jpg`，
  没有本地文件才回退 TMDb CDN。
- Web 详情页同样优先使用本地头像（经 `/api/img` 图片代理）。
- 仅当同时使用 Jellyfin / Kodi **直接扫描媒体目录**时，才需要开启
  `scrape.mirror_media_sidecars`。

## 5. 注意事项

- 修改产物目录后，旧目录中的历史产物不会自动迁移；重新刮削即可在新目录重建。
- 媒体目录里已有的旧 NFO / 海报不会被删除，需要时手动清理。
- 产物目录必须位于 MeBox 进程可写的位置；图片代理默认放行 `app.data_dir` 与该目录，
  自定义到其他位置也能正常展示。
- 该目录不参与媒体扫描，不会产生多余的媒体条目。
