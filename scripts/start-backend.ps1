$env:PORT = "8080"
Set-Location (Join-Path $PSScriptRoot "..\backend")
mvn spring-boot:run
