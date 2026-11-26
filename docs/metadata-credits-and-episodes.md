# 演职人员与分集元数据刮削规范

本文定义 MeBox 在刮削电影 / 剧集时如何获取**演员信息**（姓名、角色、照片、简介）与**单集简介**，
以及这些数据如何落库、如何序列化给 Web 界面和 Emby / Jellyfin 兼容客户端。

---

## 1. 数据源与优先级

| 场景 | 数据源 | 说明 |
| --- | --- | --- |
| 电影演职员 | TMDb `GET /movie/{id}/credits` | 主要来源，演员按 `order` 排序，主创只保留导演 / 编剧 / 制片 / 作曲 |
| 剧集演职员 | TMDb `GET /tv/{id}/aggregate_credits` | **整剧级**演职员，同一部剧的所有分集共用一份 |
| 人物简介 | TMDb `GET /person/{id}` | 简介、生日、忌日、出生地、头像路径 |
| 分集简介 | TMDb `GET /tv/{id}/season/{s}/episode/{e}` | 剧集名称、简介、剧照、评分、时长 |
| 无 TMDb 身份时 | MetaTube（成人条目）、本地 NFO | MetaTube 的人员列表随匹配结果落库；NFO 的 `<actor>` 在运行时回退读取 |

优先级：**已落库的演职员 → TMDb 实时拉取 → 本地 NFO**。
已落库的数据优先命中，因此离线或上游限流时客户端仍能显示演员表。

语言固定为 `zh-CN`（与标题、简介、类型一致），不提供按用户切换语言的开关，
以保证同一作品在不同客户端上呈现一致的姓名与角色名。

---

## 2. 归属键：一部剧只存一份演员表

演员表不属于「某一集」，而属于「一份作品身份」。落库时按归属键（`owner_key`）整体替换：

| 媒体类型 | `owner_key` |
| --- | --- |
| 电影 | `tmdb:movie:{tmdb_id}` |
| 剧集（含动画） | `tmdb:tv:{tmdb_id}` |
| 无 TMDb 身份（MetaTube 等） | `media:{media_id}` |

- 整剧刮削会逐集调用落库逻辑，但只有第一集真正请求 TMDb，其余集只做一次 `COUNT` 查询后跳过。
- 读取时按「TMDb 归属键 → 媒体行归属键」顺序尝试，因此某集被删除不会让整部剧的演员表消失。
- 并发刮削（队列 worker、整剧多集）通过 singleflight 折叠成一次上游请求。

---

## 3. 存储结构：`media_credits`

| 字段 | 含义 | 来源 |
| --- | --- | --- |
| `owner_key` | 归属键（见上表），与 `person_id`、`type` 组成唯一索引 | 计算得出 |
| `person_id` | 内部人物 ID，与 Emby `People[].Id` **完全一致** | `person~tmdb~{id}` / `person-{hash}` |
| `source_person_id` | 来源站点人物 ID | TMDb person id |
| `name` / `role` / `type` | 姓名 / 角色名 / 类型（Actor、Director…） | TMDb credits |
| `profile_path` | 头像相对路径 | TMDb `profile_path` |
| `image_url` | 头像直链（按图片代理配置生成） | 刮削时生成，供 Web / NFO 直接使用 |
| `biography` | 人物简介 | TMDb `person.biography` |
| `birthday` / `deathday` / `place_of_birth` | 生日 / 忌日 / 出生地 | TMDb person |
| `sort_order` | 演职员原始顺序 | TMDb cast order |
| `source` | `tmdb` / `metatube` / `provider` | 写入方 |
| `media_id` | 最近一次写入该集合的媒体行 | 写入方 |

写入策略为**整体替换**（同一事务内硬删除旧集合再批量插入），因此重新刮削可以清掉上游已删除的演职员，
且不会与历史软删除行发生唯一索引冲突。

---

## 4. 字段映射规则

### 4.1 TMDb → `media_credits`

| TMDb | `media_credits` | 备注 |
| --- | --- | --- |
| `cast[].id` | `source_person_id` / `person_id` | `person_id = "person~tmdb~" + id` |
| `cast[].name` | `name` | |
| `cast[].character`（或 `roles[].character`） | `role` | 同一演员多角色用 ` / ` 连接 |
| `crew[].job` | `type` | 仅 `Director / Writer / Producer / Composer` 入表 |
| `cast[].order` | `sort_order` | |
| `person.profile_path` | `profile_path` → `image_url` | 直链在简介补全后统一生成 |
| `person.biography` | `biography` | |
| `person.birthday` / `deathday` / `place_of_birth` | 同名字段 | |

