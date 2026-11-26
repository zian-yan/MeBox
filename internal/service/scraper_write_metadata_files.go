package service

import (
	"bytes"
	"context"
	"os"
	"path/filepath"
	"strings"

	"go.uber.org/zap"

	"github.com/truewhile/MeBox/internal/model"
)

// writeMediaArtworkFilesAfterScrape 落盘刮削海报 / 背景。
//
// 默认只写统一产物目录（movies/…、tv/…，见 scrape_artifacts.go），媒体库
// 目录保持只读——STRM 目录、网盘挂载与只读库都不会被写入。仅当
// scrape.mirror_media_sidecars=true 时，才额外按 <base>-poster.jpg /
// <base>-backdrop.jpg 镜像进媒体目录，供 Jellyfin / Kodi 直接扫描。
// 镜像分支沿用原有的云路径跳过逻辑。
func (s *ScraperService) writeMediaArtworkFilesAfterScrape(ctx context.Context, m *model.Media, lib *model.Library) {
	if s == nil || s.images == nil || m == nil {
		return
	}
	// Reload the media from the DB so we use the freshly-saved poster/backdrop
	// URLs rather than the stale in-memory values (the caller updates the row
	// before invoking this).
	var refreshed *model.Media
	if s.repo != nil && s.repo.Media != nil {
		if row, err := s.repo.Media.FindByID(ctx, m.ID); err == nil {
			refreshed = row
		}
	}

	// 统一产物目录：海报 / 剧照写这里，媒体库目录默认只读。
	if store := s.artifactStore(ctx); store != nil && refreshed != nil {
		s.writeMediaArtworkToStore(ctx, store, refreshed, lib)
		if !store.Mirror {
			return
		}
	}

	cloudMedia := isCloudMediaPath(m.Path) || (lib != nil && isCloudMediaPath(lib.Path))
	if cloudMedia {
		return
	}
	if refreshed == nil {
		return
	}
	dir := filepath.Dir(resolveMappedDestinationPath(refreshed.Path))
	if dir == "" || dir == "." {
		return
	}
	// Scope sidecar names by the shared media stem (e.g. A.mkv.strm / A.mp4.strm -> A-poster.jpg)
	// so multi-version files in one folder share artwork and never diverge by container.
	base := mediaSidecarBase(refreshed.Path)
	if base == "" || base == "." {
		return
	}
	isAdult := s.shouldCropAdultPoster(ctx, refreshed, lib)
	// 番号决定封套的裁剪方式：常规 DVD 取最右侧封面面板，FC2 / HEYZO / 素人等才做人脸定位。
	adultCode := ""
	if isAdult {
		adultCode = AdultCodeFromMediaPath(refreshed.Path)
	}
	artworkUpdates := map[string]any{}
	shouldPersistLocalArtworkURL := func(raw string) bool {
		return isAdult || !isHTTPish(raw)
	}
	if refreshed.PosterURL != "" {
		if dst := s.downloadArtworkToPathWithOptions(ctx, dir, base+"-poster", refreshed.PosterURL, isAdult, adultCode); dst != "" {
			if shouldPersistLocalArtworkURL(refreshed.PosterURL) {
				artworkUpdates["poster_url"] = filepath.Join(filepath.Dir(refreshed.Path), filepath.Base(dst))
			}
		}
	}
	if refreshed.BackdropURL != "" {
		if dst := s.downloadArtworkToPathWithOptions(ctx, dir, base+"-backdrop", refreshed.BackdropURL, false, ""); dst != "" {
			if shouldPersistLocalArtworkURL(refreshed.BackdropURL) {
				artworkUpdates["backdrop_url"] = filepath.Join(filepath.Dir(refreshed.Path), filepath.Base(dst))
			}
		}
	} else if isAdult && refreshed.PosterURL != "" {
		// 番号海报原图为完整封套横图，在无独立背景图时直接作为背景图写出
		if dst := s.downloadArtworkToPathWithOptions(ctx, dir, base+"-backdrop", refreshed.PosterURL, false, ""); dst != "" {
			artworkUpdates["backdrop_url"] = filepath.Join(filepath.Dir(refreshed.Path), filepath.Base(dst))
		}
	}
	if len(artworkUpdates) > 0 {
		if err := s.repo.DB.WithContext(ctx).Model(&model.Media{}).
			Where("id = ?", refreshed.ID).Updates(artworkUpdates).Error; err != nil {
			s.log.Warn("save local scraped artwork paths failed", zap.String("media_id", refreshed.ID), zap.Error(err))
		}
	}
}

