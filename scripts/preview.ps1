[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('Start', 'Stop')]
    [string] $Action,
    [switch] $NoBrowser
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$port = 3071
$url = "http://localhost:$port/"
$modules = Join-Path $root 'node_modules'
$cli = Join-Path $modules 'next\dist\bin\next'
$worker = Join-Path $modules 'next\dist\server\lib\start-server.js'

# 직접 실행과 npm run dev의 .bin\.. 경로 모두 이 폴더의 Next 개발 서버만 대상으로 한다.
function Get-AdPickupServer {
    $pattern = '(?:^|\s)"?' + [regex]::Escape($modules) +
        '\\(?:\.bin\\+\.\.\\+)?next\\dist\\bin\\next(?:\.js)?"?\s+dev\s+-H\s+127\.0\.0\.1\s+-p\s+' + $port + '(?:\s|$)'
    Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
        Where-Object { $_.CommandLine -and ($_.CommandLine.Replace('/', '\') -match $pattern) }
}

function Stop-AdPickupServer($server) {
    $children = Get-CimInstance Win32_Process -Filter "ParentProcessId=$($server.ProcessId) AND Name='node.exe'" |
        Where-Object { $_.CommandLine -and $_.CommandLine.Replace('/', '\').Contains($worker) }
    Stop-Process -Id $server.ProcessId -ErrorAction Stop
    foreach ($child in $children) {
        $current = Get-CimInstance Win32_Process -Filter "ProcessId=$($child.ProcessId)"
        if ($current -and $current.CreationDate -eq $child.CreationDate) {
            Stop-Process -Id $child.ProcessId -ErrorAction SilentlyContinue
        }
    }
}

function Start-AdPickupServer {
    if (-not (Get-Command node.exe -ErrorAction SilentlyContinue) -or [int]((& node.exe --version).TrimStart('v').Split('.')[0]) -lt 22) {
        throw 'Node.js 22 이상을 설치한 뒤 다시 실행해 주세요.'
    }
    if (-not (Test-Path -LiteralPath $cli)) {
        Write-Host '첫 실행에 필요한 패키지를 설치합니다.'
        & npm.cmd ci --no-audit --no-fund | Out-Host
        if ($LASTEXITCODE -ne 0) { throw '패키지 설치에 실패했습니다. 인터넷 연결과 설치 로그를 확인해 주세요.' }
    }
    $env:NODE_ENV = 'development'
    Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList @(
        ('"' + $cli + '"'), 'dev', '-H', '127.0.0.1', '-p', "$port"
    ) -WorkingDirectory $root -WindowStyle Hidden -PassThru
}

try {
    $gate = New-Object System.Threading.Mutex($false, "Local\AdPickupPreview$port")
    $entered = $gate.WaitOne(0)
    if (-not $entered) { throw '미리보기를 시작하거나 종료하는 중입니다. 잠시 후 다시 실행해 주세요.' }
    $servers = @(Get-AdPickupServer)
    if ($Action -eq 'Stop') {
        foreach ($server in $servers) { Stop-AdPickupServer $server }
        if ($servers.Count) { Write-Host '애드픽업 미리보기를 종료했습니다.' }
        else { Write-Host '실행 중인 애드픽업 미리보기가 없습니다.' }
        exit 0
    }
    if (-not $servers.Count) {
        $ports = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
        if ($ports.Port -contains $port) { throw "다른 프로그램이 $port 번 포트를 사용 중입니다. 해당 프로그램을 종료한 뒤 다시 시도해 주세요." }
        $launched = Start-AdPickupServer
    }
    Write-Host "애드픽업 미리보기를 준비하고 있습니다. $url"
    $deadline = (Get-Date).AddMinutes(3)
    do {
        if ($launched -and $launched.HasExited) { throw '서버가 종료됐습니다. start-dev.bat에서 오류 내용을 확인해 주세요.' }
        try {
            $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 15
            if ($response.StatusCode -eq 200 -and $response.Content.Contains('adpickup-logo.svg')) {
                Write-Host "미리보기 준비 완료  $url"
                if (-not $NoBrowser) { Start-Process -FilePath $url }
                exit 0
            }
        } catch [System.Net.WebException] {
            # 서버 시작 직후에는 아직 연결할 수 없거나 첫 화면을 컴파일하는 중이다.
        }
        Start-Sleep -Milliseconds 800
    } while ((Get-Date) -lt $deadline)
    throw '서버가 제시간에 응답하지 않았습니다. 미리보기 종료 후 start-dev.bat에서 오류를 확인해 주세요.'
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
} finally {
    if ($entered) { $gate.ReleaseMutex() }
    if ($gate) { $gate.Dispose() }
}
