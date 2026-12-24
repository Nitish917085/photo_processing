$ErrorActionPreference = "Stop"

$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $rootDir "backend"
$frontendDir = Join-Path $rootDir "frontend"
$envFile = Join-Path $backendDir ".env"
$backendProcess = $null
$frontendProcess = $null
$launchError = $null

function Stop-ProcessTree {
  param([System.Diagnostics.Process]$Process)

  if ($null -ne $Process -and -not $Process.HasExited) {
    & taskkill.exe /PID $Process.Id /T /F *> $null
  }
}

function Test-LocalEndpoint {
  param([string]$Uri)

  try {
    $null = Invoke-WebRequest -Uri $Uri -UseBasicParsing -TimeoutSec 2
    return $true
  } catch {
    return $false
  }
}

try {
  if (-not (Get-Command node.exe -ErrorAction SilentlyContinue) -or
      -not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw "Node.js 20.9 or newer and npm are required. Install Node.js, then run this launcher again."
  }

  $nodeVersion = [version]((& node.exe -p "process.versions.node").Trim())
  if ($nodeVersion -lt [version]"20.9.0") {
    throw "Node.js 20.9 or newer is required. Detected $nodeVersion."
  }

  if (-not (Test-Path $envFile)) {
    Copy-Item (Join-Path $backendDir ".env.example") $envFile
    Write-Host "Created backend/.env. Add your PostgreSQL connection string."
    Start-Process notepad.exe -ArgumentList "`"$envFile`""
    Read-Host "Save backend/.env, then press Enter to continue"
  }

  $databaseLine = Get-Content $envFile |
    Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } |
    Select-Object -First 1
  $databaseUrl = if ($databaseLine) {
    ($databaseLine -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
  } else {
    ""
  }

  if (-not $databaseUrl.StartsWith("postgresql://", [StringComparison]::OrdinalIgnoreCase) -or
      $databaseUrl -match '\[project-ref\]|\[password\]') {
    Write-Host "backend/.env needs a valid DATABASE_URL from Supabase or another PostgreSQL provider."
    Start-Process notepad.exe -ArgumentList "`"$envFile`""
    Read-Host "Save the connection string, then press Enter to retry"

    $databaseLine = Get-Content $envFile |
      Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } |
      Select-Object -First 1
    $databaseUrl = if ($databaseLine) {
      ($databaseLine -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
    } else {
      ""
    }

    if (-not $databaseUrl.StartsWith("postgresql://", [StringComparison]::OrdinalIgnoreCase) -or
        $databaseUrl -match '\[project-ref\]|\[password\]') {
      throw "The PostgreSQL connection string is still missing. No services were started."
    }
  }

  if (-not (Test-Path (Join-Path $backendDir "node_modules"))) {
    Write-Host "Installing backend dependencies..."
    & npm.cmd --prefix $backendDir install
    if ($LASTEXITCODE -ne 0) { throw "Backend dependency installation failed." }
  }
  if (-not (Test-Path (Join-Path $frontendDir "node_modules"))) {
    Write-Host "Installing frontend dependencies..."
    & npm.cmd --prefix $frontendDir install
    if ($LASTEXITCODE -ne 0) { throw "Frontend dependency installation failed." }
  }

  Write-Host "Starting the backend; it initializes the database schema on startup..."
  $backendCommand = "/c npm --prefix `"$backendDir`" run dev"
  $frontendCommand = "/c npm --prefix `"$frontendDir`" run dev"
  $backendProcess = Start-Process -FilePath $env:ComSpec -ArgumentList $backendCommand -NoNewWindow -PassThru
  $frontendProcess = Start-Process -FilePath $env:ComSpec -ArgumentList $frontendCommand -NoNewWindow -PassThru

  $ready = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    if ((Test-LocalEndpoint "http://localhost:4000/api/health") -and
        (Test-LocalEndpoint "http://localhost:5173/")) {
      $ready = $true
      break
    }
    if ($backendProcess.HasExited -or $frontendProcess.HasExited) { break }
    Start-Sleep -Seconds 1
  }

  if (-not $ready) {
    throw "The frontend or backend did not start. Check the errors above."
  }

  Start-Process "http://localhost:5173"
  Write-Host "Aragon.ai is running at http://localhost:5173. Press Ctrl+C to stop both apps."

  while (-not $backendProcess.HasExited -and -not $frontendProcess.HasExited) {
    Start-Sleep -Seconds 1
  }
  if ($backendProcess.HasExited -or $frontendProcess.HasExited) {
    throw "A development server stopped. Check the errors above."
  }
} catch {
  $launchError = $_.Exception.Message
} finally {
  Stop-ProcessTree $backendProcess
  Stop-ProcessTree $frontendProcess
}

if ($launchError) {
  Write-Host $launchError -ForegroundColor Red
  Read-Host "Press Enter to close"
}
