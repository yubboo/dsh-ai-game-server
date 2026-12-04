[CmdletBinding()]
param(
    [ValidateSet("Menu", "Services")]
    [string]$Mode = "Menu",

    [int]$ControlPort = 0,
    [int]$UiPort = 0,

    [switch]$DependenciesReady,

    [ValidateSet("Browser", "Desktop")]
    [string]$LaunchKind = "Browser"
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$RepositoryUrl = "https://github.com/yubboo/dsh-ai-game-server.git"
Set-Location -LiteralPath $ProjectRoot

function Write-Header {
    Clear-Host
    Write-Host "====================================================" -ForegroundColor Cyan
    Write-Host "              AI 游戏服务器开发工具" -ForegroundColor Cyan
    Write-Host "====================================================" -ForegroundColor Cyan
    Write-Host "项目目录：$ProjectRoot"
    Write-Host ""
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
        throw "当前 Node.js 为 $nodeText；项目需要 24.9 或更新版本。脚本不会自动安装全局软件。"
    }

    $pnpmText = (& pnpm --version | Select-Object -First 1).Trim()
    if ($pnpmText -notmatch "^11\.") {
        throw "当前 pnpm 为 $pnpmText；项目需要 pnpm 11。脚本不会自动安装全局软件。"
    }

    Write-Host "Node.js $nodeText · pnpm $pnpmText" -ForegroundColor DarkGray
}

function Install-Dependencies {
    Assert-Toolchain
    if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot "pnpm-lock.yaml"))) {
        throw "找不到 pnpm-lock.yaml，无法按锁定版本安装依赖。"
    }

    Write-Host "检查并补齐依赖；pnpm 会复用已有内容，只获取缺失的依赖。" -ForegroundColor Yellow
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
    Write-Host "依赖检查完成。" -ForegroundColor Green
}

function Test-LocalPortAvailable {
    param([Parameter(Mandatory = $true)][int]$Port)

    $listener = $null
    try {
        $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
        $listener.Start()
        return $true
    }
    catch {
        return $false
    }
    finally {
        if ($null -ne $listener) { $listener.Stop() }
    }
}

function Get-AvailableLocalPort {
    param([Parameter(Mandatory = $true)][int]$PreferredPort)

    if (Test-LocalPortAvailable -Port $PreferredPort) { return $PreferredPort }

    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
    try {
        $listener.Start()
        return ([System.Net.IPEndPoint]$listener.LocalEndpoint).Port
    }
    finally {
        $listener.Stop()
    }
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

function Wait-ForService {
    param(
        [Parameter(Mandatory = $true)][int]$Port,
        [Parameter(Mandatory = $true)][string]$Path
    )

    $url = "http://127.0.0.1:$Port$Path"
    for ($attempt = 0; $attempt -lt 45; $attempt++) {
        try {
            $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2
            if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) { return $true }
        }
        catch { }
        Start-Sleep -Seconds 1
    }
    return $false
}

