# Manual ADB for Arabic Parliament mobile (Windows)
# Usage examples at bottom of file.

param(
    [string]$PhoneIp = '192.168.1.102',
    [string]$PairPort = '',
    [string]$PairCode = '',
    [string]$ConnectPort = '',
    [switch]$UsbOnly
)

$ErrorActionPreference = 'Continue'
$adb = (Get-Command adb -ErrorAction SilentlyContinue).Source
if (-not $adb) {
    Write-Host 'adb not found. Install: winget install Google.PlatformTools' -ForegroundColor Red
    exit 1
}

Write-Host "`n=== PC addresses ===" -ForegroundColor Cyan
Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
    ForEach-Object { Write-Host "  $($_.IPAddress)  ($($_.InterfaceAlias))" }

Write-Host "`n=== Ping phone ($PhoneIp) ===" -ForegroundColor Cyan
$ping = Test-Connection -ComputerName $PhoneIp -Count 2 -Quiet -ErrorAction SilentlyContinue
if (-not $ping) {
    Write-Host "FAIL: PC cannot reach $PhoneIp on Wi-Fi." -ForegroundColor Red
    Write-Host @"

Wireless adb will NOT work until ping succeeds.

Do this manually:
  1. Phone: Wi-Fi same network as PC (not guest). Note IP in Wi-Fi details.
  2. Router: disable AP / client isolation.
  3. Or skip Wi-Fi adb — plug USB (see USB path below).

USB path (works without ping):
  1. USB cable, allow USB debugging on phone.
  2. Run:  adb devices
  3. Then: adb -s <serial> tcpip 5555
  4. Then: adb connect ${PhoneIp}:5555   (only if ping works)
  5. Or keep USB and run:  npm run android:usb

"@ -ForegroundColor Yellow
    if (-not $UsbOnly) { exit 2 }
}

adb kill-server | Out-Null
adb start-server | Out-Null

Write-Host "`n=== adb devices (before) ===" -ForegroundColor Cyan
adb devices -l

$usb = (adb devices | Select-String -Pattern '^\S+\s+device$' | Where-Object { $_ -notmatch 'emulator' })
if ($usb) {
    Write-Host "`nUSB device found — enabling tcpip 5555..." -ForegroundColor Green
    adb tcpip 5555
    Start-Sleep -Seconds 2
    if ($ping) {
        adb connect "${PhoneIp}:5555"
    } else {
        Write-Host 'Skipping wireless connect (ping failed). Use USB: npm run android:usb' -ForegroundColor Yellow
    }
} elseif ($PairPort -and $PairCode) {
    Write-Host "`n=== Wireless pair (code on same line) ===" -ForegroundColor Cyan
  Write-Host "adb pair ${PhoneIp}:$PairPort $PairCode"
    adb pair "${PhoneIp}:$PairPort" $PairCode
    if (-not $ConnectPort) {
        Write-Host 'Set -ConnectPort to the port shown under Wireless debugging (not the pairing port).' -ForegroundColor Yellow
        exit 3
    }
    Write-Host "`n=== Wireless connect ===" -ForegroundColor Cyan
    adb connect "${PhoneIp}:$ConnectPort"
} elseif ($ConnectPort -and $ping) {
    Write-Host "`n=== Wireless connect only ===" -ForegroundColor Cyan
    adb connect "${PhoneIp}:$ConnectPort"
} else {
    Write-Host @"

No USB device and no -PairPort/-PairCode/-ConnectPort.

Wireless debugging on phone shows TWO ports:
  - Pairing device (e.g. :42285) + 6-digit code  ->  pair once
  - IP address & port (e.g. :41453)             ->  connect every session

One-liner pair (replace from phone screen):
  .\scripts\adb-manual.ps1 -PairPort 42285 -PairCode 112734 -ConnectPort 41453

Or USB:
  Connect cable, then:  .\scripts\adb-manual.ps1 -UsbOnly
  npm run android:usb

"@ -ForegroundColor Yellow
    exit 0
}

Write-Host "`n=== adb devices (after) ===" -ForegroundColor Cyan
adb devices -l
if ((adb devices | Select-String 'device$').Count -gt 0) {
    adb reverse tcp:4000 tcp:4000
    Write-Host 'API on the phone: http://127.0.0.1:4000/v1  (adb reverse tcp:4000)' -ForegroundColor Green
    Write-Host 'OK — device ready for: npm run android:usb' -ForegroundColor Green
} else {
    Write-Host 'Still no device. Use USB cable or fix Wi-Fi ping first.' -ForegroundColor Red
    exit 4
}