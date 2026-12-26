param(
    [int]$Port = 3307,
    [string]$DataDir = "C:\Users\I n t e l\Downloads\mysql-data",
    [string]$MySqlBin = "C:\Program Files\MySQL\MySQL Server 8.0\bin"
)

$listening = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($listening) {
    Write-Host "MySQL is already listening on port $Port."
    exit 0
}

$mysqld = Join-Path $MySqlBin "mysqld.exe"
if (-not (Test-Path $mysqld)) {
    Write-Error "mysqld.exe not found at $mysqld"
    exit 1
}
if (-not (Test-Path $DataDir)) {
    Write-Error "MySQL data directory not found at $DataDir"
    exit 1
}

Write-Host "Starting MySQL on port $Port..."
$proc = Start-Process -FilePath $mysqld -ArgumentList "--datadir=$DataDir", "--port=$Port", "--console" -PassThru -WindowStyle Hidden

$ready = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    $listening = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if ($listening) { $ready = $true; break }
}

if (-not $ready) {
    Write-Error "MySQL did not start on port $Port."
    exit 1
}

Write-Host "MySQL is ready on port $Port."
exit 0
