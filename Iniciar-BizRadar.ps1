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
# Serialize launcher invocations; a second click cannot start another server.
$mutex = New-Object System.Threading.Mutex -ArgumentList $false,'Local\BizRadarLauncher5173'
$locked = $false
try {
    try { $locked = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $locked = $true }
    if (-not $locked) { exit 0 }
    if (Test-BizRadar) {
        Start-Process "$base/"
        exit 0
    }
    if (Test-Port) { throw 'El puerto 5173 ya esta ocupado, pero no responde el identificador de BizRadar. Si es una version antigua, deten su terminal con Ctrl+C y abre el acceso otra vez.' }
    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'node_modules\vite'))) {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'No se pudieron instalar las dependencias.' }
    }
    $process = Start-Process -FilePath $env:ComSpec -ArgumentList '/d','/c','Servidor-BizRadar.cmd' -WorkingDirectory $PSScriptRoot -WindowStyle Minimized -PassThru
    $deadline = [DateTime]::UtcNow.AddSeconds(120)
    do {
        if (Test-BizRadar) {
            # Verify that the application itself responds, not just the Vite listener.
            try {
                $page = Invoke-WebRequest -UseBasicParsing -Uri "$base/" -TimeoutSec 20 -MaximumRedirection 0
                if ($page.StatusCode -eq 200) { Start-Process "$base/"; exit 0 }
            } catch {}
        }
        if ($process.HasExited) { throw 'El servidor se cerro antes de responder. Abre PowerShell y ejecuta npm.cmd run dev:local para revisar el error.' }
        Start-Sleep -Milliseconds 750
    } while ([DateTime]::UtcNow -lt $deadline)
    throw 'BizRadar no ha terminado de arrancar. Revisa la ventana minimizada del servidor. No se han borrado tus datos.'
} catch {
    Show-Failure $_.Exception.Message
    exit 1
} finally {
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
