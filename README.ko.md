# rill

<img src="public/rill-192.png" alt="rill 앱 아이콘" width="80" height="80">

블루투스 저울용 핸드드립 PWA. 실시간 그래프에서 실제 붓기와 레시피 가이드를 함께 보며, 붓는 속도와 멈추거나 다시 부을 시점을 한눈에 확인할 수 있습니다.

**[GitHub Pages에서 rill 열기](https://maquia-1.github.io/rill/)**

[English](README.md) · **한국어**

[![CI 상태](https://github.com/MAQUIA-1/rill/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MAQUIA-1/rill/actions/workflows/ci.yml) [![GitHub Pages 배포 상태](https://github.com/MAQUIA-1/rill/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/MAQUIA-1/rill/actions/workflows/pages.yml)
[![MIT 라이선스](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

## 주요 기능

- 가이드 추출, 자유 추출 및 추출 후 그래프 확인
- 붓기 단계, 대기 시간, 리마인더 시각 편집
- 레시피 링크 공유 및 JSON 가져오기·내보내기
- 최초 온라인 실행 후 오프라인 사용 및 레시피 로컬 저장

## 저울 지원

- **TIMEMORE DOT (TES017)**
- **TIMEMORE Black Mirror Basic 3 Link (TES016)** — 시험 지원

다른 저울은 추후 지원할 예정입니다.

## 브라우저 지원

저울 연결에는 HTTPS와 Web Bluetooth가 필요합니다. Android, ChromeOS, macOS, Windows의 Chrome을 사용하세요. Linux에서는 실험 기능이며 Safari, Firefox, iOS·iPadOS의 일반 브라우저는 기본 지원하지 않습니다. [Chrome Web Bluetooth 가이드](https://developer.chrome.com/docs/capabilities/bluetooth) · [브라우저 호환성](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice#browser_compatibility)

## 로컬에서 실행

Node.js 22.13 이상이 필요합니다.

```sh
git clone https://github.com/MAQUIA-1/rill.git
cd rill
npm ci
npm run dev
```
