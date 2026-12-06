package model

import "time"

// EmbyItemsResponse Emby 标准分页响应包装。
type EmbyItemsResponse struct {
	Items            []EmbyItem `json:"Items"`
	TotalRecordCount int        `json:"TotalRecordCount"`
	StartIndex       int        `json:"StartIndex"`
}

// EmbyItem Emby 媒体项。
type EmbyItem struct {
	Id                 string            `json:"Id"`
	Name               string            `json:"Name"`
	Type               string            `json:"Type"` // Movie / Series / Episode / Season / BoxSet / Folder
	Overview           string            `json:"Overview,omitempty"`
	ProductionYear     int               `json:"ProductionYear,omitempty"`
	PremiereDate       *time.Time        `json:"PremiereDate,omitempty"`
	CommunityRating    float64           `json:"CommunityRating,omitempty"`
	OfficialRating     string            `json:"OfficialRating,omitempty"`
	RunTimeTicks       int64             `json:"RunTimeTicks,omitempty"`
	ParentId           string            `json:"ParentId,omitempty"`
	SeriesId           string            `json:"SeriesId,omitempty"`
	SeasonId           string            `json:"SeasonId,omitempty"`
	IndexNumber        int               `json:"IndexNumber,omitempty"`
	ParentIndexNumber  int               `json:"ParentIndexNumber,omitempty"`
	UserData           *EmbyUserData     `json:"UserData,omitempty"`
	ImageTags          map[string]string `json:"ImageTags,omitempty"`
	BackdropImageTags  []string          `json:"BackdropImageTags,omitempty"`
	Genres             []string          `json:"Genres,omitempty"`
	Studios            []EmbyNameId      `json:"Studios,omitempty"`
	People             []EmbyPerson      `json:"People,omitempty"`
	MediaSources       []EmbyMediaSource `json:"MediaSources,omitempty"`
	RecursiveItemCount int               `json:"RecursiveItemCount,omitempty"`
	ChildCount         int               `json:"ChildCount,omitempty"`
	Status             string            `json:"Status,omitempty"`
	AirDays            []string          `json:"AirDays,omitempty"`
	EndDate            *time.Time        `json:"EndDate,omitempty"`
	ProviderIds        map[string]string `json:"ProviderIds,omitempty"`
	Taglines           []string          `json:"Taglines,omitempty"`
	GenreItems         []EmbyNameId      `json:"GenreItems,omitempty"`
	DateCreated        *time.Time        `json:"DateCreated,omitempty"`
	Path               string            `json:"Path,omitempty"`
	SortName           string            `json:"SortName,omitempty"`
	ForcedSortName     string            `json:"ForcedSortName,omitempty"`
	Width              int               `json:"Width,omitempty"`
	Height             int               `json:"Height,omitempty"`
	Container          string            `json:"Container,omitempty"`
}

// EmbyUserData 用户播放数据。
type EmbyUserData struct {
	PlaybackPositionTicks int64   `json:"PlaybackPositionTicks"`
	PlayCount             int     `json:"PlayCount"`
	IsFavorite            bool    `json:"IsFavorite"`
	Played                bool    `json:"Played"`
	UnplayedItemCount     int     `json:"UnplayedItemCount"`
	PercentagePlayed      float64 `json:"PercentagePlayed"`
	Rating                float64 `json:"Rating,omitempty"`
	PlayedPercentage      float64 `json:"PlayedPercentage,omitempty"`
}

// EmbyMediaSource 媒体源。
type EmbyMediaSource struct {
	Id                   string            `json:"Id"`
	Name                 string            `json:"Name"`
	Path                 string            `json:"Path"`
	Size                 int64             `json:"Size"`
	Container            string            `json:"Container,omitempty"`
	Bitrate              int64             `json:"Bitrate,omitempty"`
	MediaStreams         []EmbyMediaStream `json:"MediaStreams"`
	SupportsTranscoding  bool              `json:"SupportsTranscoding"`
	SupportsDirectStream bool              `json:"SupportsDirectStream"`
	SupportsDirectPlay   bool              `json:"SupportsDirectPlay"`
	TranscodingUrl       string            `json:"TranscodingUrl,omitempty"`
	Protocol             string            `json:"Protocol,omitempty"`
	Type                 string            `json:"Type,omitempty"`
	IsRemote             bool              `json:"IsRemote,omitempty"`
	RunTimeTicks         int64             `json:"RunTimeTicks,omitempty"`
	ETag                 string            `json:"ETag,omitempty"`
	SupportsProbing      bool              `json:"SupportsProbing,omitempty"`
}