// writeMediaArtworkToStore 把海报 / 背景 / 单集剧照写进统一产物目录。
//
// 产物目录不使用媒体目录的命名（<base>-poster.jpg）：每部作品独占一个
// 子目录，固定用 poster / backdrop，单集剧照用 SxxEyy-thumb，因此不同版本、
// 同目录多部影片之间不会互相覆盖。
func (s *ScraperService) writeMediaArtworkToStore(ctx context.Context, store *ArtifactStore, m *model.Media, lib *model.Library) {
	if store == nil || m == nil {
		return
	}
	dir := store.MediaDir(m)
	if dir == "" {
		return
	}
	isAdult := s.shouldCropAdultPoster(ctx, m, lib)
	adultCode := ""
	if isAdult {
		adultCode = AdultCodeFromMediaPath(m.Path)
	}
	poster := strings.TrimSpace(m.PosterURL)
	if poster != "" {
		s.downloadArtworkToPathWithOptions(ctx, dir, "poster", poster, isAdult, adultCode)
	}
	backdrop := strings.TrimSpace(m.BackdropURL)
	if backdrop == "" && isAdult && poster != "" {
		// 番号海报原图是完整封套横图，无独立背景图时直接作为背景写出。
		backdrop = poster
	}
	if backdrop == "" {
		return
	}
	name := "backdrop"
	if m.SeasonNum > 0 || m.EpisodeNum > 0 {
		// 单集剧照按集命名，避免同一部剧的不同分集互相覆盖。
		name = episodeArtifactStem(m) + "-thumb"
	}
	s.downloadArtworkToPathWithOptions(ctx, dir, name, backdrop, false, "")
}

func (s *ScraperService) downloadArtworkToPath(ctx context.Context, dir, name, raw string) string {
	return s.downloadArtworkToPathWithOptions(ctx, dir, name, raw, false, "")
}

// shouldCropAdultPoster keeps adult-cover handling independent of which
// metadata provider won, but only inside a library the user explicitly marked
// as adult. A code-numbered filename in a normal library must not switch on
// adult artwork processing.
func (s *ScraperService) shouldCropAdultPoster(ctx context.Context, media *model.Media, lib *model.Library) bool {
	if media == nil || lib == nil {
		return false
	}
	if !AdultLibrarySelected(ctx, s.repo, lib) {
		return false
	}
	return IsAdultMediaPathOrMetadata(media.Path, lib.Type, media.NSFW) ||
		IsAdultArtworkURL(media.PosterURL)
}

// downloadArtworkToPathWithOptions fetches an artwork URL via the image proxy cache and
// writes it under dir/<name>.<ext>. For adult posters it crops the front-cover panel out of the
// full-jacket cover (adultCode selects between “right-most panel” and face-aware framing).
func (s *ScraperService) downloadArtworkToPathWithOptions(ctx context.Context, dir, name, raw string, cropAdultPoster bool, adultCode string) string {
	var (
		data  []byte
		ctype string
		err   error
	)
	switch {
	case isHTTPish(raw):
		data, ctype, err = s.images.Fetch(ctx, raw)
	case isLocalImagePath(raw):
		data, err = os.ReadFile(sanitizeLocalPath(resolveMappedDestinationPath(raw)))
		if err == nil {
			ctype = detectContentType(data)
		}
	default:
		return ""
	}
	if err != nil || len(data) == 0 {
		s.log.Warn("scrape artwork download failed",
			zap.String("name", name),
			zap.String("url", redactSensitiveURL(raw)),
			zap.Error(redactSensitiveError(err)))
		return ""
	}
	if !isImageContentType(ctype) || isTransparentPlaceholderData(data) {
		return ""
	}
	// Upstreams sometimes report non-standard values such as image/jpg.
	// Use the decoded bytes as the source of truth so sidecars receive a
	// standard extension instead of the legacy .img fallback.
	if detected := detectContentType(data); isImageContentType(detected) {
		ctype = detected
	}
	if cropAdultPoster {
		if cropped, croppedType, err := CropAdultCoverPosterForCode(data, adultCode); err == nil && len(cropped) > 0 {
			data = cropped
			// 裁剪函数在“无需裁剪”时会原样返回，类型可能为空：此时保留 sniff 出来的 MIME。
			if strings.TrimSpace(croppedType) != "" {
				ctype = croppedType
			}
		}
	}
	return s.writeArtworkDataToPath(dir, name, ctype, data)
}

