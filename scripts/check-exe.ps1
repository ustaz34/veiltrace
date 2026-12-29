# Starts VeilTrace.exe the way a user would and checks it end to end.
$ErrorActionPreference = "Stop"
$exe = Resolve-Path "build/VeilTrace.exe"
$urlFile = Join-Path $env:RUNNER_TEMP "url.txt"
$env:VEILTRACE_URL_FILE = $urlFile

$app = Start-Process $exe -PassThru
for ($i = 0; $i -lt 60 -and -not (Test-Path $urlFile); $i++) { Start-Sleep -Milliseconds 500 }
if (-not (Test-Path $urlFile)) { throw "The program did not start" }
$url = Get-Content $urlFile
Start-Sleep 12

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$area = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$shot = New-Object System.Drawing.Bitmap $area.Width, $area.Height
[System.Drawing.Graphics]::FromImage($shot).CopyFromScreen(0, 0, 0, 0, $shot.Size)
$shot.Save("$PWD/build/window.png")

$windows = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*--app=http://127.0.0.1*" }
if (-not $windows) { throw "No window was opened" }
Write-Host "window: $(($windows | Select-Object -First 1).Name)"
$titles = (Get-Process msedge, chrome -ErrorAction SilentlyContinue).MainWindowTitle | Where-Object { $_ }
Write-Host "title: $titles"
if (-not ($titles -contains "VeilTrace")) { throw "The page did not load in the window" }
$consoles = Get-CimInstance Win32_Process | Where-Object { $_.Name -eq "conhost.exe" -and $_.ParentProcessId -eq $app.Id }
if ($consoles) { throw "A console window was opened" }

$body = '{"sites":"theverge.com\nvox.com\nsqlite.org"}'
$answer = (Invoke-WebRequest "${url}scan" -Method Post -Body $body -UseBasicParsing).Content
if ($answer -is [byte[]]) { $answer = [Text.Encoding]::UTF8.GetString($answer) }
$result = ($answer.Trim() -split "`n")[-1] | ConvertFrom-Json
if ($result.type -ne "result") { throw "The scan failed: $answer" }
Write-Host "clusters: $($result.clusters | ConvertTo-Json -Compress)"
Write-Host "first pair: $($result.pairs[0].pair -join ' + ') = $($result.pairs[0].score)"

$windows | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
if (-not $app.WaitForExit(25000)) { throw "The program kept running after its window was closed" }
Write-Host "closed with exit code $($app.ExitCode)"
