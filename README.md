# rill

<img src="public/rill-192.png" alt="rill app icon" width="80" height="80">

A pour-over PWA for Bluetooth coffee scales. The live chart shows your pour alongside the recipe guide, so you can see at a glance how fast you're pouring and when to pause or start the next pour.

**[Try rill on GitHub Pages](https://maquia-1.github.io/rill/)**

**English** · [한국어](README.ko.md)

[![CI status](https://github.com/MAQUIA-1/rill/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MAQUIA-1/rill/actions/workflows/ci.yml) [![GitHub Pages deployment status](https://github.com/MAQUIA-1/rill/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/MAQUIA-1/rill/actions/workflows/pages.yml)
[![MIT License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

## Features

- Guided and free brewing with post-brew chart review
- Recipe editing with pour steps, wait times, and timed reminders
- Recipe sharing by link and JSON import/export
- Offline access after the first online load and local recipe storage

## Scale support

- **TIMEMORE DOT (TES017)**
- **TIMEMORE Black Mirror Basic 3 Link (TES016)** — experimental

Support for more scales is planned.

## Browser support

Scale pairing requires HTTPS and Web Bluetooth. Use Chrome on Android, ChromeOS, macOS, or Windows. Web Bluetooth is experimental on Linux and unavailable by default in Safari, Firefox, and standard iOS/iPadOS browsers. [Chrome Web Bluetooth guide](https://developer.chrome.com/docs/capabilities/bluetooth) · [Browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice#browser_compatibility)

## Run locally

Requires Node.js 22.13 or later.

```sh
git clone https://github.com/MAQUIA-1/rill.git
cd rill
npm ci
npm run dev
```
