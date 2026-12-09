[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$ChromeDist = Join-Path $Root 'dist\chrome'
$FirefoxDist = Join-Path $Root 'dist\firefox'

function Ensure-Dependencies {
  if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw "找不到 Node.js / npm。請先從 https://nodejs.org/ 安裝 Node.js (LTS) 後，再重新執行安裝套件.bat。"
  }
  if (-not (Test-Path (Join-Path $Root 'node_modules\vite'))) {
    Write-Host "`n尚未安裝相依套件，正在自動執行 npm install（首次執行約需 10-30 秒）..." -ForegroundColor Cyan
    Push-Location $Root
    try {
      & npm.cmd install
      if ($LASTEXITCODE -ne 0) {
        throw "npm install 失敗，請確認網路連線正常後重試。"
      }
    } finally {
      Pop-Location
    }
  }
}

function Ensure-Build {
  if (-not (Test-Path (Join-Path $ChromeDist 'manifest.json')) -or -not (Test-Path (Join-Path $FirefoxDist 'manifest.json'))) {
    Ensure-Dependencies
    Write-Host "`n尚未找到建置檔案，正在自動建置擴充功能..." -ForegroundColor Cyan
    Push-Location $Root
    try {
      & npm.cmd run build
      if ($LASTEXITCODE -ne 0) {
        throw "建置失敗，請查看上方錯誤訊息。"
      }
    } finally {
      Pop-Location
    }
  }
}

function Find-BrowserExe($candidates) {
  foreach ($path in $candidates) {
    if ($path -and (Test-Path $path)) { return $path }
  }
  return $null
}

Clear-Host
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  LumiTranslate AI — 瀏覽器翻譯套件 一鍵安裝助手" -ForegroundColor White
Write-Host "  Copyright (c) 2026 LIEN HSI CHEN (catboss.tw@gmail.com)" -ForegroundColor DarkGray
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "請選擇你要安裝的瀏覽器：" -ForegroundColor Yellow
Write-Host "  [1] Google Chrome（最簡單：直接拖曳資料夾即可安裝）"
Write-Host "  [2] Microsoft Edge（最簡單：直接拖曳資料夾即可安裝）"
Write-Host "  [3] Mozilla Firefox（自動複製路徑並開啟載入頁）"
Write-Host "  [4] 重新建置並打包商店上架檔（.zip / .xpi）"
Write-Host "  [0] 結束"
Write-Host ""

$choice = Read-Host "請輸入編號 (1-4)"

try {
switch ($choice) {
  '1' {
    Ensure-Build
    Set-Clipboard -Value $ChromeDist
    Start-Process explorer.exe -ArgumentList "/select,`"$ChromeDist`""

    $chromeExe = Find-BrowserExe @(
      "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
      "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
      "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
    )
    if ($chromeExe) {
      Start-Process $chromeExe -ArgumentList "chrome://extensions"
    }

    Write-Host "`n已自動開啟資料夾並複製路徑至剪貼簿！" -ForegroundColor Green
    Write-Host "安裝只需 2 步驟：" -ForegroundColor Yellow
    Write-Host "  1. 在 Chrome 擴充功能頁（chrome://extensions）開啟右上角「開發人員模式」"
    Write-Host "  2. 直接把剛開啟視窗裡的「chrome」資料夾【拖曳】進 Chrome 擴充功能頁面（或按「載入未封裝項目」貼上路徑）"
    Write-Host "`n路徑：$ChromeDist" -ForegroundColor DarkGray
  }

  '2' {
    Ensure-Build
    Set-Clipboard -Value $ChromeDist
    Start-Process explorer.exe -ArgumentList "/select,`"$ChromeDist`""

    $edgeExe = Find-BrowserExe @(
      "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
      "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
    )
    if ($edgeExe) {
      Start-Process $edgeExe -ArgumentList "edge://extensions"
    }

    Write-Host "`n已自動開啟資料夾並複製路徑至剪貼簿！" -ForegroundColor Green
    Write-Host "安裝只需 2 步驟：" -ForegroundColor Yellow
    Write-Host "  1. 在 Edge 擴充功能頁（edge://extensions）開啟左側「開發人員模式」"
    Write-Host "  2. 直接把剛開啟視窗裡的「chrome」資料夾【拖曳】進 Edge 擴充功能頁面（或按「載入解壓縮」貼上路徑）"
    Write-Host "`n路徑：$ChromeDist" -ForegroundColor DarkGray
  }

  '3' {
    Ensure-Build
    $manifestPath = Join-Path $FirefoxDist 'manifest.json'
    Set-Clipboard -Value $manifestPath
    Start-Process explorer.exe -ArgumentList "/select,`"$manifestPath`""

    $ffExe = Find-BrowserExe @(
      "$env:ProgramFiles\Mozilla Firefox\firefox.exe",
      "${env:ProgramFiles(x86)}\Mozilla Firefox\firefox.exe"
    )
    if ($ffExe) {
      Start-Process $ffExe -ArgumentList "about:debugging#/runtime/this-firefox"
    }

    Write-Host "`n已自動複製 manifest.json 路徑至剪貼簿！" -ForegroundColor Green
    Write-Host "安裝只需 2 步驟：" -ForegroundColor Yellow
    Write-Host "  1. 在 Firefox 的 about:debugging#/runtime/this-firefox 頁面點「載入暫時附加元件...」"
    Write-Host "  2. 在檔案視窗直接按 Ctrl+V 貼上路徑並按 Enter 即可完成！"
    Write-Host "`n路徑：$manifestPath" -ForegroundColor DarkGray
  }

  '4' {
    Ensure-Dependencies
    Push-Location $Root
    try {
      Write-Host "`n正在建置並打包 Chrome/Edge (.zip) 與 Firefox (.xpi)..." -ForegroundColor Cyan
      & npm.cmd run build
      if ($LASTEXITCODE -ne 0) { throw "建置失敗" }
      & npm.cmd run package
      if ($LASTEXITCODE -ne 0) { throw "打包失敗" }
      $releaseDir = Join-Path $Root 'release'
      Start-Process explorer.exe -ArgumentList "`"$releaseDir`""
      Write-Host "`n打包完成！已開啟 release 資料夾。" -ForegroundColor Green
    } finally {
      Pop-Location
    }
  }

  default {
    Write-Host "已取消。"
  }
}
} catch {
  Write-Host "`n[錯誤] $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""
Read-Host "按 Enter 鍵關閉視窗"
