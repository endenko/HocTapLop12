@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title Learning Quizz
pushd "%~dp0"
if errorlevel 1 goto folder_error
if not exist "tests\studio-demo.cjs" goto folder_error
if not exist "server.js" goto folder_error
if not exist "public\index.html" goto folder_error

set "LQ_NODE="
for %%N in (node.exe) do set "LQ_NODE=%%~$PATH:N"
if not defined LQ_NODE if exist "%ProgramFiles%\nodejs\node.exe" set "LQ_NODE=%ProgramFiles%\nodejs\node.exe"
if not defined LQ_NODE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "LQ_NODE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined LQ_NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "LQ_NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined LQ_NODE if exist "%NVM_SYMLINK%\node.exe" if defined NVM_SYMLINK set "LQ_NODE=%NVM_SYMLINK%\node.exe"
if not defined LQ_NODE goto no_node

echo Đang dùng Node tại "%LQ_NODE%"
"%LQ_NODE%" --version
if errorlevel 1 goto node_error
"%LQ_NODE%" -e "process.exit(typeof fetch === 'function' && typeof structuredClone === 'function' ? 0 : 1)"
if errorlevel 1 goto old_node
if not "%~1"=="" set "STUDIO_PORT=%~1"
set "LQ_OPEN_BROWSER=1"
echo Đang mở Learning Quizz. Giữ cửa sổ này mở khi dùng demo.
"%LQ_NODE%" "tests\studio-demo.cjs"
if errorlevel 1 goto launch_error
exit /b 0

:folder_error
echo Chưa tìm thấy đủ file dự án. Nhấn chuột phải vào ZIP, chọn Extract All, rồi mở mo-local.cmd trong thư mục đã giải nén có package.json.
goto failed

:no_node
echo Windows chưa tìm thấy node.exe. Mở Command Prompt mới, chạy where.exe node và node -v để kiểm tra đường dẫn cài đặt.
goto failed

:node_error
echo Đã tìm thấy node.exe nhưng Windows không chạy được. Hãy chụp lại thông báo phía trên.
goto failed

:old_node
echo Phiên bản Node phía trên thiếu chức năng mà demo sử dụng. Dự án dùng Node.js 24.x để phát triển.
goto failed

:launch_error
echo Demo đã dừng. Hãy chụp lại dòng lỗi phía trên để xác định nguyên nhân.
:failed
pause
exit /b 1
