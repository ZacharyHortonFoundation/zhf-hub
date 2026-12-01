<#
  ZHF Hub - make the shared secret that links ZHF Hub and the Drive dashboard ("Impact Hub").

  Generates one random secret and puts it on the clipboard twice, one step at a time, so it is never
  shown on screen:
    1) DRIVE_SSO_SECRET=...       -> paste into Vercel (zhf-hub project -> Settings -> Environment Variables)
    2) IMPACT_HUB_SSO_SECRET=...  -> paste into the Drive server's .env file (next to docker-compose.yml)

  Usage (from the zhf-hub folder):
    powershell -ExecutionPolicy Bypass -File scripts\impact-hub-secret.ps1
#>
$ErrorActionPreference = "Stop"

$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secret = ([Convert]::ToBase64String($bytes)).TrimEnd("=").Replace("+", "-").Replace("/", "_")

try {
  Write-Host ""
  Write-Host "ZHF Hub - Impact Hub shared secret" -ForegroundColor Cyan
  Set-Clipboard -Value "DRIVE_SSO_SECRET=$secret"
  Write-Host "Step 1: copied DRIVE_SSO_SECRET (value not shown)." -ForegroundColor Green
  Write-Host "        Paste it into Vercel -> zhf-hub -> Settings -> Environment Variables, then save."
  Read-Host "Press Enter when it is pasted" | Out-Null

  Set-Clipboard -Value "IMPACT_HUB_SSO_SECRET=$secret"
  Write-Host "Step 2: copied IMPACT_HUB_SSO_SECRET (same value, not shown)." -ForegroundColor Green
  Write-Host "        Paste it as a new line in the Drive server's .env file (next to docker-compose.yml)."
  Read-Host "Press Enter when it is pasted" | Out-Null

  Set-Clipboard -Value " "
  Write-Host "Clipboard cleared. Done." -ForegroundColor Green
}
finally {
  Remove-Variable secret, bytes -ErrorAction SilentlyContinue
}
