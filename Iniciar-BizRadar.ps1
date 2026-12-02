param([switch]$CheckStopped, [switch]$Shortcuts)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$base = 'http://127.0.0.1:5173'
function Test-Port {
    $tcp = New-Object System.Net.Sockets.TcpClient
    try {
        $task = $tcp.ConnectAsync('127.0.0.1',5173)
        return ($task.Wait(500) -and $tcp.Connected)
    } catch { return $false }
    finally { $tcp.Dispose() }
}
function Test-BizRadar {
    try {
        $r = Invoke-WebRequest -UseBasicParsing -Uri "$base/__bizradar_health" -TimeoutSec 3 -MaximumRedirection 0
        return ($r.StatusCode -eq 200 -and $r.Content.Trim() -eq 'BIZRADAR_LOCAL_READY_V1')
    } catch { return $false }
}
function Show-Failure([string]$message) {
    Write-Host $message -ForegroundColor Red
    try {
        Add-Type -AssemblyName System.Windows.Forms
        [void][System.Windows.Forms.MessageBox]::Show($message,'BizRadar',[System.Windows.Forms.MessageBoxButtons]::OK,[System.Windows.Forms.MessageBoxIcon]::Error)
    } catch {}
}
function Start-LocalOllamaIfAvailable {
    try {
        $null = Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/tags' -TimeoutSec 2 -MaximumRedirection 0
        return
    } catch {}
    $exe = Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe'
    if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) { return }
    $previousHost = $env:OLLAMA_HOST
    try {
        $env:OLLAMA_HOST = '127.0.0.1:11434'
        Start-Process -FilePath $exe -ArgumentList 'serve' -WindowStyle Hidden
    } catch { Write-Warning 'Abre Ollama desde Inicio para usar la oficina.' }
    finally { $env:OLLAMA_HOST = $previousHost }
}
if ($CheckStopped) {
    if (Test-Port) {
        Write-Host 'BizRadar u otro servidor utiliza el puerto 5173. Deten el servidor desde su ventana con Ctrl+C y vuelve a actualizar.' -ForegroundColor Yellow
        exit 1
    }
    exit 0
}
if ($Shortcuts) {
    try {
        Add-Type -AssemblyName System.Drawing
        $dir = Join-Path $env:LOCALAPPDATA 'BizRadar'
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
        $iconPath = Join-Path $dir 'BizRadar.ico'
        $bmp = New-Object System.Drawing.Bitmap -ArgumentList 32,32
        $graphics = [System.Drawing.Graphics]::FromImage($bmp)
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $graphics.Clear([System.Drawing.Color]::FromArgb(11,31,51))
        $pen = New-Object System.Drawing.Pen -ArgumentList ([System.Drawing.Color]::FromArgb(45,212,191)),2
        $graphics.DrawEllipse($pen,4,4,24,24)
        $graphics.DrawEllipse($pen,10,10,12,12)
        $graphics.DrawLine($pen,16,16,24,8)
        $brush = New-Object System.Drawing.SolidBrush -ArgumentList ([System.Drawing.Color]::FromArgb(45,212,191))
        $graphics.FillEllipse($brush,14,14,4,4)
        $handle = $bmp.GetHicon()
        $ico = [System.Drawing.Icon]::FromHandle($handle)
        $stream = [System.IO.File]::Create($iconPath)
        try { $ico.Save($stream) } finally { $stream.Dispose(); $ico.Dispose(); $brush.Dispose(); $pen.Dispose(); $graphics.Dispose(); $bmp.Dispose() }
        $desktop = [Environment]::GetFolderPath('Desktop')
        $shell = New-Object -ComObject WScript.Shell
        foreach ($entry in @(@{File='Abrir-BizRadar.cmd';Name='BizRadar'},@{File='Actualizar-BizRadar.cmd';Name='Actualizar BizRadar'})) {
            $target = Join-Path $PSScriptRoot $entry.File
            $existing = @(Get-ChildItem -LiteralPath $desktop -Filter '*.lnk' -File | Where-Object { $shell.CreateShortcut($_.FullName).TargetPath -eq $target })
            if ($existing.Count -eq 0) {
                $newPath = Join-Path $desktop ($entry.Name+'.lnk')
                if (Test-Path -LiteralPath $newPath) { $newPath = Join-Path $desktop ($entry.Name+' local.lnk') }
                if (Test-Path -LiteralPath $newPath) { throw "Ya existe otro acceso: $newPath" }
                $link = $shell.CreateShortcut($newPath)
                $link.TargetPath = $target
                $link.WorkingDirectory = $PSScriptRoot
                $link.IconLocation = "$iconPath,0"
                $link.WindowStyle = 7
                $link.Save()
            } else {
                foreach ($item in $existing) {
                    $link = $shell.CreateShortcut($item.FullName)
                    $link.IconLocation = "$iconPath,0"
                    $link.WindowStyle = 7
                    $link.Save()
                }
            }
        }
        Add-Type -AssemblyName System.Windows.Forms
        [void][System.Windows.Forms.MessageBox]::Show('Accesos directos actualizados en el escritorio.','BizRadar')
        exit 0
    } catch { Show-Failure $_.Exception.Message; exit 1 }
}
# Launch an isolated browser window and own only the server started by this script.
function Find-AppBrowser {
    $roots = @(${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA) | Where-Object { $_ }
    foreach ($relative in @('Microsoft\Edge\Application\msedge.exe','Google\Chrome\Application\chrome.exe')) {
        foreach ($root in $roots) {
            $candidate = Join-Path $root $relative
            if (Test-Path -LiteralPath $candidate -PathType Leaf) { return $candidate }
        }
    }
    throw 'No se encontro Microsoft Edge ni Google Chrome. Abre BizRadar manualmente con npm.cmd run dev:local.'
}
function Open-AppBrowser {
    $exe = Find-AppBrowser
    $folder = Join-Path $env:LOCALAPPDATA 'BizRadar\BrowserProfile'
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    # A separate profile ensures the browser process is not shared with personal tabs.
    $args = @("--user-data-dir=`"$folder`"","--app=$base/","--disable-background-mode","--no-first-run","--no-default-browser-check")
    Start-Process -FilePath $exe -ArgumentList $args -PassThru
}
$mutex = New-Object System.Threading.Mutex -ArgumentList $false,'Local\BizRadarLauncher5173'
$locked = $false
$ownedServer = $null
$browser = $null
try {
    try { $locked = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $locked = $true }
    if (-not $locked) { exit 0 }
    Start-LocalOllamaIfAvailable
    if (Test-BizRadar) {
        # A manually started server is not owned here; do not terminate it.
        Start-Process "$base/"
        exit 0
    }
    if (Test-Port) { throw 'El puerto 5173 esta ocupado por otro proceso. Deten la version anterior desde su terminal con Ctrl+C.' }
    [void](Find-AppBrowser)
    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'node_modules\vite'))) {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'No se pudieron instalar las dependencias.' }
    }
    $node = (Get-Command node.exe -ErrorAction Stop).Source
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = $node
    $info.Arguments = 'scripts/run-local.mjs'
    $info.WorkingDirectory = $PSScriptRoot
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $true
    $ownedServer = [System.Diagnostics.Process]::Start($info)
    $deadline = [DateTime]::UtcNow.AddSeconds(120)
    do {
        if ($ownedServer.HasExited) { throw 'El servidor se cerro antes de responder. Prueba npm.cmd run dev:local desde PowerShell para ver el error.' }
        if (Test-BizRadar) {
            try {
                $page = Invoke-WebRequest -UseBasicParsing -Uri "$base/" -TimeoutSec 15 -MaximumRedirection 0
                if ($page.StatusCode -eq 200) { break }
            } catch {}
        }
        Start-Sleep -Milliseconds 750
    } while ([DateTime]::UtcNow -lt $deadline)
    if ([DateTime]::UtcNow -ge $deadline) { throw 'BizRadar no termino de arrancar. No se han borrado los datos.' }
    $browser = Open-AppBrowser
    # Wait for the dedicated browser process. A browser that remains in the
    # background is also considered closed after its visible window disappears.
    $seenWindow = $false
    $missingSince = $null
    while (-not $browser.HasExited) {
        if ($ownedServer.HasExited) { throw 'El servidor de BizRadar se cerro inesperadamente.' }
        $browser.Refresh()
        if ($browser.MainWindowHandle -ne [IntPtr]::Zero) {
            $seenWindow = $true
            $missingSince = $null
        } elseif ($seenWindow) {
            if ($null -eq $missingSince) { $missingSince = [DateTime]::UtcNow }
            if (([DateTime]::UtcNow - $missingSince).TotalSeconds -ge 12) { break }
        }
        Start-Sleep -Seconds 1
    }
} catch {
    Show-Failure $_.Exception.Message
    exit 1
} finally {
    if ($null -ne $browser) { $browser.Dispose() }
    if ($null -ne $ownedServer) {
        try {
            if (-not $ownedServer.HasExited) {
                $ownedServer.StandardInput.WriteLine('stop')
                $ownedServer.StandardInput.Close()
                if (-not $ownedServer.WaitForExit(30000)) {
                    Show-Failure 'El servidor esta tardando en cerrarse. No se ha forzado el cierre para proteger los datos.'
                }
            }
        } catch { Write-Host $_.Exception.Message }
        $ownedServer.Dispose()
    }
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
