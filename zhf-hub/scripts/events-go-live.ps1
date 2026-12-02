<#
  ZHF Hub - events go-live on Supabase (team-calendar events, all-day events, event website links,
  plus the website / Drive event import and the clean-up of AHA text and images).

  1) Adds the new event columns to the production database (npm run db:deploy - additive only).
  2) Waits while the new ZHF Hub version is deployed (it needs those columns).
  3) Dry run of the import plan, then applies it after you type YES (scripts/import-events.ts).

  The database password is typed by YOU at the prompt (hidden) and only kept in memory for the
  duration of this script. Stop the local dev server first (Windows locks Prisma's engine file).

  Usage (from the zhf-hub folder):
    powershell -ExecutionPolicy Bypass -File scripts\events-go-live.ps1 `
      -ProjectRef <ref> -PoolerHost aws-1-us-west-1.pooler.supabase.com -Plan ..\docs\private\events-import-plan-2026-12-02.json
#>
param(
  [Parameter(Mandatory = $true)][string]$ProjectRef,
  [Parameter(Mandatory = $true)][string]$PoolerHost,
  [Parameter(Mandatory = $true)][string]$Plan
)
$ErrorActionPreference = "Stop"
$appDir = Split-Path -Parent $PSScriptRoot
Set-Location $appDir

Write-Host ""
Write-Host "ZHF Hub - events go-live" -ForegroundColor Cyan
Write-Host "Project: $ProjectRef   Host: $PoolerHost   Plan: $Plan"
if (-not (Test-Path $Plan)) { Write-Host "Import plan not found: $Plan" -ForegroundColor Red; exit 1 }
$planPath = (Resolve-Path $Plan).Path
Write-Host ""
$secure = Read-Host "Paste the Supabase DATABASE password (input is hidden)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)

function Invoke-Masked([string]$label, [scriptblock]$cmd) {
  Write-Host "`n== $label" -ForegroundColor Cyan
  # Tools print notices on stderr; in Windows PowerShell 5.1 that must not count as a failure -
  # only the exit code decides.
  $saved = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    & $cmd 2>&1 | ForEach-Object { Write-Host (("$_" -replace [regex]::Escape($plain), "<password>") -replace [regex]::Escape($pw), "<password>") }
  }
  finally { $ErrorActionPreference = $saved }
  if ($LASTEXITCODE -ne 0) { throw "$label stopped - see the messages above." }
}

try {
  $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  if (-not $plain) { throw "No password entered." }
  $pw = [uri]::EscapeDataString($plain)
  $env:DATABASE_URL = "postgresql://postgres.$($ProjectRef):$pw@$($PoolerHost):5432/postgres?schema=zhf"

  Invoke-Masked "Step 1 of 3: add the new event columns (additive, no data changes)" { npm.cmd run db:deploy }
  Write-Host "`nStep 1 done." -ForegroundColor Green

  Write-Host "`nStep 2 of 3: the new ZHF Hub version must be live before the import." -ForegroundColor Yellow
  Read-Host "Press Enter once you've been told the new version is live" | Out-Null

  Invoke-Masked "Step 3 of 3: preview of the import (nothing written yet)" { npx.cmd tsx scripts/import-events.ts $planPath }
  $answer = Read-Host "`nType YES to apply these changes to the live database"
  if ($answer -ne "YES") { Write-Host "Not applied. Nothing was changed by the import." -ForegroundColor Yellow; return }
  Invoke-Masked "Applying the import" { npx.cmd tsx scripts/import-events.ts $planPath --commit }
  Write-Host "`nFinished. Run 'npm run dev' as usual afterwards - it switches back to the local database." -ForegroundColor Green
}
catch {
  Write-Host "`n$($_.Exception.Message)" -ForegroundColor Red
}
finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  Remove-Variable plain, pw -ErrorAction SilentlyContinue
  Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
}