// EmbyMediaStream 媒体流（视频/音频/字幕）。
//
// 字段与 emby_openapi.json#/components/schemas/MediaStream 的官方定义一一对应，
// 唯一例外是 VideoRangeType：它在 Emby 4.8 / Jellyfin 的 MediaStream 里存在，
// 但本项目附带的 openapi 快照（4.7 口径）尚未收录。第三方客户端靠它区分
// 杜比视界各 Profile，因此保留并在 emby_openapi.json 升级时一并核对。
//
// 这是媒体探测（ffprobe）、原生详情接口与 Emby 兼容层共用的唯一轨道结构，
// 任何一处增删字段都会同时改变三者的对外契约。
//
// 布尔字段统一用 *bool：false 是「探测结论为否」，nil 是「未探测到」，两者在
// 客户端语义完全不同（例如 IsExternal=false 的内嵌字幕 vs 未提供的判断）。
type EmbyMediaStream struct {
	Codec string `json:"Codec"`
	// CodecTag 是容器内的四字符编码标签（如 hvc1 / avc1）。
	CodecTag string `json:"CodecTag,omitempty"`
	Language string `json:"Language,omitempty"`

	ColorTransfer  string `json:"ColorTransfer,omitempty"`
	ColorPrimaries string `json:"ColorPrimaries,omitempty"`
	ColorSpace     string `json:"ColorSpace,omitempty"`
	Comment        string `json:"Comment,omitempty"`

	TimeBase     string `json:"TimeBase,omitempty"`
	CodecTimeBase string `json:"CodecTimeBase,omitempty"`
	Title        string `json:"Title,omitempty"`
	Extradata    string `json:"Extradata,omitempty"`

	// VideoRange 只有 HDR / SDR 两态（与 Emby 语义一致）。
	VideoRange string `json:"VideoRange,omitempty"`
	// VideoRangeType 是 Jellyfin 的细化枚举（Emby 4.8 的响应里没有该字段）：
	// SDR / HDR10 / HDR10Plus / HLG / DOVI / DOVIWithEL / DOVIWithHDR10 /
	// DOVIWithHLG。Jellyfin 系客户端据此显示「Dolby Vision」。
	VideoRangeType string `json:"VideoRangeType,omitempty"`
	// ExtendedVideoType 是 Emby 官方推荐替代 VideoRange 的枚举（Luke 在官方论坛
	// 明确此口径）：None / Hdr10 / Hdr10Plus / HyperLogGamma / DolbyVision。
	// Emby 客户端靠它显示「Dolby Vision」，比 VideoRange 的纯文本稳定。
	ExtendedVideoType string `json:"ExtendedVideoType,omitempty"`
	DisplayTitle      string `json:"DisplayTitle,omitempty"`
	// DisplayLanguage 是语言的展示名（如 Chinese），客户端用于本地化标题。
	DisplayLanguage string `json:"DisplayLanguage,omitempty"`
	NalLengthSize   string `json:"NalLengthSize,omitempty"`

	IsInterlaced *bool `json:"IsInterlaced,omitempty"`
	IsAVC        *bool `json:"IsAVC,omitempty"`

	ChannelLayout string `json:"ChannelLayout,omitempty"`
	BitRate       int64  `json:"BitRate,omitempty"`
	BitDepth      int    `json:"BitDepth,omitempty"`
	RefFrames     int    `json:"RefFrames,omitempty"`
	PacketLength  int    `json:"PacketLength,omitempty"`
	Channels      int    `json:"Channels,omitempty"`
	SampleRate    int    `json:"SampleRate,omitempty"`

	IsDefault *bool `json:"IsDefault,omitempty"`
	IsForced  *bool `json:"IsForced,omitempty"`

	Height int `json:"Height,omitempty"`
	Width  int `json:"Width,omitempty"`

	AverageFrameRate float64 `json:"AverageFrameRate,omitempty"`
	RealFrameRate    float64 `json:"RealFrameRate,omitempty"`

	Profile string `json:"Profile,omitempty"`
	// Type 取 Video / Audio / Subtitle。
	Type        string `json:"Type"`
	AspectRatio string `json:"AspectRatio,omitempty"`
	Index       int    `json:"Index"`
	Score       int    `json:"Score,omitempty"`

	IsExternal *bool `json:"IsExternal,omitempty"`

	DeliveryMethod string `json:"DeliveryMethod,omitempty"`
	DeliveryUrl    string `json:"DeliveryUrl,omitempty"`
	IsExternalUrl  *bool  `json:"IsExternalUrl,omitempty"`

	IsTextSubtitleStream   *bool `json:"IsTextSubtitleStream,omitempty"`
	SupportsExternalStream *bool `json:"SupportsExternalStream,omitempty"`

	Path        string `json:"Path,omitempty"`
	PixelFormat string `json:"PixelFormat,omitempty"`
	Level       int    `json:"Level,omitempty"`
	IsAnamorphic *bool `json:"IsAnamorphic,omitempty"`
}

// EmbyPerson 人员信息。
type EmbyPerson struct {
	Id              string `json:"Id"`
	Name            string `json:"Name"`
	Role            string `json:"Role,omitempty"`
	Type            string `json:"Type,omitempty"`
	PrimaryImageTag string `json:"PrimaryImageTag,omitempty"`
}

// EmbyNameId 名称+ID 对。
type EmbyNameId struct {
	Name string `json:"Name"`
	Id   string `json:"Id"`
}

// EmbyGenre 类型。
type EmbyGenre struct {
	Name string `json:"Name"`
	Id   string `json:"Id,omitempty"`
}

// EmbyPersonInfo 人物信息。
type EmbyPersonInfo struct {
	Id              string     `json:"Id"`
	Name            string     `json:"Name"`
	Type            string     `json:"Type,omitempty"`
	PrimaryImageTag string     `json:"PrimaryImageTag,omitempty"`
	Overview        string     `json:"Overview,omitempty"`
	BirthDate       string     `json:"BirthDate,omitempty"`
	ProductionYear  int        `json:"ProductionYear,omitempty"`
	EndDate         string     `json:"EndDate,omitempty"`
	PremiereDate    *time.Time `json:"PremiereDate,omitempty"`
}
