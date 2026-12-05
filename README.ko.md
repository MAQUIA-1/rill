# rill

<img src="public/rill-192.png" alt="rill 앱 아이콘" width="80" height="80">

rill은 블루투스 저울과 연동되는 그래프 기반의 핸드드립 앱입니다. 실시간 무게와 유량, 레시피 가이드를 한눈에 확인하며 쉽고 직관적으로 커피를 추출할 수 있습니다.

**[웹 앱 열기](https://maquia-1.github.io/rill/)**

[English](README.md) · **한국어**

[![CI 상태](https://github.com/MAQUIA-1/rill/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MAQUIA-1/rill/actions/workflows/ci.yml)
[![GitHub Pages 배포 상태](https://github.com/MAQUIA-1/rill/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/MAQUIA-1/rill/actions/workflows/pages.yml)
[![MIT 라이선스](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

## 주요 기능

- **실시간 그래프** — 무게, 유량, 추출 시간 및 레시피 가이드 시각화
- **브루잉** — 가이드 추출, 자유 추출 및 추출 후 그래프 탐색
- **레시피 편집** — 붓기 단계, 물의 양, 유량, 대기 시간 및 리마인더 설정
- **레시피 공유** — 링크 공유 및 JSON 가져오기·내보내기
- **오프라인 사용** — 최초 온라인 실행 후 오프라인 사용 및 레시피 로컬 저장

## 지원 저울

- **TIMEMORE DOT (TES017)**
- **TIMEMORE Black Mirror Basic 3 Link (TES016)** — 시험 지원

지원 저울은 점차 확대할 예정입니다.

## 브라우저 지원

rill은 별도의 앱 설치 없이 브라우저에서 사용할 수 있는 PWA(Progressive Web App)입니다. 저울 연결에는 HTTPS와 Web Bluetooth가 필요합니다.

| 플랫폼 | 지원 환경 |
|---|---|
| Android | Chrome |
| ChromeOS | Chrome |
| macOS | Chrome |
| Windows | Chrome |
| Linux | Chrome (실험적 지원) |
| iOS · iPadOS | 일반 브라우저에서 기본 미지원 |

Safari와 Firefox는 Web Bluetooth를 기본 지원하지 않습니다.

[Chrome Web Bluetooth 가이드](https://developer.chrome.com/docs/capabilities/bluetooth) · [브라우저 호환성](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice#browser_compatibility)

## 로컬에서 실행

Node.js 22.13 이상이 필요합니다.

```sh
git clone https://github.com/MAQUIA-1/rill.git
cd rill
npm ci
npm run dev
```

## 라이선스

[MIT License](LICENSE)
