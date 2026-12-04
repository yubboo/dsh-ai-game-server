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

function Test-ControlCenterAlive {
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
    $nodeVer = "未安装"
    $nodeOk = $false
    if (Get-Command node -ErrorAction SilentlyContinue) {
        $raw = (& node --version 2>$null | Select-Object -First 1)
        if ($raw) {
            $nodeVer = $raw.Trim()
            $parsed = $null
            if ([version]::TryParse($nodeVer.TrimStart("v"), [ref]$parsed) -and $parsed -ge [version]"24.9.0") {
                $nodeOk = $true
            }
        }
    }

    $pnpmVer = "未安装"
    $pnpmOk = $false
    if (Get-Command pnpm -ErrorAction SilentlyContinue) {
        $raw = (& pnpm --version 2>$null | Select-Object -First 1)
        if ($raw) {
            $pnpmVer = "v" + $raw.Trim()
            if ($raw.Trim() -match "^11\.") { $pnpmOk = $true }
        }
    }

    $gitBranch = "未关联"
    $dirtyCount = 0
    if (Get-Command git -ErrorAction SilentlyContinue) {
        $prev = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            $brLines = @(& git -C $ProjectRoot rev-parse --abbrev-ref HEAD 2>$null)
            if ($LASTEXITCODE -eq 0 -and $brLines.Count -gt 0 -and $brLines[0]) {
                $gitBranch = "$($brLines[0])".Trim()
                $st = @(& git -C $ProjectRoot status --porcelain 2>$null)
                $dirtyCount = $st.Count
            }
        }
        finally { $ErrorActionPreference = $prev }
    }

    $tokenPath = Join-Path $ProjectRoot "data\control.token"
    $hasToken = Test-Path -LiteralPath $tokenPath
    $serviceRunning = Test-ControlCenterAlive

    return [PSCustomObject]@{
        NodeVer        = $nodeVer
        NodeOk         = $nodeOk
        PnpmVer        = $pnpmVer
        PnpmOk         = $pnpmOk
        GitBranch      = $gitBranch
        DirtyCount     = $dirtyCount
        HasToken       = $hasToken
        ServiceRunning = $serviceRunning
    }
}

function Write-Header {
    Clear-Host
    $envInfo = Get-QuickEnvStatus

    Write-Host ""
    Write-Host "  【 DSH AI GAME SERVER · 游戏服务器自动化开发控制台 】" -ForegroundColor Cyan
    Write-Divider

    Write-Host "  目录: " -NoNewline -ForegroundColor DarkGray
    Write-Host $ProjectRoot -ForegroundColor Gray

    Write-Host "  状态: " -NoNewline -ForegroundColor DarkGray
    Write-Host "控制中心 " -NoNewline -ForegroundColor DarkGray
    Write-Host ($(if ($envInfo.ServiceRunning) { "运行中 (:$ControlPort)" } else { "未启动" })) -NoNewline -ForegroundColor ($(if ($envInfo.ServiceRunning) { "Green" } else { "DarkGray" }))
    Write-Host "  |  Node " -NoNewline -ForegroundColor DarkGray
    Write-Host $envInfo.NodeVer -NoNewline -ForegroundColor ($(if ($envInfo.NodeOk) { "Green" } else { "Red" }))
    Write-Host "  |  pnpm " -NoNewline -ForegroundColor DarkGray
    Write-Host $envInfo.PnpmVer -NoNewline -ForegroundColor ($(if ($envInfo.PnpmOk) { "Green" } else { "Red" }))
    Write-Host "  |  Git " -NoNewline -ForegroundColor DarkGray
    Write-Host $envInfo.GitBranch -NoNewline -ForegroundColor Magenta
    if ($envInfo.DirtyCount -gt 0) {
        Write-Host " ($($envInfo.DirtyCount) 待提交)" -ForegroundColor Yellow
    }
    else {
        Write-Host " (干净)" -ForegroundColor Green
    }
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
    Write-Info "即将构建独立的 npm 插件包：dsh-ai-game-server（输出到 dist\ 目录，不会自动发布到公网）"
    Write-Host "  ? 指定版本号（直接回车沿用 package.json 当前版本）: " -NoNewline -ForegroundColor Cyan
    $ver = (Read-Host).Trim()

    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        if ($ver) {
            & pnpm pack:npm -- --version $ver
        }
        else {
            & pnpm pack:npm
        }
        if ($LASTEXITCODE -ne 0) { throw "创建 npm 包失败，退出代码：$LASTEXITCODE" }
        Write-Ok "npm 包 dsh-ai-game-server 已生成至 dist\ 目录。"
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
    elseif ($origin.TrimEnd("/") -ne $RepositoryUrl.TrimEnd("/")) {
        throw "当前 origin 指向 $origin。为避免推送到错误仓库，本脚本已停止。"
    }
}