function Start-Platform {
    param([ValidateSet("Browser", "Desktop")][string]$WindowMode)

    Install-Dependencies
    $selectedControlPort = Get-AvailableLocalPort -PreferredPort 4310
    $selectedUiPort = Get-AvailableLocalPort -PreferredPort 5173
    if ($selectedControlPort -ne 4310) {
        Write-Host "端口 4310 已占用，控制中心改用 $selectedControlPort。" -ForegroundColor Yellow
    }
    if ($selectedUiPort -ne 5173) {
        Write-Host "端口 5173 已占用，管理界面改用 $selectedUiPort。" -ForegroundColor Yellow
    }

    $powershell = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
    if (-not (Test-Path -LiteralPath $powershell)) { $powershell = (Get-Command powershell.exe).Source }
    $quotedScript = '"{0}"' -f $PSCommandPath
    $arguments = @(
        "-NoLogo", "-NoExit", "-ExecutionPolicy", "Bypass", "-File", $quotedScript,
        "-Mode", "Services", "-ControlPort", "$selectedControlPort", "-UiPort", "$selectedUiPort",
        "-DependenciesReady"
    ) -join " "

    $serviceWindow = Start-Process -FilePath $powershell -ArgumentList $arguments -WorkingDirectory $ProjectRoot -PassThru -WindowStyle Normal
    Write-Host "已打开服务窗口，正在等待控制中心和界面就绪……" -ForegroundColor Yellow

    $apiReady = Wait-ForService -Port $selectedControlPort -Path "/api/health"
    $uiReady = Wait-ForService -Port $selectedUiPort -Path "/"
    if (-not $apiReady -or -not $uiReady) {
        if ($serviceWindow.HasExited) {
            throw "服务进程已退出。请查看新打开的服务窗口中的错误信息。"
        }
        throw "等待服务超时。服务窗口仍保持打开，请查看其中的错误信息。"
    }

    $url = "http://127.0.0.1:$selectedUiPort/"
    if ($WindowMode -eq "Desktop") {
        $edge = Find-EdgePath
        if ($edge) {
            Start-Process -FilePath $edge -ArgumentList @("--app=$url", "--no-first-run")
            Write-Host "已用 Edge 应用窗口打开控制界面。" -ForegroundColor Green
        }
        else {
            Write-Host "没有找到 Edge；改用系统默认浏览器打开当前界面。" -ForegroundColor Yellow
            Start-Process -FilePath $url
        }
        Write-Host "说明：当前是浏览器应用窗口，独立安装版桌面壳尚未集成。" -ForegroundColor DarkGray
    }
    else {
        Start-Process -FilePath $url
        Write-Host "控制界面已在默认浏览器打开。" -ForegroundColor Green
    }

    Write-Host "控制中心：http://127.0.0.1:$selectedControlPort" -ForegroundColor Cyan
    Write-Host "停止服务：在新打开的服务窗口按 Ctrl+C。"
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
    Write-Host "目标仓库：$RepositoryUrl"
    Write-Host "脚本只会提交本项目中未被 .gitignore 排除的文件，不会强制覆盖远端。"
    $confirm = Read-Host "继续准备本地提交并推送吗？输入 y 确认"
    if ($confirm -notmatch "^(y|yes)$") { Write-Host "已取消推送。"; return }

    Ensure-GitRepository
    & git -C $ProjectRoot add --all
    if ($LASTEXITCODE -ne 0) { throw "暂存项目文件失败。" }

    $stagedFiles = @(& git -C $ProjectRoot diff --cached --name-only)
    if ($stagedFiles.Count -gt 0) {
        Write-Host "待提交文件：$($stagedFiles.Count) 个。"
        $name = (& git -C $ProjectRoot config user.name 2>$null | Select-Object -First 1)
        $email = (& git -C $ProjectRoot config user.email 2>$null | Select-Object -First 1)
        if (-not $name -or -not $email) {
            throw "Git 尚未设置提交者姓名或邮箱。请先运行 git config user.name 和 git config user.email，再重新选择推送。"
        }
        $message = Read-Host "提交说明（直接回车使用：初始化 AI 游戏服务器工程）"
        if ([string]::IsNullOrWhiteSpace($message)) { $message = "初始化 AI 游戏服务器工程" }
        & git -C $ProjectRoot commit -m $message
        if ($LASTEXITCODE -ne 0) { throw "本地提交失败；请检查 Git 输出。" }
    }
    else {
        Write-Host "没有新的文件需要提交，将尝试推送已有提交。" -ForegroundColor DarkGray
    }

    $branch = (& git -C $ProjectRoot branch --show-current | Select-Object -First 1).Trim()
    if ($branch -ne "main") {
        & git -C $ProjectRoot branch -M main
        if ($LASTEXITCODE -ne 0) { throw "无法将当前分支整理为 main。" }
    }
    & git -C $ProjectRoot push -u origin main
    if ($LASTEXITCODE -ne 0) {
        throw "推送失败。脚本没有使用强制推送；请先检查 GitHub 登录状态和远端变更。"
    }
    Write-Host "推送完成：$RepositoryUrl" -ForegroundColor Green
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
        Write-Host "当前工程还没有 Git 关联。为保护本地源码，不能直接把远端内容拉进来。" -ForegroundColor Yellow
        Write-Host "这个 GitHub 仓库目前为空；先用菜单 4 推送建立关联，之后即可用菜单 5 更新。"
        return
    }

    $origin = Get-OriginUrl
    if (-not $origin) { throw "本地 Git 仓库没有 origin 远端，请先用菜单 4 建立关联。" }
    if ($origin.TrimEnd("/") -ne $RepositoryUrl.TrimEnd("/")) {
        throw "当前 origin 不等于指定仓库地址；为避免拉错代码，脚本已停止。"
    }
    $dirtyFiles = @(& git -C $ProjectRoot status --porcelain)
    if ($dirtyFiles.Count -gt 0) {
        throw "本地有未提交改动。请先提交或备份改动，再执行拉取；脚本不会自动覆盖或暂存它们。"
    }

    $confirm = Read-Host "将从指定 GitHub 仓库快进更新当前分支。输入 y 确认"
    if ($confirm -notmatch "^(y|yes)$") { Write-Host "已取消拉取。"; return }

    & git -C $ProjectRoot fetch origin
    if ($LASTEXITCODE -ne 0) { throw "获取 GitHub 更新失败。" }
    $headLines = @(& git -C $ProjectRoot ls-remote --symref origin HEAD)
    if ($LASTEXITCODE -ne 0) { throw "读取 GitHub 默认分支失败。" }
    $headLine = $headLines | Where-Object { $_ -match "^ref: refs/heads/([^\s]+)\s+HEAD$" } | Select-Object -First 1
    if (-not $headLine) {
        Write-Host "GitHub 仓库目前没有任何提交，暂无源码可拉取。请先用菜单 4 推送本地工程。" -ForegroundColor Yellow
        return
    }
    $remoteBranch = [regex]::Match($headLine, "^ref: refs/heads/([^\s]+)\s+HEAD$").Groups[1].Value
    $currentBranch = (& git -C $ProjectRoot branch --show-current | Select-Object -First 1).Trim()
    if ($currentBranch -ne $remoteBranch) {
        throw "当前分支是 $currentBranch，GitHub 默认分支是 $remoteBranch。请先手动切换分支；脚本不会替换当前分支。"
    }

    & git -C $ProjectRoot pull --ff-only origin $remoteBranch
    if ($LASTEXITCODE -ne 0) { throw "拉取没有快进完成；本地提交与远端有分叉，脚本没有覆盖任何内容。" }
    Write-Host "GitHub 最新源码已拉取。" -ForegroundColor Green
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
}

