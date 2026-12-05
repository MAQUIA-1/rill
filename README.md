# rill

rill is a chart-based pour-over brewing app for Bluetooth scales. A clean interface and fluid interactions make it easy to follow live weight, flow rate, and recipe guidance while staying focused on brewing.

[Open the web app](https://maquia-1.github.io/rill/) · [한국어](README.ko.md)

## Features

- Track weight, flow rate, and elapsed time on a live chart. Brew with or without a recipe guide, then review the chart after brewing.
- Build recipes with pour steps, water amounts, target flow rates, wait times, and reminders.
- Share recipes by link or import and export them as JSON files.
- Store recipes on your device and use the app offline after the first online load.

## Supported scales

- TIMEMORE DOT (TES017)
- TIMEMORE Black Mirror Basic 3 Link (TES016, experimental)

## Browser support

rill is a progressive web app (PWA) that runs in the browser without installation. Connecting a scale requires Web Bluetooth and a secure context such as HTTPS or `localhost`.

| Platform | Bluetooth scale support |
|---|---|
| Android, ChromeOS, macOS, Windows | Chrome |
| Linux | Chrome (experimental) |
| iOS, iPadOS | Unavailable in standard browsers |

Safari and Firefox lack built-in Web Bluetooth support. Use the mock scale to try the brewing flow without a Bluetooth connection.

[Chrome Web Bluetooth guide](https://developer.chrome.com/docs/capabilities/bluetooth) · [Browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice#browser_compatibility)

## Run locally

Requires Node.js 22.13 or later.

```sh
git clone https://github.com/MAQUIA-1/rill.git
cd rill
npm ci
npm run dev
```

Open the local URL printed by Vite.

## License

[MIT License](LICENSE)
