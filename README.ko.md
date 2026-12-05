# rill

rill은 블루투스 저울과 연동되는 그래프 기반의 핸드드립 앱입니다. 간결한 인터페이스와 자연스러운 움직임으로 실시간 무게, 유량, 레시피 가이드를 한눈에 파악하며 추출에 집중할 수 있습니다.

[웹 앱 열기](https://maquia-1.github.io/rill/) · [English](README.md)

## 주요 기능

- 실시간 그래프로 무게, 유량, 경과 시간을 확인합니다. 레시피 가이드를 따라 추출하거나 자유롭게 추출하고, 끝난 뒤 그래프를 살펴볼 수 있습니다.
- 붓기 단계, 물의 양, 목표 유량, 대기 시간, 리마인더를 설정해 레시피를 만듭니다.
- 레시피를 링크로 공유하거나 JSON 파일로 가져오고 내보냅니다.
- 레시피는 기기에 저장되며, 앱은 처음 온라인에서 열어 두면 오프라인에서도 사용할 수 있습니다.

## 지원 저울

- TIMEMORE DOT (TES017)
- TIMEMORE Black Mirror Basic 3 Link (TES016, 시험 지원)

## 브라우저 지원

rill은 설치 없이 브라우저에서 실행되는 PWA(Progressive Web App)입니다. 저울을 연결하려면 Web Bluetooth를 지원하는 브라우저에서 HTTPS나 `localhost` 같은 보안 환경으로 앱을 열어야 합니다.

| 플랫폼 | 블루투스 저울 연결 |
|---|---|
| Android, ChromeOS, macOS, Windows | Chrome |
| Linux | Chrome (실험적 지원) |
| iOS, iPadOS | 일반 브라우저에서 연결 불가 |

Safari와 Firefox는 Web Bluetooth를 지원하지 않습니다. 블루투스 연결 없이도 모의 저울로 추출 흐름을 체험할 수 있습니다.

[Chrome Web Bluetooth 가이드](https://developer.chrome.com/docs/capabilities/bluetooth) · [브라우저 호환성](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice#browser_compatibility)

## 로컬에서 실행

Node.js 22.13 이상이 필요합니다.

```sh
git clone https://github.com/MAQUIA-1/rill.git
cd rill
npm ci
npm run dev
```

Vite가 표시하는 로컬 주소를 엽니다.

## 라이선스

[MIT 라이선스](LICENSE)
