@echo off
:: PantherPOS Mobile Connection Fixer
:: This script sets your Wi-Fi to a Private/Trusted profile and opens port 3000 in the Firewall.

echo.
echo ======================================================
echo    PantherPOS: Mobile Connection Fixer
echo ======================================================
echo.

:: Check for Administrator privileges
net session >nul 2>&1
if %errorLevel% == 0 (
    echo [OK] Running with Administrator privileges.
) else (
    echo [ERROR] PLEASE RUN THIS AS ADMINISTRATOR!
    echo Right-click this file and select "Run as administrator".
    pause
    exit /b 1
)

echo [1/2] Setting Wi-Fi network profile to "Private"...
powershell -Command "Set-NetConnectionProfile -InterfaceAlias Wi-Fi -NetworkCategory Private"
if %errorLevel% == 0 (
    echo [OK] Network profile updated.
) else (
    echo [WARN] Could not update Wi-Fi profile. Please do it manually in Wi-Fi settings.
)

echo [2/2] Adding Firewall rule for PantherPOS Hub (Port 3000)...
powershell -Command "Remove-NetFirewallRule -DisplayName 'PantherPOS Hub' -ErrorAction SilentlyContinue"
powershell -Command "New-NetFirewallRule -DisplayName 'PantherPOS Hub' -Direction Inbound -LocalPort 3000 -Protocol TCP -Action Allow -Profile Any"
if %errorLevel% == 0 (
    echo [OK] Firewall rule added.
) else (
    echo [ERROR] Failed to add firewall rule.
)

echo.
echo ======================================================
echo    DONE! 
echo    Now try connecting in the mobile app with:
echo    IP: 192.168.1.16
echo ======================================================
echo.
pause
