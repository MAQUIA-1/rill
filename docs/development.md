# Rill 개발과 검수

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

## 배포 빌드 미리보기

GitHub Pages와 같은 하위 경로에서 앱과 서비스 워커를 확인한다.

```sh
RILL_BASE_PATH=/rill/ npm run build
RILL_BASE_PATH=/rill/ npm run preview
```

미리보기 서버의 `/rill/`을 온라인으로 처음 열고 서비스 워커가 설치된 뒤 다시 열어 오프라인 실행을 확인한다. GitHub Pages 배포 소스를 GitHub Actions로 설정하면 `main` 푸시 시 워크플로가 게시 경로에 맞춰 빌드한다. [Pages 워크플로](../.github/workflows/pages.yml)

## TIMEMORE DOT 진단

DOT 패킷을 수집할 때는 Android Chrome에서 HTTPS로 배포한 `dot-spike.html`을 연다. 로컬에 `docs/verification.md`가 있으면 실기기 검수 절차를 확인할 수 있다.
