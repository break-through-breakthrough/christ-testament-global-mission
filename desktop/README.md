# Christ Testament Global Mission — Windows Desktop Software

This directory packages the live Christ Testament Global Mission web platform (`https://christ-testament-global-mission-4li.vercel.app`) as a native Windows desktop application with an installable Setup `.exe`.

## Features

- Dedicated desktop window with custom CTGM application icon and native navigation menu (`Home`, `Daily Scriptures`, `Events`, `Sermons & Media`, `M-Pesa Giving`, `Leadership Studio`).
- Persistent cookies & sign-in session across restarts (Neon Auth & Leadership Studio).
- Offline status screen with automatic retry if internet is disconnected.
- Standard Windows Installer (NSIS `.exe`) creating Desktop & Start Menu shortcuts plus Add/Remove Programs uninstall support.

## Building the Windows `.exe` Installer

```powershell
cd desktop
npm install
npm run build:exe
```

Output installer location:

`desktop/dist/CTGM-Ministry-Setup-1.0.0.exe`
