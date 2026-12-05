# Rill

**English** · [한국어](README.ko.md)

Rill is a mobile-friendly web app that makes pour-over coffee easier to follow. A live chart shows how much water you've poured and how fast it's flowing. With a recipe selected, you can see your pour alongside the guide and tell at a glance when to slow down, pause, or start the next pour.

**[Try Rill on GitHub Pages](https://maquia-1.github.io/rill/)**

Open the scale menu at the bottom of the brewing screen, connect the mock scale, and start a brew. You can try the entire flow without hardware.

## Features

- **Live brewing chart** — Brew with a recipe guide or at your own pace. After brewing, move through the chart to review any point in your pour.
- **Recipes** — Start with a built-in recipe or create your own with pour and wait steps and timed reminders. Share it by link or export it as JSON.
- **Offline brewing** — After the hosted app loads online, you can reopen it offline. Recipes are stored in your browser and can be backed up as JSON.

## Scale support

- **TIMEMORE DOT (TES017)**
- **TIMEMORE Black Mirror Basic 3 Link (TES016)** — experimental, pending a test with the physical scale.

Support for more scales is planned.

## Run locally

Requires Node.js 22.13 or later.

```sh
git clone https://github.com/MAQUIA-1/rill.git
cd rill
npm ci
npm run dev
```

Open the local URL printed by Vite.