function Push-ToGitHub {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "未找到 Git。请先安装 Git 后重试。" }

    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        Write-Info "目标仓库：$RepositoryUrl"
        Write-Info "仅提交未被 .gitignore 排除的文件，绝不强制覆盖远端。"
        Write-Host "  ? 继续提交并推送吗？(y/N): " -NoNewline -ForegroundColor Yellow
        $confirm = Read-Host
        if ($confirm -notmatch "^(y|yes)$") { Write-Warn "已取消推送。"; return }

        Ensure-GitRepository
        & git -C $ProjectRoot add --all
        if ($LASTEXITCODE -ne 0) { throw "暂存项目文件失败。" }

        $stagedFiles = @(& git -C $ProjectRoot diff --cached --name-only)
        if ($stagedFiles.Count -gt 0) {
            Write-Info "待提交变更：$($stagedFiles.Count) 个文件"
            $name = (& git -C $ProjectRoot config user.name 2>$null | Select-Object -First 1)
            $email = (& git -C $ProjectRoot config user.email 2>$null | Select-Object -First 1)
            if (-not $name -or -not $email) {
                throw "Git 尚未设置 user.name 或 user.email，请先配置后再推送。"
            }
            Write-Host "  ? 提交说明（回车默认：更新 dsh-ai-game-server）: " -NoNewline -ForegroundColor Cyan
            $message = Read-Host
            if ([string]::IsNullOrWhiteSpace($message)) { $message = "更新 dsh-ai-game-server" }
            & git -C $ProjectRoot commit -m $message
            if ($LASTEXITCODE -ne 0) { throw "本地提交失败；请检查 Git 输出。" }
        }
        else {
            Write-Info "没有新的文件需要提交，将尝试推送已有提交。"
        }

        $branch = (& git -C $ProjectRoot branch --show-current | Select-Object -First 1).Trim()
        if ($branch -ne "main") {
            & git -C $ProjectRoot branch -M main
            if ($LASTEXITCODE -ne 0) { throw "无法将当前分支整理为 main。" }
        }
        Write-Step "正在推送到 origin/main..."
        & git -C $ProjectRoot push -u origin main
        if ($LASTEXITCODE -ne 0) {
            throw "推送失败。脚本未使用强制推送；请检查 GitHub 登录状态或远端变更。"
        }
        Write-Ok "推送完成：$RepositoryUrl"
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
        if (-not (Test-GitRepository)) {
            Write-Warn "当前工程尚未建立 Git 关联，请先使用菜单【8】推送建立关联。"
            return
        }

        $origin = Get-OriginUrl
        if (-not $origin) { throw "本地 Git 仓库没有 origin 远端，请先用菜单【8】建立关联。" }
        if ($origin.TrimEnd("/") -ne $RepositoryUrl.TrimEnd("/")) {
            throw "当前 origin 不等于指定仓库地址；为避免拉错代码，脚本已停止。"
        }
        $dirtyFiles = @(& git -C $ProjectRoot status --porcelain)
        if ($dirtyFiles.Count -gt 0) {
            throw "本地有 $($dirtyFiles.Count) 个未提交改动。请先提交或备份后再拉取，脚本不会覆盖本地文件。"
        }

        Write-Host "  ? 从 GitHub 快进更新当前分支？(y/N): " -NoNewline -ForegroundColor Yellow
        $confirm = Read-Host
        if ($confirm -notmatch "^(y|yes)$") { Write-Warn "已取消拉取。"; return }

        Write-Step "正在获取远端更新..."
        & git -C $ProjectRoot fetch origin
        if ($LASTEXITCODE -ne 0) { throw "获取 GitHub 更新失败。" }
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
    Write-MenuItem "8" "一键创建 npm 包 (dsh-ai-game-server)" "(生成 dist\*.tgz 与独立发布目录)" Green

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
