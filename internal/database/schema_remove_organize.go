package database

import (
	"gorm.io/gorm"

	"github.com/truewhile/MeBox/internal/model"
)

// removeObsoleteOrganizeData 清理已下线的媒体整理功能遗留的数据：
//   - settings 中 organize.* / organizer.* 键；
//   - background_task_records 中 kind='organize' 的历史任务。
//
// 每次启动都会执行，首次清理后匹配为空，因此天然幂等；不删除任何媒体、
// 媒体库或文件，只清理配置与任务历史。
func removeObsoleteOrganizeData(db *gorm.DB) error {
	if db == nil {
		return nil
	}
	if db.Migrator().HasTable(&model.Setting{}) {
		if err := db.Where("key LIKE ? OR key LIKE ?", "organize.%", "organizer.%").
			Delete(&model.Setting{}).Error; err != nil {
			return err
		}
	}
	if db.Migrator().HasTable(&model.BackgroundTaskRecord{}) {
		if err := db.Where("kind = ?", "organize").
			Delete(&model.BackgroundTaskRecord{}).Error; err != nil {
			return err
		}
	}
	return nil
}