// writeArtworkDataToPath writes in-memory artwork bytes to dir/<name>.<ext>
// using a temp file + rename so readers never observe a partial file. Returns
// the destination path, or "" if the write failed.
func (s *ScraperService) writeArtworkDataToPath(dir, name, ctype string, data []byte) string {
	if len(data) == 0 {
		return ""
	}
	dir = sanitizeLocalPath(dir)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		s.log.Warn("scrape artwork mkdir failed", zap.String("dir", dir), zap.Error(err))
		return ""
	}
	dst := filepath.Join(dir, name+imageExtForContentType(ctype))
	// 内容与现有文件完全一致时不重写：重写会刷新源文件 mtime，而缩略图缓存键
	// 包含源文件大小与 mtime，一次「内容没变」的重新刮削会让该条目所有尺寸的
	// 缩略图一并作废，下次浏览全部重新解码。
	if artworkFileUnchanged(dst, data) {
		s.log.Debug("scrape artwork unchanged", zap.String("dst", dst))
		return dst
	}
	tmp, err := os.CreateTemp(dir, "img-*.tmp")
	if err != nil {
		s.log.Warn("scrape artwork temp create failed", zap.String("dir", dir), zap.Error(err))
		return ""
	}
	if _, err := tmp.Write(data); err != nil {
		_ = tmp.Close()
		_ = os.Remove(tmp.Name())
		s.log.Warn("scrape artwork write failed", zap.String("dst", dst), zap.Error(err))
		return ""
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmp.Name())
		s.log.Warn("scrape artwork close failed", zap.String("dst", dst), zap.Error(err))
		return ""
	}

	// On Windows os.Rename does not replace dst. Serialize remove+rename so two
	// concurrent scrapes cannot leave the previous uncropped DVD cover behind.
	s.artworkWriteMu.Lock()
	err = os.Remove(dst)
	if err == nil || os.IsNotExist(err) {
		err = os.Rename(tmp.Name(), dst)
	}
	s.artworkWriteMu.Unlock()
	if err != nil {
		_ = os.Remove(tmp.Name())
		s.log.Warn("scrape artwork replace failed", zap.String("dst", dst), zap.Error(err))
		return ""
	}
	s.log.Debug("scrape artwork written", zap.String("dst", dst))
	s.removeLegacyArtworkImg(dir, name, dst)
	return dst
}

// removeLegacyArtworkImg 清理同名历史 "<name>.img" 文件。
//
// 早期版本把 image.Decode 的格式名（"jpeg"/"webp"）当作 MIME 写进扩展名映射，
// 导致这些海报全部以 .img 落盘。现在写出正确扩展名后，旧 .img 只会是孤立垃圾，
// 但 local_metadata_artwork 仍会扫到它，所以一并清掉。
func (s *ScraperService) removeLegacyArtworkImg(dir, name, dst string) {
	legacy := filepath.Join(dir, name+".img")
	if strings.EqualFold(legacy, dst) {
		return
	}
	if err := os.Remove(legacy); err == nil {
		s.log.Debug("scrape artwork removed legacy .img", zap.String("dst", legacy))
	}
}

// artworkFileUnchanged 报告 path 是否已经就是 data 这些字节。
//
// 刮削在刷新海报地址时会无条件重写 sidecar 图片，即使下载回来的字节一模一样。
// 缩略图缓存键包含源文件的大小与 mtime，因此这种无谓的重写会让该条目所有尺寸
// 的缩略图一起失效；保持一致时直接复用原文件可以保住 mtime。
func artworkFileUnchanged(path string, data []byte) bool {
	if len(data) == 0 {
		return false
	}
	info, err := os.Stat(path)
	if err != nil || info.IsDir() || info.Size() != int64(len(data)) {
		return false
	}
	existing, err := os.ReadFile(path) // #nosec G304 -- path is built from a sanitized media directory.
	if err != nil {
		return false
	}
	return bytes.Equal(existing, data)
}

// imageExtForContentType maps a detected image MIME type to a file extension.
// Unknown image types fall back to a generic ".img" so we never write an empty
// extension that could confuse media players.
func imageExtForContentType(ctype string) string {
	switch strings.ToLower(strings.TrimSpace(strings.Split(ctype, ";")[0])) {
	case "image/jpeg", "image/jpg", "image/pjpeg":
		return ".jpg"
	case "image/png", "image/x-png":
		return ".png"
	case "image/webp":
		return ".webp"
	case "image/gif":
		return ".gif"
	case "image/avif":
		return ".avif"
	default:
		return ".img"
	}
}
