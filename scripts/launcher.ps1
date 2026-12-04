[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$RepositoryUrl = "https://github.com/yubboo/dsh-ai-game-server.git"
$DshPluginDir = Join-Path $ProjectRoot "packages\ai\dsh-adapter"
$ControlPort = 24310
$PidFile = Join-Path $ProjectRoot "data\dev-services.pid"
$LogDir = Join-Path $ProjectRoot "data\logs"
$LogFile = Join-Path $LogDir "service.log"

try {
    [Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
    [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
    $Host.UI.RawUI.WindowTitle = "DSH AI 游戏服务器 · 开发控制台"
}
catch { }

Set-Location -LiteralPath $ProjectRoot

# ─── 彩色输出组件 ───────────────────────────────────────────────

function Write-Ok {
    param([string]$Message)
    Write-Host "  ✔ " -NoNewline -ForegroundColor Green
    Write-Host $Message -ForegroundColor White
}

function Write-Info {
    param([string]$Message)
    Write-Host "  ● " -NoNewline -ForegroundColor Cyan
    Write-Host $Message -ForegroundColor Gray
}

function Write-Step {
    param([string]$Message)
    Write-Host "  ▸ " -NoNewline -ForegroundColor Yellow
    Write-Host $Message -ForegroundColor Yellow
}

function Write-Warn {
    param([string]$Message)
    Write-Host "  ▲ " -NoNewline -ForegroundColor DarkYellow
    Write-Host $Message -ForegroundColor Yellow
}

function Write-Err {
    param([string]$Message)
    Write-Host "  ✖ " -NoNewline -ForegroundColor Red
    Write-Host $Message -ForegroundColor Red
}

function Write-Divider {
    Write-Host "  ──────────────────────────────────────────────────────────────" -ForegroundColor DarkGray
}

function Write-SectionTitle {
    param([string]$Title, [ConsoleColor]$Color = [ConsoleColor]::Cyan)
    Write-Host ""
    Write-Host "  【$Title】" -ForegroundColor $Color
}

function Write-MenuItem {
    param(
        [string]$Key,
        [string]$Label,
        [string]$Hint = "",
        [ConsoleColor]$KeyColor = [ConsoleColor]::Cyan
    )
    Write-Host "    " -NoNewline
    Write-Host "【$Key】" -NoNewline -ForegroundColor $KeyColor
    Write-Host " $Label" -NoNewline -ForegroundColor White
    if ($Hint) {
        Write-Host "  $Hint" -ForegroundColor DarkGray
    }
    else {
        Write-Host ""
    }
}

# ─── 端口与进程管理 ─────────────────────────────────────────────

function Test-PortListeningFast {
    param([int]$Port)
    try {
        $listeners = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
        foreach ($ep in $listeners) {
            if ($ep.Port -eq $Port) { return $true }
        }
        return $false
    }
    catch {
        return $false
    }
}

function Test-ControlCenterAlive {
    # 先用内存级系统监听表秒级判定端口是否存在，避免任何网络超时卡顿
    if (-not (Test-PortListeningFast -Port $ControlPort)) {
        return $false
    }

    try {
        $r = Invoke-WebRequest -Uri "http://127.0.0.1:$ControlPort/api/health" -UseBasicParsing -TimeoutSec 1
        if ($r.StatusCode -ne 200) { return $false }
        $json = $r.Content | ConvertFrom-Json
        return ($json.ok -eq $true)
    }
    catch {
        return $false
    }
}

function Get-ListeningPidsOnPort {
    param([Parameter(Mandatory = $true)][int]$Port)
    $pids = @()
    try {
        $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
        foreach ($c in $conns) {
            if ($c.OwningProcess -and $c.OwningProcess -gt 0 -and ($pids -notcontains $c.OwningProcess)) {
                $pids += [int]$c.OwningProcess
            }
        }
    }
    catch { }
    return $pids
}

function Stop-ProcessTreeSafe {
    param([int]$TargetPid)
    if ($TargetPid -le 0) { return }
    $proc = Get-Process -Id $TargetPid -ErrorAction SilentlyContinue
    if (-not $proc) { return }
    $allowed = @("node", "cmd", "powershell", "pwsh", "conhost")
    if ($allowed -notcontains $proc.ProcessName.ToLower()) {
        Write-Warn "端口被非开发进程 $($proc.ProcessName) (PID $TargetPid) 占用，已跳过强制终止。"
        return
    }
    & taskkill /PID $TargetPid /T /F 2>$null | Out-Null
}

function Stop-BackgroundServices {
    param([switch]$Quiet)

    $stoppedAny = $false
    if (Test-Path -LiteralPath $PidFile) {
        $savedRaw = (Get-Content -LiteralPath $PidFile -Raw -ErrorAction SilentlyContinue)
        if ($savedRaw) {
            $savedPid = 0
            if ([int]::TryParse($savedRaw.Trim(), [ref]$savedPid) -and $savedPid -gt 0) {
                $proc = Get-Process -Id $savedPid -ErrorAction SilentlyContinue
                if ($proc) {
                    if (-not $Quiet) { Write-Step "正在停止旧的后台服务树 (PID $savedPid)..." }
                    Stop-ProcessTreeSafe -TargetPid $savedPid
                    $stoppedAny = $true
                }
            }
        }
        Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
    }

    $pids = Get-ListeningPidsOnPort -Port $ControlPort
    foreach ($p in $pids) {
        if (-not $Quiet) { Write-Step "清理端口 $ControlPort 上的旧服务进程 (PID $p)..." }
        Stop-ProcessTreeSafe -TargetPid $p
        $stoppedAny = $true
    }

    if ($stoppedAny) {
        Start-Sleep -Milliseconds 800
        if (-not $Quiet) { Write-Ok "旧服务已清理，端口 $ControlPort 已释放。" }
    }
    elseif (-not $Quiet) {
        Write-Info "当前没有运行中的后台服务。"
    }
}

# ─── 环境探测 ───────────────────────────────────────────────────

function Get-QuickEnvStatus {
    # 全部纯进程内文件/系统表读取（不拉起 node / pnpm / git 子进程），确保启动秒开
    $pluginVer = "未知"
    $pkgPath = Join-Path $ProjectRoot "package.json"
    if (Test-Path -LiteralPath $pkgPath) {
        try {
            $pkgRaw = Get-Content -LiteralPath $pkgPath -Raw -Encoding UTF8
            $m = [regex]::Match($pkgRaw, '"version"\s*:\s*"([^"]+)"')
            if ($m.Success) { $pluginVer = "v" + $m.Groups[1].Value }
        }
        catch { }
    }

    $gitBranch = "未关联"
    $headPath = Join-Path $ProjectRoot ".git\HEAD"
    if (Test-Path -LiteralPath $headPath) {
        try {
            $headText = (Get-Content -LiteralPath $headPath -Raw -ErrorAction SilentlyContinue).Trim()
            if ($headText -match "^ref:\s*refs/heads/(.+)$") {
                $gitBranch = $Matches[1].Trim()
            }
            elseif ($headText) {
                $gitBranch = $headText.Substring(0, [Math]::Min(7, $headText.Length))
            }
        }
        catch { }
    }

    $serviceRunning = Test-PortListeningFast -Port $ControlPort

    return [PSCustomObject]@{
        PluginVer      = $pluginVer
        GitBranch      = $gitBranch
        ServiceRunning = $serviceRunning
    }
}

function Write-Header {
    $envInfo = Get-QuickEnvStatus
    Clear-Host

    Write-Host ""
    Write-Host "  【 DSH AI GAME SERVER · 游戏服务器自动化开发控制台 】" -ForegroundColor Cyan
    Write-Divider

    Write-Host "  目录: " -NoNewline -ForegroundColor DarkGray
    Write-Host $ProjectRoot -ForegroundColor Gray

    Write-Host "  状态: " -NoNewline -ForegroundColor DarkGray
    Write-Host "控制中心 " -NoNewline -ForegroundColor DarkGray
    Write-Host ($(if ($envInfo.ServiceRunning) { "运行中 (:$ControlPort)" } else { "未启动" })) -NoNewline -ForegroundColor ($(if ($envInfo.ServiceRunning) { "Green" } else { "DarkGray" }))
    Write-Host "  |  版本 " -NoNewline -ForegroundColor DarkGray
    Write-Host $envInfo.PluginVer -NoNewline -ForegroundColor Green
    Write-Host "  |  Git " -NoNewline -ForegroundColor DarkGray
    Write-Host $envInfo.GitBranch -ForegroundColor Magenta
}

function Assert-Toolchain {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        throw "未找到 Node.js。请先安装 Node.js 24.9 或更新版本，再重新运行本脚本。"
    }
    if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
        throw "未找到 pnpm 11。请先安装 pnpm 11，再重新运行本脚本。"
    }

    $nodeText = (& node --version | Select-Object -First 1).Trim().TrimStart("v")
    $nodeVersion = $null
    if (-not [version]::TryParse($nodeText, [ref]$nodeVersion) -or $nodeVersion -lt [version]"24.9.0") {
        throw "当前 Node.js 为 $nodeText；项目需要 24.9 或更新版本。"
    }

    $pnpmText = (& pnpm --version | Select-Object -First 1).Trim()
    if ($pnpmText -notmatch "^11\.") {
        throw "当前 pnpm 为 $pnpmText；项目需要 pnpm 11。"
    }

    Write-Info "工具链检查通过：Node.js v$nodeText · pnpm v$pnpmText"
}

function Install-Dependencies {
    Assert-Toolchain
    if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot "pnpm-lock.yaml"))) {
        throw "找不到 pnpm-lock.yaml，无法按锁定版本安装依赖。"
    }

    Write-Step "检查并补齐依赖（复用已有缓存，按锁文件安装）..."
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & pnpm install --frozen-lockfile
        $installExitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
    if ($installExitCode -ne 0) {
        throw "依赖安装失败，退出代码：$installExitCode"
    }
    Write-Ok "依赖检查完成。"
}

