<#
  ZHF Hub - apply a schema change to the Supabase production database (npm run db:deploy:
  prisma db push + the Data API lockdown). Use it before deploying a version that adds tables or
  columns. Additive changes only touch structure, never existing data.

  The database password is typed by YOU at the prompt (hidden) and only kept in memory for the
  duration of this script. Stop the local dev server first (Windows locks Prisma's engine file).

  Usage (from the zhf-hub folder):
    powershell -ExecutionPolicy Bypass -File scripts\supabase-db-deploy.ps1 `
      -ProjectRef <ref> -PoolerHost aws-1-us-west-1.pooler.supabase.com
#>
param(
  [Parameter(Mandatory = $true)][string]$ProjectRef,
  [Parameter(Mandatory = $true)][string]$PoolerHost
)
$ErrorActionPreference = "Stop"
$appDir = Split-Path -Parent $PSScriptRoot
Set-Location $appDir

Write-Host ""
Write-Host "ZHF Hub - database update (schema)" -ForegroundColor Cyan
Write-Host "Project: $ProjectRef   Host: $PoolerHost"
Write-Host ""
$secure = Read-Host "Paste the Supabase DATABASE password (input is hidden)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  if (-not $plain) { throw "No password entered." }
  $pw = [uri]::EscapeDataString($plain)
  $env:DATABASE_URL = "postgresql://postgres.$($ProjectRef):$pw@$($PoolerHost):5432/postgres?schema=zhf"

  # Tools print notices on stderr; in Windows PowerShell 5.1 only the exit code decides.
  $ErrorActionPreference = "Continue"
  & npm.cmd run db:deploy 2>&1 | ForEach-Object { Write-Host (("$_" -replace [regex]::Escape($plain), "<password>") -replace [regex]::Escape($pw), "<password>") }
  $ErrorActionPreference = "Stop"
  if ($LASTEXITCODE -ne 0) { throw "The database update stopped - see the messages above." }
  Write-Host "`nDatabase updated. Run 'npm run dev' as usual afterwards - it switches back to the local database." -ForegroundColor Green
}
catch {
  Write-Host "`n$($_.Exception.Message)" -ForegroundColor Red
}
finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  Remove-Variable plain, pw -ErrorAction SilentlyContinue
  Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
}
