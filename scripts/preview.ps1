param([ValidateSet('start','status','stop')][string]$Action = 'status')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$vite = Join-Path $root 'node_modules\vite\bin\vite.js'
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$line = '"{0}" "{1}" --host 127.0.0.1 --port 5173 --strictPort --clearScreen false' -f $node,$vite
$url = 'http://127.0.0.1:5173/'

function Get-PreviewListener {
    $listeners = @(Get-NetTCPConnection -State Listen | Where-Object LocalPort -eq 5173)
    if (!$listeners.Count) { return }
    if ($listeners.Count -ne 1 -or $listeners[0].LocalAddress -ne '127.0.0.1') {
        throw 'Port 5173 has another listener. No changes made.'
    }
    $owner = $listeners[0].OwningProcess
    $process = Get-Process -Id $owner
    # Keep the process handle open while verifying identity and stopping.
    $null = $process.Handle
    $info = Get-CimInstance Win32_Process -Filter "ProcessId=$owner"
    if ($process.HasExited -or $info.ExecutablePath -ne $node -or $info.CommandLine -cne $line) {
        throw "Port 5173 belongs to an unmanaged process (PID $owner). Leaving it alone."
    }
    return $process
}

$server = Get-PreviewListener
if ($Action -eq 'stop') {
    if ($server) {
        $server.Kill()
        if (!$server.WaitForExit(5000)) { throw 'Stop timed out.' }
    }
    'Preview stopped.'
    return
}
if (!$server) {
    if ($Action -eq 'status') { 'Preview stopped.'; return }
    if (!(Test-Path -LiteralPath $vite)) { throw 'Install dependencies with pnpm install first.' }
    # WMI creates a hidden process outside the calling terminal. CREATE_BREAKAWAY_FROM_JOB.
    $startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{
        ShowWindow = [uint16]0
        CreateFlags = [uint32]0x01000000
    }
    $result = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
        CommandLine = $line
        CurrentDirectory = $root
        ProcessStartupInformation = $startup
    }
    if ($result.ReturnValue) { throw "WMI launch failed ($($result.ReturnValue))." }
    $deadline = (Get-Date).AddSeconds(20)
    do {
        Start-Sleep -Milliseconds 400
        $server = Get-PreviewListener
    } until ($server -or (Get-Date) -gt $deadline)
    if (!$server) { throw 'Vite did not start within 20 seconds. Check pnpm dev output.' }
}
$page = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 5
if ($page.Content -notmatch '/__frostleaf_updates/client\.js\?revision=' -or $page.Content -notmatch 'FROSTLEAF') {
    throw 'Unexpected response from preview.'
}
$updates = Invoke-RestMethod -Uri "${url}__frostleaf_updates/revision" -TimeoutSec 5
if (!$updates.revision) { throw 'Preview revision unavailable.' }
"Preview running (PID $($server.Id)) $($url)dev-links.html"
