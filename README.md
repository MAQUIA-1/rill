# rill

<img src="public/rill-192.png" alt="rill app icon" width="80" height="80">

rill is a chart-based pour-over app for Bluetooth scales. See live weight, flow rate, and recipe guidance at a glance as you brew.

**[Open the web app](https://maquia-1.github.io/rill/)**

**English** · [한국어](README.ko.md)

[![CI status](https://github.com/MAQUIA-1/rill/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MAQUIA-1/rill/actions/workflows/ci.yml)
[![GitHub Pages deployment status](https://github.com/MAQUIA-1/rill/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/MAQUIA-1/rill/actions/workflows/pages.yml)
[![MIT License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

## Features

- **Live chart** — Visualize weight, flow rate, brew time, and recipe guidance
- **Brewing** — Brew with a guide or at your own pace, then explore the chart after brewing
- **Recipe editor** — Set pour steps, water amounts, flow rates, wait times, and reminders
- **Recipe sharing** — Share by link or import and export JSON
- **Offline use** — Open the app offline after the first online load and store recipes locally

## Supported scales

- **TIMEMORE DOT (TES017)**
- **TIMEMORE Black Mirror Basic 3 Link (TES016)** — experimental

Support for more scales is planned.

## Browser support

rill is a progressive web app (PWA) that runs in the browser without installation. Scale pairing requires HTTPS and Web Bluetooth.

| Platform | Browser support for scale pairing |
|---|---|
| Android | Chrome |
| ChromeOS | Chrome |
| macOS | Chrome |
| Windows | Chrome |
| Linux | Chrome (experimental) |
| iOS · iPadOS | Unavailable by default in standard browsers |

Safari and Firefox do not support Web Bluetooth by default.

[Chrome Web Bluetooth guide](https://developer.chrome.com/docs/capabilities/bluetooth) · [Browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice#browser_compatibility)

## Run locally

Requires Node.js 22.13 or later.

```sh
git clone https://github.com/MAQUIA-1/rill.git
cd rill
npm ci
npm run dev
```

## License

[MIT License](LICENSE)