单份演员表最多补全 **24 位**人物的简介（4 个并发，整体预算 25 秒）。
超出部分保留姓名 / 角色 / 头像，简介留空——人物详情接口会按需补取，避免一次刮削打满上游配额。

### 4.2 `media_credits` → Emby `BaseItemPerson`

`People[]` 元素字段：

| Emby 字段 | 取值 |
| --- | --- |
| `Id` | `person_id`（客户端用它请求 `/Items/{Id}/Images/Primary`） |
| `Name` | `name` |
| `Role` | `role` |
| `Type` | `type` |
| `PrimaryImageTag` | `tmdb:{profile_path}?p2`；无路径但有人物 ID 时退化为人物 ID |
| `Overview` | `biography`（标准客户端会忽略未知字段；需要的客户端可直接读取） |

### 4.3 人物 BaseItemDto（`/Persons/{Name}`、`/Items/{personId}`）

| DTO 字段 | 取值 |
| --- | --- |
| `Type` | 固定 `Person` |
| `Overview` | `biography` |
| `PremiereDate` | `birthday` |
| `EndDate` | `deathday` |
| `ProductionYear` | `birthday` 的年份 |
| `ProductionLocations` | `place_of_birth` |
| `ImageTags.Primary` / `PrimaryImageTag` | 头像标签；客户端据此请求头像 |

### 4.4 `media_credits` → Web

`GET /media/{id}` 与 `GET /media/{id}/credits` 返回：

```json
{
  "person_id": "person~tmdb~123",
  "name": "演员名",
  "role": "角色名",
  "type": "Actor",
  "image_url": "https://image.tmdb.org/t/p/w300/xxx.jpg",
  "biography": "人物简介",
  "birthday": "1970-01-01",
  "place_of_birth": "出生地",
  "sort_order": 0
}
```

前端在详情页「演职人员」区块渲染头像、姓名、角色，点击展开简介。

---

## 5. 剧集层级处理

MeBox 没有独立的 episode 表：每条分集是一行 `media`，用 `season_num / episode_num / episode_fraction` 区分，
剧集通过 `series_id` 或虚拟分组 ID 归并。

### 5.1 三类数据的分层归属

| 数据 | 归属 | 存储位置 |
| --- | --- | --- |
| 剧集（Series）简介、海报、评分 | 整剧 | 每集的 `media.series_overview`（新增列） |
| 分集标题、简介、剧照、时长 | 单集 | 该集 `media.episode_title` / `overview` / `backdrop_url` / `duration_sec` |
| 演职员 | 整剧 | `media_credits.owner_key = tmdb:tv:{id}` |

关键约束：**刮削匹配时写入的 `overview` 是整剧简介，随后的单集详情会把它覆盖成该集简介**。
因此整剧简介必须单独存放在 `series_overview` 中，否则 Emby 的 Series 条目与 Web 剧集合集会退化成第一集简介。

### 5.2 逐集简介流程

1. 整库 / 整剧刮削为每一集执行匹配，写入标题、评分、整剧简介（`series_overview`）；
2. 逐集补全阶段（`enrichDeferredEpisodeDetails`）按 `season_num + episode_num` 请求 TMDb 单集详情；
3. 单集详情写入 `episode_title`、`overview`、`backdrop_url`（剧照）、`rating`、`duration_sec`；
4. 单集详情完成后重写该集 NFO 与海报，使 sidecar 与数据库一致。

单条手动重新刮削（`ForceRematch`）与非延迟路径走同一套写入函数，行为一致。

### 5.3 NFO sidecar

NFO 属于刮削产物，统一写入独立产物目录（默认 `<data_dir>/artifacts`，
见 [scrape-artifacts.md](scrape-artifacts.md)），媒体库目录默认只读：

| 文件 | 内容 |
| --- | --- |
| `movies/<标题 (年份)> [id8]/movie.nfo` | 电影元数据 |
| `tv/<剧名 (年份)> [key8]/tvshow.nfo` | 整剧元数据（plot 取 `series_overview`） |
| `tv/<剧名 (年份)> [key8]/S01E01.nfo` | 单集元数据（plot 取该集 `overview`） |

只有在 `scrape.mirror_media_sidecars=true` 时，才会额外镜像一份到媒体目录供
Jellyfin / Kodi 直接扫描。NFO 中的演职员写法：

```xml
<director>导演名</director>
<actor>
  <name>演员名</name>
  <role>角色名</role>
  <thumb>头像直链</thumb>
</actor>
```

- 电影写 `<movie>`，分集写 `<episodedetails>`，两者都带 `title / plot / rating / thumb / fanart / genre / country / language`。
- 最多写入 40 位演员，按演员表顺序去重（同名同角色只写一次）。
- 演员头像与人物数据另存为 `people/<person_id>/profile.jpg` 与 `person.json`，
  由 Web 详情页和 Emby 人物图片接口优先使用。
