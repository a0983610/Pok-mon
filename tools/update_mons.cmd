@echo off
chcp 65001 >nul
rem 手動更新資料：在檔案總管點兩下執行，跑同資料夾的 update_mons.py 和 update_teams.py，
rem 重寫 repo 根目錄的 mons-data.js 與 base-stats.js（逐頁抓 OP.GG 的名單與招式、Showdown 天梯的使用率統計，約 5～10 分鐘），
rem 再重寫 teams-data.js（Limitless 目前規則的雙打比賽隊伍，約半分鐘）
echo 正在從 OP.GG、Showdown 與 Limitless 抓資料，約 5～10 分鐘，請勿關閉視窗……
echo.
python "%~dp0update_mons.py" && python "%~dp0update_teams.py"
echo.
if errorlevel 1 (
  echo 更新失敗，請看上面的錯誤訊息
) else (
  echo 更新完成，重新整理網頁就會看到新資料
)
pause
