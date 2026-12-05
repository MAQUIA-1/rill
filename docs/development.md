# rill 개발과 검수

## 검사 실행

```sh
npm ci
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
```

브라우저를 직접 조작하는 검수에는 프로젝트에 설치된 `npx --no-install playwright cli`를 사용한다. 반복 회귀 검수는 `npm run test:e2e`로 실행한다.

`npm run test:e2e`는 브루잉, 레시피 목록·편집·가져오기, 설정과 확인 시트를 개별 PNG로 캡처해 `test-results/rill-screenshots.zip`을 갱신한다. 모든 이미지는 모바일 3배율 원본인 1170 × 2532px로 저장한다. 긴 화면은 같은 크기로 스크롤 위치를 나눠 캡처한다.

## 앱 문구

앱 문구는 [영어](../src/i18n/en.ts)와 [한국어](../src/i18n/ko.ts) 카탈로그에 정의한다. 화면과 오류 처리는 [공통 진입점](../src/i18n/index.ts)의 `text`를 참조한다. 브라우저의 기본 언어가 한국어면 한국어를 사용하고, 나머지는 영어로 표시한다. 정적 HTML과 PWA 매니페스트는 영어로 빌드하며, 실행 시 HTML의 `data-i18n` 항목과 문서 언어를 갱신한다.

새 언어를 추가할 때는 영어 카탈로그와 같은 키와 함수 인자를 가진 카탈로그를 만든 뒤 공통 진입점에서 언어와 카탈로그를 선택한다. 레시피 이름, 사용자 메모와 리마인더, 공유 JSON은 입력된 내용을 보존한다.

## 배포 빌드 미리보기

GitHub Pages와 같은 하위 경로에서 앱과 서비스 워커를 확인한다.

```sh
RILL_BASE_PATH=/rill/ npm run build
RILL_BASE_PATH=/rill/ npm run preview
```

미리보기 서버의 `/rill/`을 온라인으로 처음 열고 서비스 워커가 설치된 뒤 다시 열어 오프라인 실행을 확인한다. GitHub Pages 배포 소스를 GitHub Actions로 설정하면 `main` 푸시 시 워크플로가 게시 경로에 맞춰 빌드한다. [Pages 워크플로](../.github/workflows/pages.yml)

## TIMEMORE 저울 진단

rill은 연결 시 모델 번호와 g 모드를 확인한다. TIMEMORE 공식 저장소에는 DOT(TES017)와 Basic 3 Link(TES016)가 호환 기기로 명시되어 있다. 패킷 상세 명세는 DOT를 기준으로 공개되어 있어 Basic 3 Link는 동일한 프레임 형식과 단위 환산을 적용하며 실기기 검증이 필요하다. 송신 CRC와 그램 단위의 무게 환산은 기존 `dot-scale`과 같은 방식으로 처리한다. [TIMEMORE 공식 BLE 저장소](https://github.com/TIMEMORE-COFFEE/open-scale-protocol)

패킷을 수집할 때는 Android Chrome에서 HTTPS로 배포한 `dot-spike.html`을 연다. 로컬에 `docs/verification.md`가 있으면 실기기 검수 절차를 확인할 수 있다.