function Find-EdgePath {
    $programFilesX86 = [Environment]::GetEnvironmentVariable("ProgramFiles(x86)")
    $candidates = @(
        (Join-Path $env:ProgramFiles "Microsoft\Edge\Application\msedge.exe"),
        (Join-Path $programFilesX86 "Microsoft\Edge\Application\msedge.exe"),
        (Join-Path $env:LOCALAPPDATA "Microsoft\Edge\Application\msedge.exe")
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) { return $candidate }
    }
    $command = Get-Command msedge.exe -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    return $null
}

function Wait-ForControlCenter {
    for ($attempt = 0; $attempt -lt 45; $attempt++) {
        if (Test-ControlCenterAlive) { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

function Start-PlatformBackground {
    param([ValidateSet("Browser", "Desktop")][string]$WindowMode)

    Install-Dependencies

    # 如果尚未构建管理界面静态文件，自动构建一次（单端口模式直接由 24310 托管）
    $uiIndex = Join-Path $ProjectRoot "apps\control-center\public\index.html"
    if (-not (Test-Path -LiteralPath $uiIndex)) {
        Write-Step "首次启动：正在构建管理界面静态文件..."
        $prev = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            & pnpm --filter @dsh-ai-game-server/ui-control-center build
            if ($LASTEXITCODE -ne 0) { throw "前端界面构建失败。" }
        }
        finally { $ErrorActionPreference = $prev }
    }

    # 自动清理 24310 上的旧服务进程，保证单端口干净重启
    Stop-BackgroundServices

    if (-not (Test-Path -LiteralPath $LogDir)) {
        New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
    }

    $env:CONTROL_PORT = "$ControlPort"
    $env:CONTROL_URL = "ws://127.0.0.1:$ControlPort/daemon"

    Write-Step "正在后台启动单端口服务（控制中心 + 网页 + MCP + Daemon，端口 :$ControlPort）..."
    $cmdLine = "/c pnpm serve > `"$LogFile`" 2>&1"
    $bgProc = Start-Process -FilePath "cmd.exe" -ArgumentList $cmdLine -WorkingDirectory $ProjectRoot -WindowStyle Hidden -PassThru
    [System.IO.File]::WriteAllText($PidFile, "$($bgProc.Id)", [System.Text.Encoding]::ASCII)

    if (-not (Wait-ForControlCenter)) {
        throw "后台服务启动超时或异常退出，请选择菜单【5】查看日志：$LogFile"
    }

    $url = "http://127.0.0.1:$ControlPort/"
    if ($WindowMode -eq "Desktop") {
        $edge = Find-EdgePath
        if ($edge) {
            Start-Process -FilePath $edge -ArgumentList @("--app=$url", "--no-first-run")
            Write-Ok "后台服务已重启就绪，并通过 Edge 独立应用窗口打开。"
        }
        else {
            Write-Warn "未找到 Edge，已改用默认浏览器打开。"
            Start-Process -FilePath $url
        }
    }
    else {
        Start-Process -FilePath $url
        Write-Ok "后台服务已重启就绪，并已在默认浏览器打开。"
    }

    Write-Host ""
    Write-Host "  【 后台常驻信息（单端口模式） 】" -ForegroundColor Green
    Write-Divider
    Write-Host "  【管理界面 & API】 $url" -ForegroundColor Cyan
    Write-Host "  【MCP 端点】       http://127.0.0.1:$ControlPort/mcp" -ForegroundColor Magenta
    Write-Host "  【后台日志】       $LogFile" -ForegroundColor DarkGray
    Write-Host "  【提示】           关闭本菜单窗口不会停止后台服务；随时按【2】重启或【4】停止" -ForegroundColor DarkGray
    Write-Divider
}

function Show-BackgroundLogs {
    Write-Host ""
    Write-Host "  【 后台服务最近日志（最后 40 行） 】" -ForegroundColor Cyan
    Write-Divider
    if (-not (Test-Path -LiteralPath $LogFile)) {
        Write-Info "暂无日志文件（请先启动后台服务）。"
        return
    }
    Get-Content -LiteralPath $LogFile -Tail 40 -Encoding UTF8 -ErrorAction SilentlyContinue | ForEach-Object {
        Write-Host "  $_" -ForegroundColor Gray
    }
    Write-Divider
}

function Run-QualityChecks {
    Assert-Toolchain
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        Write-Step "1/3 运行单元测试 (pnpm test)..."
        & pnpm test
        if ($LASTEXITCODE -ne 0) { throw "单元测试未通过。" }

        Write-Step "2/3 运行类型检查 (pnpm typecheck)..."
        & pnpm typecheck
        if ($LASTEXITCODE -ne 0) { throw "TypeScript 类型检查未通过。" }

        Write-Step "3/3 运行生产构建 (pnpm build)..."
        & pnpm build
        if ($LASTEXITCODE -ne 0) { throw "生产构建失败。" }

        Write-Ok "全部体检通过（test + typecheck + build）！"
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
}

function Build-NpmPackage {
    Assert-Toolchain
    $rootPkg = Get-Content -LiteralPath (Join-Path $ProjectRoot "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json
    $defaultVer = "$($rootPkg.version)".Trim()

    Write-Host "  【 一键打包并发布 npm 包 (dsh-ai-game-server) 】" -ForegroundColor Green
    Write-Divider
    Write-Host "  【包名】     dsh-ai-game-server" -ForegroundColor Cyan
    Write-Host "  【当前版本】 $defaultVer" -ForegroundColor Gray
    Write-Host ""
    Write-Host "  ▸ 请输入要打包的版本号（回车默认：$defaultVer）: " -NoNewline -ForegroundColor Cyan
    $ver = (Read-Host).Trim()
    if ([string]::IsNullOrWhiteSpace($ver)) { $ver = $defaultVer }

    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        Write-Step "[1/3] 构建最新 DSH 原生插件并生成独立 npm 包 ($ver)..."
        & pnpm pack:npm -- --version $ver
        if ($LASTEXITCODE -ne 0) { throw "创建 npm 包失败，退出代码：$LASTEXITCODE" }
        Write-Ok "本地 npm 包已生成：dist\dsh-ai-game-server-$ver.tgz"

        Write-Host ""
        Write-Host "  ▸ 是否立即发布 dsh-ai-game-server@$ver 到 npmjs.com 公开仓库？[回车默认发布] (Y/n): " -NoNewline -ForegroundColor Yellow
        $pubConfirm = (Read-Host).Trim()
        if ($pubConfirm -match "^(n|no)$") {
            Write-Info "已仅保留本地打包文件，未发布到 npmjs.com。"
            return
        }

        $officialRegistry = "https://registry.npmjs.org/"
        $stageDir = Join-Path $ProjectRoot "dist\npm-package"

        Write-Step "[2/3] 检查 npm 官方源登录状态 ($officialRegistry)..."
        $who = (@(& npm whoami --registry=$officialRegistry 2>$null) | Select-Object -First 1)
        if ($LASTEXITCODE -ne 0 -or -not $who) {
            Write-Warn "当前尚未登录 npmjs.com，正在启动 npm login（浏览器/终端完成登录后自动继续）..."
            & npm login --registry=$officialRegistry
            if ($LASTEXITCODE -ne 0) { throw "npm 登录失败，已中止发布。" }
            $who = (@(& npm whoami --registry=$officialRegistry 2>$null) | Select-Object -First 1)
        }
        Write-Ok "已登录 npm 账号：$("$who".Trim())"

        Write-Step "[3/3] 正在发布 dsh-ai-game-server@$ver 到 npmjs.com..."
        Push-Location -LiteralPath $stageDir
        try {
            & npm publish --access public --registry=$officialRegistry
            if ($LASTEXITCODE -ne 0) {
                throw "npm publish 失败（注意：npm 不允许覆盖已存在的相同版本号，或需要 2FA 验证）。"
            }
        }
        finally {
            Pop-Location
        }

        Write-Host ""
        Write-Host "  【 npm 发布成功 】" -ForegroundColor Green
        Write-Divider
        Write-Host "  【包名版本】 dsh-ai-game-server@$ver" -ForegroundColor White
        Write-Host "  【包主页】   https://www.npmjs.com/package/dsh-ai-game-server" -ForegroundColor Cyan
        Write-Host "  【DSH 安装】 在 DSH「添加插件」直接输入 dsh-ai-game-server 即可安装并自动检测更新！" -ForegroundColor Magenta
        Write-Divider
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
}

function Show-DshInstallGuide {
    Write-Host ""
    Write-Host "  【 DSH（大肥鱼）插件安装与 MCP 接入信息 】" -ForegroundColor Magenta
    Write-Divider
    Write-Host "  【方式 1 · GitHub 仓库安装】" -NoNewline -ForegroundColor Cyan
    Write-Host "（推荐，适用于本机 / 1Panel / 宝塔）" -ForegroundColor DarkGray
    Write-Host "    $RepositoryUrl" -ForegroundColor White
    Write-Host ""
    Write-Host "  【方式 2 · 本地目录安装】" -NoNewline -ForegroundColor Green
    Write-Host "（本机开发调试直接填）" -ForegroundColor DarkGray
    Write-Host "    $DshPluginDir" -ForegroundColor White
    Write-Host ""
    Write-Host "  【默认 MCP 地址】 " -NoNewline -ForegroundColor Yellow
    Write-Host "http://127.0.0.1:$ControlPort/mcp" -ForegroundColor White

    $tokenPath = Join-Path $ProjectRoot "data\control.token"
    if (Test-Path -LiteralPath $tokenPath) {
        $token = (Get-Content -LiteralPath $tokenPath -Raw).Trim()
        Write-Host "  【本地访问令牌】 " -NoNewline -ForegroundColor Yellow
        Write-Host $token -ForegroundColor Green
    }
    else {
        Write-Host "  【本地访问令牌】 " -NoNewline -ForegroundColor Yellow
        Write-Host "尚未生成（首次启动控制中心后自动创建）" -ForegroundColor DarkGray
    }
    Write-Divider
    Write-Host ""
}

function Test-GitRepository {
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $result = & git -C $ProjectRoot rev-parse --is-inside-work-tree 2>$null
        $gitExitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
    return ($gitExitCode -eq 0 -and $result -eq "true")
}

function Get-OriginUrl {
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $result = & git -C $ProjectRoot remote get-url origin 2>$null
        $gitExitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
    if ($gitExitCode -ne 0) { return $null }
    return ($result | Select-Object -First 1).Trim()
}

function Normalize-RepoUrl {
    param([string]$Url)
    return ($Url.Trim().TrimEnd("/") -replace "\.git$", "").ToLowerInvariant()
}

function Ensure-GitRepository {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        throw "未找到 Git。请先安装 Git 后重试。"
    }
    if (-not (Test-GitRepository)) {
        & git -C $ProjectRoot init -b main
        if ($LASTEXITCODE -ne 0) { throw "初始化本地 Git 仓库失败。" }
    }

    $origin = Get-OriginUrl
    if (-not $origin) {
        & git -C $ProjectRoot remote add origin $RepositoryUrl
        if ($LASTEXITCODE -ne 0) { throw "添加 GitHub 仓库地址失败。" }
    }
    elseif ((Normalize-RepoUrl $origin) -ne (Normalize-RepoUrl $RepositoryUrl)) {
        throw "当前 origin 指向 $origin。为避免推送到错误仓库，本脚本已停止。"
    }
}

function Set-PackageJsonVersion {
    param(
        [string]$FilePath,
        [string]$NewVersion
    )
    $raw = Get-Content -LiteralPath $FilePath -Raw -Encoding UTF8
    $updated = [regex]::Replace($raw, '("version"\s*:\s*")[^"]+(")', "`${1}$NewVersion`${2}", 1)
    [System.IO.File]::WriteAllText($FilePath, $updated, (New-Object System.Text.UTF8Encoding($false)))
}

function Push-ToGitHub {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "未找到 Git。请先安装 Git 后重试。" }

    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $rootPkgPath = Join-Path $ProjectRoot "package.json"
        $adapterPkgPath = Join-Path $DshPluginDir "package.json"
        $rootPkg = Get-Content -LiteralPath $rootPkgPath -Raw -Encoding UTF8 | ConvertFrom-Json
        $currentVersion = "$($rootPkg.version)".Trim()

        Write-Host "  【 GitHub 一键提交与推送 】" -ForegroundColor Blue
        Write-Divider
        Write-Host "  【目标仓库】 " -NoNewline -ForegroundColor DarkGray
        Write-Host $RepositoryUrl -ForegroundColor Cyan
        Write-Host "  【当前版本】 " -NoNewline -ForegroundColor DarkGray
        Write-Host "v$currentVersion" -ForegroundColor Green

        Ensure-GitRepository

        $currentBranch = (@(& git -C $ProjectRoot rev-parse --abbrev-ref HEAD 2>$null) | Select-Object -First 1)
        $lastCommit = (@(& git -C $ProjectRoot log -1 --oneline 2>$null) | Select-Object -First 1)
        Write-Host "  【当前分支】 " -NoNewline -ForegroundColor DarkGray
        Write-Host ($(if ($currentBranch) { "$currentBranch".Trim() } else { "main (新仓库)" })) -ForegroundColor Magenta
        if ($lastCommit) {
            Write-Host "  【上次提交】 " -NoNewline -ForegroundColor DarkGray
            Write-Host "$lastCommit".Trim() -ForegroundColor Gray
        }

        $statusLines = @(& git -C $ProjectRoot status --short 2>$null)
        Write-Host ""
        if ($statusLines.Count -gt 0) {
            Write-Host "  【待同步变更（共 $($statusLines.Count) 项）】" -ForegroundColor Yellow
            $previewCount = [Math]::Min(20, $statusLines.Count)
            for ($i = 0; $i -lt $previewCount; $i++) {
                $line = "$($statusLines[$i])"
                $code = if ($line.Length -ge 2) { $line.Substring(0, 2) } else { "  " }
                $color = if ($code -match "\?|A") { "Green" } elseif ($code -match "D") { "Red" } else { "Yellow" }
                Write-Host "    $line" -ForegroundColor $color
            }
            if ($statusLines.Count -gt 20) {
                Write-Host "    ... 其余 $($statusLines.Count - 20) 个文件已省略" -ForegroundColor DarkGray
            }
        }
        else {
            Write-Info "工作区干净，无未提交改动（将继续检查是否有待推送的本地提交）。"
        }

        Write-Divider
        Write-Host "  【安全提示】 仅提交未被 .gitignore 排除的文件，绝不强制覆盖远端。" -ForegroundColor DarkGray
        Write-Host ""
        Write-Host "  ▸ 请输入本次推送的版本号（回车保持当前 $currentVersion，输入新版本号将自动同步 package.json 并重建插件）: " -NoNewline -ForegroundColor Cyan
        $targetVersion = (Read-Host).Trim()
        if ([string]::IsNullOrWhiteSpace($targetVersion)) {
            $targetVersion = $currentVersion
        }
        elseif ($targetVersion -notmatch '^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$') {
            throw "版本号格式无效：$targetVersion（示例：0.1.1 或 0.2.0）"
        }

        Write-Host "  ▸ 确认开始提交并推送（版本 v$targetVersion）？[回车默认确认] (Y/n): " -NoNewline -ForegroundColor Cyan
        $confirm = (Read-Host).Trim()
        if ($confirm -match "^(n|no)$") {
            Write-Warn "已取消推送。"
            return
        }

        Write-Host ""
        if ($targetVersion -ne $currentVersion) {
            Write-Step "[0/4] 正在同步版本号 v$currentVersion -> v$targetVersion 并重新构建 DSH 插件..."
            Set-PackageJsonVersion -FilePath $rootPkgPath -NewVersion $targetVersion
            if (Test-Path -LiteralPath $adapterPkgPath) {
                Set-PackageJsonVersion -FilePath $adapterPkgPath -NewVersion $targetVersion
            }
            & pnpm build:plugin
            if ($LASTEXITCODE -ne 0) { throw "插件构建失败，已中止推送。" }
            Write-Ok "版本号已同步为 v$targetVersion，插件产物已重新构建。"
        }

        Write-Step "[1/4] 暂存项目改动 (git add --all)..."
        & git -C $ProjectRoot add --all
        if ($LASTEXITCODE -ne 0) { throw "暂存项目文件失败。" }

        $stagedFiles = @(& git -C $ProjectRoot diff --cached --name-only)
        $commitSummary = "(无新提交，仅推送已有提交)"
        if ($stagedFiles.Count -gt 0) {
            Write-Ok "已暂存 $($stagedFiles.Count) 个文件："
            & git -C $ProjectRoot diff --cached --stat | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkGray }

            $name = (& git -C $ProjectRoot config user.name 2>$null | Select-Object -First 1)
            $email = (& git -C $ProjectRoot config user.email 2>$null | Select-Object -First 1)
            if (-not $name -or -not $email) {
                throw "Git 尚未设置 user.name 或 user.email，请先配置后再推送。"
            }

            $defaultCommitMsg = if ($targetVersion -ne $currentVersion) { "release(dsh): v$targetVersion" } else { "chore: 更新 dsh-ai-game-server" }
            Write-Host ""
            Write-Host "  【提交规范】 请写明类型与改动，例如：feat(dsh-adapter): 新增工作台与设置页 / fix(host): 修复启动报错" -ForegroundColor DarkGray
            Write-Host "  ▸ 请输入提交说明（回车默认：$defaultCommitMsg）: " -NoNewline -ForegroundColor Cyan
            $message = (Read-Host).Trim()
            if ([string]::IsNullOrWhiteSpace($message)) { $message = $defaultCommitMsg }
            $commitSummary = $message

            Write-Step "[2/4] 正在创建本地提交 (git commit)..."
            & git -C $ProjectRoot commit -m $message
            if ($LASTEXITCODE -ne 0) { throw "本地提交失败；请检查 Git 输出。" }
            Write-Ok "本地提交创建成功。"
        }
        else {
            Write-Info "[2/4] 没有新的文件需要提交，跳过 commit。"
        }

        Write-Step "[3/4] 核对分支名为 main..."
        $branch = (& git -C $ProjectRoot branch --show-current | Select-Object -First 1).Trim()
        if ($branch -ne "main") {
            & git -C $ProjectRoot branch -M main
            if ($LASTEXITCODE -ne 0) { throw "无法将当前分支整理为 main。" }
            Write-Info "已将当前分支重命名为 main。"
        }
        else {
            Write-Ok "当前分支已为 main。"
        }

        Write-Step "[4/4] 正在推送到 origin/main (git push -u origin main)..."
        & git -C $ProjectRoot push -u origin main
        if ($LASTEXITCODE -ne 0) {
            throw "推送失败。脚本未使用强制推送；请检查 GitHub 登录状态或远端变更。"
        }

        $newHash = (@(& git -C $ProjectRoot rev-parse --short HEAD 2>$null) | Select-Object -First 1)
        Write-Host ""
        Write-Host "  【 推送成功 】" -ForegroundColor Green
        Write-Divider
        Write-Host "  【远程仓库】 $RepositoryUrl" -ForegroundColor Cyan
        Write-Host "  【推送分支】 main" -ForegroundColor Magenta
        Write-Host "  【最新提交】 $newHash · $commitSummary" -ForegroundColor White
        Write-Divider
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
}

function Pull-FromGitHub {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "未找到 Git。请先安装 Git 后重试。" }
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        Write-Host "  【 GitHub 拉取最新源码（仅快进） 】" -ForegroundColor Blue
        Write-Divider
        if (-not (Test-GitRepository)) {
            Write-Warn "当前工程尚未建立 Git 关联，请先使用菜单【9】推送建立关联。"
            return
        }

        $origin = Get-OriginUrl
        if (-not $origin) { throw "本地 Git 仓库没有 origin 远端，请先用菜单【9】建立关联。" }
        if ((Normalize-RepoUrl $origin) -ne (Normalize-RepoUrl $RepositoryUrl)) {
            throw "当前 origin 不等于指定仓库地址；为避免拉错代码，脚本已停止。"
        }
        $dirtyFiles = @(& git -C $ProjectRoot status --porcelain)
        if ($dirtyFiles.Count -gt 0) {
            throw "本地有 $($dirtyFiles.Count) 个未提交改动。请先提交或备份后再拉取，脚本不会覆盖本地文件。"
        }

        Write-Host "  【目标仓库】 " -NoNewline -ForegroundColor DarkGray
        Write-Host $RepositoryUrl -ForegroundColor Cyan
        Write-Host "  ▸ 确认从 GitHub 快进更新当前分支？[回车默认确认] (Y/n): " -NoNewline -ForegroundColor Cyan
        $confirm = (Read-Host).Trim()
        if ($confirm -match "^(n|no)$") { Write-Warn "已取消拉取。"; return }

        Write-Step "[1/3] 正在获取远端更新 (git fetch origin)..."
        & git -C $ProjectRoot fetch origin
        if ($LASTEXITCODE -ne 0) { throw "获取 GitHub 更新失败。" }

        Write-Step "[2/3] 核对默认分支..."
        $headLines = @(& git -C $ProjectRoot ls-remote --symref origin HEAD)
        if ($LASTEXITCODE -ne 0) { throw "读取 GitHub 默认分支失败。" }
        $headLine = $headLines | Where-Object { $_ -match "^ref: refs/heads/([^\s]+)\s+HEAD$" } | Select-Object -First 1
        if (-not $headLine) {
            Write-Warn "GitHub 仓库目前为空，暂无源码可拉取。"
            return
        }
        $remoteBranch = [regex]::Match($headLine, "^ref: refs/heads/([^\s]+)\s+HEAD$").Groups[1].Value
        $currentBranch = (& git -C $ProjectRoot branch --show-current | Select-Object -First 1).Trim()
        if ($currentBranch -ne $remoteBranch) {
            throw "当前分支是 $currentBranch，远端默认分支是 $remoteBranch，请手动切换分支后再拉取。"
        }

        Write-Step "[3/3] 正在快进合并 (git pull --ff-only origin $remoteBranch)..."
        & git -C $ProjectRoot pull --ff-only origin $remoteBranch
        if ($LASTEXITCODE -ne 0) { throw "拉取无法快进完成（本地与远端存在分叉），脚本未覆盖任何文件。" }
        Write-Ok "GitHub 最新源码已快进拉取完成。"
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
}

function Wait-ForContinue {
    Write-Host ""
    Write-Host "  按回车键返回主菜单..." -NoNewline -ForegroundColor DarkGray
    [void](Read-Host)
}

while ($true) {
    Write-Header

    Write-SectionTitle "后台服务（单端口 $ControlPort · 网页/API/MCP/Daemon 全合一）" Cyan
    Write-MenuItem "1" "安装 / 补齐依赖" "(按 pnpm-lock.yaml 复用缓存)" Green
    Write-MenuItem "2" "启动 / 重启后台服务 · 浏览器打开" "(自动清理旧进程并后台常驻)" Cyan
    Write-MenuItem "3" "启动 / 重启后台服务 · Edge 独立窗口" "(自动清理旧进程并后台常驻)" Cyan
    Write-MenuItem "4" "停止后台服务" "(释放 $ControlPort 端口)" Yellow
    Write-MenuItem "5" "查看后台运行日志" "(data\logs\service.log 最近 40 行)" Gray

    Write-SectionTitle "体检、打包与 DSH 插件" Magenta
    Write-MenuItem "6" "一键代码体检" "(test + typecheck + build)" Yellow
    Write-MenuItem "7" "查看 DSH（大肥鱼）插件安装地址与令牌" "(GitHub / 本地目录)" Magenta
    Write-MenuItem "8" "一键打包并发布 npm 包 (dsh-ai-game-server)" "(打包 dist\*.tgz 并发布到 npmjs.com)" Green

    Write-SectionTitle "GitHub 同步" Blue
    Write-MenuItem "9" "一键提交并推送到 GitHub" "(不强制覆盖远端)" Blue
    Write-MenuItem "10" "拉取 GitHub 最新源码" "(仅快进更新，保护本地改动)" Blue

    Write-Host ""
    Write-Host "    【0】" -NoNewline -ForegroundColor DarkGray
    Write-Host " 退出控制台（后台服务保持运行）" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host "  请输入选项 (0-10): " -NoNewline -ForegroundColor Cyan
    $choice = (Read-Host).Trim()
    Write-Host ""

    try {
        switch ($choice) {
            "1" { Install-Dependencies; Wait-ForContinue }
            "2" { Start-PlatformBackground -WindowMode Browser; Wait-ForContinue }
            "3" { Start-PlatformBackground -WindowMode Desktop; Wait-ForContinue }
            "4" { Stop-BackgroundServices; Wait-ForContinue }
            "5" { Show-BackgroundLogs; Wait-ForContinue }
            "6" { Run-QualityChecks; Wait-ForContinue }
            "7" { Show-DshInstallGuide; Wait-ForContinue }
            "8" { Build-NpmPackage; Wait-ForContinue }
            "9" { Push-ToGitHub; Wait-ForContinue }
            "10" { Pull-FromGitHub; Wait-ForContinue }
            "0" { Write-Info "已退出控制台（后台服务如已启动将继续运行）。"; return }
            default { Write-Warn "请输入 0 到 10 之间的数字。"; Wait-ForContinue }
        }
    }
    catch {
        Write-Err "操作失败：$($_.Exception.Message)"
        Wait-ForContinue
    }
}
