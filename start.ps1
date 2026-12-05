param(
    [switch]$NoBrowser,
    [switch]$StopOnly
)

$ErrorActionPreference = 'Stop'
try {
    [Console]::InputEncoding = [System.Text.Encoding]::UTF8
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
} catch {}

$ProjectName = 'ags-distill'
$ProjectDir = $PSScriptRoot
. (Join-Path (Split-Path -Parent $ProjectDir) '.araclar\launcher-common.ps1')

function Stop-DesktopInstance {
    $pidFile = Get-LauncherPidPath -ProjectName $ProjectName -Port 0
    if (-not (Test-Path -LiteralPath $pidFile)) { return }
    $raw = (Get-Content -LiteralPath $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
    if ($raw -and $raw.EndsWith("|$ProjectDir", [StringComparison]::OrdinalIgnoreCase)) {
        $parts = $raw.Trim().Split('|')
        $targetPid = 0
        [long]$expectedTicks = 0
        if ([int]::TryParse($parts[0], [ref]$targetPid) -and $targetPid -gt 4 -and $targetPid -ne $PID) {
            if ($parts.Length -gt 1) { [void][long]::TryParse($parts[1], [ref]$expectedTicks) }
            $proc = Get-Process -Id $targetPid -ErrorAction SilentlyContinue
            if ($proc -and $proc.ProcessName -match '^(electron|cmd|powershell|pwsh)$') {
                $matchesStart = $false
                if ($expectedTicks -gt 0) {
                    try { $matchesStart = ($proc.StartTime.ToFileTimeUtc() -eq $expectedTicks) } catch { $matchesStart = $false }
                }
                if ($matchesStart) {
                    Write-Host "  [Temizlik] Onceki $ProjectName penceresi kapatiliyor (PID: $targetPid)..." -ForegroundColor Yellow
                    Stop-ProcessTreeSafe -TargetPid $targetPid
                }
            }
        }
    }
    Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
}

try {
    Write-Host "=== $ProjectName ===" -ForegroundColor Cyan

    Stop-DesktopInstance
    if ($StopOnly) {
        Write-Host "[OK] $ProjectName durduruldu." -ForegroundColor Green
        exit 0
    }

    $npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (-not (Test-Path -LiteralPath (Join-Path $ProjectDir 'node_modules'))) {
        if (-not $npmCmd) { throw "node_modules eksik ancak npm.cmd bulunamadi." }
        Write-Host "[Kurulum] node_modules eksik; npm install calistiriliyor..." -ForegroundColor Yellow
        Push-Location $ProjectDir
        try {
            & $npmCmd.Source install
            if ($LASTEXITCODE -ne 0) { throw "npm install basarisiz oldu (Cikis kodu: $LASTEXITCODE)." }
        } finally { Pop-Location }
    }

    $distMain = Join-Path $ProjectDir 'dist-electron\main.cjs'
    $distHtml = Join-Path $ProjectDir 'dist\index.html'
    if (-not (Test-Path -LiteralPath $distMain) -or -not (Test-Path -LiteralPath $distHtml)) {
        if (-not $npmCmd) { throw "Derleme ciktilari eksik ancak npm.cmd bulunamadi." }
        Write-Host "[Derleme] dist / dist-electron hazirlaniyor (npm run build)..." -ForegroundColor Cyan
        Push-Location $ProjectDir
        try {
            & $npmCmd.Source run build
            if ($LASTEXITCODE -ne 0) { throw "npm run build basarisiz oldu (Cikis kodu: $LASTEXITCODE)." }
        } finally { Pop-Location }
    }

    $electronExe = Join-Path $ProjectDir 'node_modules\electron\dist\electron.exe'
    if (-not (Test-Path -LiteralPath $electronExe)) {
        throw "Electron calistirilabilir dosyasi bulunamadi: $electronExe"
    }

    $logFile = Get-LauncherLogPath -ProjectName $ProjectName -Port 0
    $cmdLine = "cd . & `"$electronExe`" . > `"$logFile`" 2>&1"
    $proc = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', $cmdLine) -WorkingDirectory $ProjectDir -WindowStyle Hidden -PassThru
    $pidFile = Get-LauncherPidPath -ProjectName $ProjectName -Port 0
    $startTicks = try { $proc.StartTime.ToFileTimeUtc() } catch { 0 }
    Set-Content -LiteralPath $pidFile -Value ("{0}|{1}|{2}" -f $proc.Id, $startTicks, $ProjectDir) -Encoding UTF8
    Write-Host "[Baslatildi] $ProjectName (Masaustu Uygulamasi, PID: $($proc.Id))" -ForegroundColor Green
    exit 0
} catch {
    Write-Host "[HATA] $($_.Exception.Message)" -ForegroundColor Red
    if (-not $NoBrowser -and [Environment]::UserInteractive -and -not [Console]::IsInputRedirected) {
        try { $null = Read-Host 'Cikmak icin Enter tusuna basin' } catch {}
    }
    exit 1
}
