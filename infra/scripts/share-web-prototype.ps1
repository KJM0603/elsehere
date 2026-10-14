param(
    # 공유할 로컬 주소. 프론트엔드 빌드를 vite preview로 띄운 포트다.
    [int]$Port = 4173
)
<#
웹 프로토타입을 팀원에게 링크로 공유하는 임시 터널(Pinggy, 443 포트 SSH)을 열고,
무료 터널이 60분마다 끊기면 자동으로 다시 연다. 새 링크는 artifacts/share-url.txt에
저장하고 클립보드에 복사한다. 링크 주소는 다시 열 때마다 바뀐다.

먼저 띄워 둘 것(저장소 최상위에서):
  python ai/prototype_server/server.py
  npm --prefix frontend run build
  npm --prefix frontend run preview -- --host 127.0.0.1 --port 4173
멈추려면 Ctrl+C.
#>
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$artifacts = Join-Path $repo 'artifacts'
$urlFile = Join-Path $artifacts 'share-url.txt'
$logFile = Join-Path $artifacts 'share-tunnel.out'
$errorFile = Join-Path $artifacts 'share-tunnel.err'
New-Item -ItemType Directory -Force $artifacts | Out-Null

# Windows 기본 OpenSSH는 터미널 없이 실행하면 Pinggy가 보내는 링크를 출력하지 않아,
# Git for Windows의 ssh가 있으면 그것을 쓴다.
$gitSsh = Join-Path $env:ProgramFiles 'Git\usr\bin\ssh.exe'
$sshExe = if (Test-Path $gitSsh) { $gitSsh } else { (Get-Command ssh).Source }

# PowerShell 파이프로 ssh 출력을 받으면 Windows에서 줄이 넘어오지 않아, 파일로 받아 읽는다.
$sshArgs = @('-p', '443', '-T', '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ServerAliveInterval=30',
    '-o', 'ExitOnForwardFailure=yes', "-R0:127.0.0.1:$Port", 'a.pinggy.io')

while ($true) {
    Write-Host "Opening tunnel to 127.0.0.1:$Port ..."
    $ssh = Start-Process -FilePath $sshExe -ArgumentList $sshArgs -NoNewWindow -PassThru `
        -RedirectStandardOutput $logFile -RedirectStandardError $errorFile
    $published = $false
    while (-not $ssh.HasExited) {
        if (-not $published -and (Test-Path $logFile)) {
            # 무료 터널은 주소를 두 개 주는데, free.pinggy.net 주소가 이 네트워크에서 동작한다.
            $found = Select-String -Path $logFile -Pattern 'https://\S+\.free\.pinggy\.net' |
                Select-Object -First 1
            if ($found) {
                $url = $found.Matches[0].Value
                Set-Content -Path $urlFile -Value $url -Encoding ascii
                try { Set-Clipboard -Value $url } catch { }
                Write-Host ""
                Write-Host "Share link (copied to clipboard): $url" -ForegroundColor Green
                Write-Host "Saved to $urlFile. It expires in about 60 minutes and reopens with a new link."
                $published = $true
            }
        }
        Start-Sleep -Seconds 1
    }
    Write-Host "Tunnel closed. Reopening in 3 seconds... (Ctrl+C to stop)" -ForegroundColor Yellow
    Start-Sleep -Seconds 3
}
