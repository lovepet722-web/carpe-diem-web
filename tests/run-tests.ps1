$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host '=== CARPE DIEM DOG RACING: CORE TESTS ===' -ForegroundColor Cyan
node .\tests\core.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Core tests failed.' }

Write-Host ''
Write-Host '=== CARPE DIEM DOG RACING: STATIC AUDIT ===' -ForegroundColor Cyan
node .\tests\static-audit.mjs
if ($LASTEXITCODE -ne 0) { throw 'Static audit failed.' }

Write-Host ''
Write-Host 'ALL LOCAL TESTS PASSED' -ForegroundColor Green