function Wait-ForContinue {
    [void](Read-Host "按回车返回菜单")
}

if ($Mode -eq "Services") {
    try {
        if (-not $DependenciesReady) { Install-Dependencies }
        if ($ControlPort -lt 1 -or $UiPort -lt 1) { throw "服务端口参数无效。" }
        $env:CONTROL_PORT = "$ControlPort"
        $env:CONTROL_URL = "ws://127.0.0.1:$ControlPort/daemon"
        $env:AI_GAME_SERVER_UI_PORT = "$UiPort"
        Write-Host "控制中心 API：http://127.0.0.1:$ControlPort"
        Write-Host "管理界面：http://127.0.0.1:$UiPort"
        Write-Host "按 Ctrl+C 停止所有开发服务。"
        $previousPreference = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            & pnpm dev
            $devExitCode = $LASTEXITCODE
        }
        finally {
            $ErrorActionPreference = $previousPreference
        }
        if ($devExitCode -ne 0) { throw "开发服务退出代码：$devExitCode" }
    }
    catch {
        Write-Host "启动失败：$($_.Exception.Message)" -ForegroundColor Red
        [void](Read-Host "按回车关闭窗口")
        exit 1
    }
    exit 0
}

while ($true) {
    Write-Header
    Write-Host "1. 一键安装 / 补齐依赖"
    Write-Host "2. 安装缺失依赖并启动开发版（打开浏览器）"
    Write-Host "3. 启动桌面窗口（Edge 应用模式）"
    Write-Host "4. 一键提交并推送 GitHub"
    Write-Host "5. 拉取 GitHub 最新源码（仅快进，不覆盖本地改动）"
    Write-Host "0. 退出"
    Write-Host ""
    Write-Host "桌面窗口目前使用 Edge 应用模式；独立安装版桌面客户端尚未集成。" -ForegroundColor DarkGray

    $choice = Read-Host "请选择 0-5"
    try {
        switch ($choice) {
            "1" { Install-Dependencies; Wait-ForContinue }
            "2" { Start-Platform -WindowMode Browser; Wait-ForContinue }
            "3" { Start-Platform -WindowMode Desktop; Wait-ForContinue }
            "4" { Push-ToGitHub; Wait-ForContinue }
            "5" { Pull-FromGitHub; Wait-ForContinue }
            "0" { return }
            default { Write-Host "请输入 0 到 5。" -ForegroundColor Yellow; Wait-ForContinue }
        }
    }
    catch {
        Write-Host "操作失败：$($_.Exception.Message)" -ForegroundColor Red
        Wait-ForContinue
    }
}