- 让 Jellyfin / Kodi 直接扫描 sidecar 也能拿到演员；MeBox 重新扫描时仍可从 NFO 回退读取 `<actor>`。

---

## 6. Emby / Jellyfin 兼容性要求

客户端兼容的硬性约定（实现时不可省略）：

1. **`People` 必须是数组**，即使为空也要下发 `[]`，不能是 `null` 或缺键；`Type` 使用 `Actor/Director/Writer/Producer/Composer`。
2. **`People[].Id` 必须能被图片接口解析**：客户端会请求 `/Items/{Id}/Images/Primary`。
   MeBox 对 `person~tmdb~{id}` 与 `person-{hash}` 都支持，同时注册了 `/Persons/{Name}/Images/{Type}`。
3. **`PrimaryImageTag` 变化即代表头像变化**：头像 CDN 路径变化时标签随之变化，客户端才会刷新缓存。
4. **空值不下发**：`SeasonId`、`SeriesId`、`SeriesName` 等在「不适用」时直接删除键，而不是下发空串
   （部分客户端把空串当合法参数并抛异常）。
5. **列表接口不下发 `People`**（`includePeople=false`），只有单条目详情、Series、Season、人物条目携带，
   避免首页一次刷新触发上百次演员表查询。
6. **人物条目走同一套路由**：`GET /Items/{personId}` 与 `GET /Persons/{Name}` 都返回 `Type=Person` 的
   BaseItemDto，客户端从详情页点开演员不依赖额外端点。
7. **`/Persons` 返回分页信封** `{Items, TotalRecordCount, StartIndex}`，支持 `SearchTerm` 与 `Limit`。

### 6.1 接口清单

| 接口 | 用途 |
| --- | --- |
| `GET /Items/{id}` | 条目详情，`includePeople=true`，含 `People`（演员表） |
| `GET /Persons` | 人物库列表（按人物聚合，带 `ItemCount`、`Overview`、`PrimaryImageTag`） |
| `GET /Persons/{name}` | 人物详情（按 person_id 或姓名匹配） |
| `GET /Persons/{name}/Items` | 参演作品列表（当前返回空信封，客户端不会 404） |
| `GET /Persons/{name}/Images/{type}` | 人物头像 |
| `GET /Items/{id}/Images` | 图片清单（人物条目只报告 Primary） |
| `GET /Shows/{id}/Seasons`、`/Shows/{id}/Episodes` | 季 / 集列表，分集带 `Overview` |
| `GET /media/{id}`、`GET /media/{id}/credits`（Web） | 详情 + 演职员 |

### 6.2 一致性要点

- 同一作品在 Web 与 Emby 上展示的演员**顺序、姓名、角色**完全相同：两者读同一张 `media_credits`。
- 剧集页与每一集的详情页展示同一份演员表（整剧级归属键）。
- 单集 `Overview` 在 Emby 与 Web 都取该集简介；剧集合集取 `series_overview`。

---

## 7. 限制与配置

| 项 | 值 |
| --- | --- |
| 演职员上限 | 每份作品 80 人（演员 + 指定主创） |
| 简介补全 | 每份作品最多 24 人，并发 4，整体预算 25 秒 |
| 单集详情超时 | 8 秒 / 集（`tmdbDetailsTimeout`） |
| 刮削节流 | `scrape.delay_min_ms` / `scrape.delay_max_ms` 设置项 |
| 元数据语言 | 固定 `zh-CN` |

上游失败不会中断刮削：演员表或简介缺失时只记录日志，已有数据保持不变，等待下一次刮削或人物详情接口补全。

---

## 8. 验证清单

- [ ] 刮削电影后 `media_credits` 出现 `owner_key = tmdb:movie:{id}` 的记录，`biography` 非空比例合理。
- [ ] 刮削电视剧后只有一份 `owner_key = tmdb:tv:{id}` 的记录（不是每集一份）。
- [ ] `GET /Items/{movieId}` 的 `People` 含 `Id/Name/Role/Type/PrimaryImageTag`，头像接口能取到图片。
- [ ] `GET /Persons?SearchTerm=` 有数据；`GET /Persons/{personId}` 返回 `Overview` 与 `PremiereDate`。
- [ ] 每集 `overview` 各不相同，且剧集合集简介为整剧简介（`series_overview`）。
- [ ] Web 详情页显示演员卡片与人物简介；剧集页显示整剧简介与每集简介。
- [ ] 写出的 NFO 含 `<actor>`，Jellyfin / Kodi 扫描后能显示演员。
