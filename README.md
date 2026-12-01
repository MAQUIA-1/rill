# rill

핸드드립 추출 중 누적 물량과 유량을 보는 모바일 PWA다. 기본 화면의 연결 메뉴에서 Mock 저울을 연결하면 장비 없이 전체 추출을 재현할 수 있다.

## 로컬 실행

Node.js 22.13 이상이 필요하다.

```sh
npm ci
npm run dev
```

배포 빌드를 하위 경로에서 확인한다. 최초 실행은 온라인이어야 하고, 서비스 워커가 설치된 뒤 한 번 다시 열면 오프라인에서도 브루잉과 레시피를 사용할 수 있다.

```sh
RILL_BASE_PATH=/rill/ npm run build
RILL_BASE_PATH=/rill/ npm run preview
```

GitHub 저장소에서 Pages의 배포 소스로 GitHub Actions를 선택하면 `main` 푸시 시 Pages 워크플로가 해당 저장소의 기본 경로로 빌드한다. 설치는 Android Chrome의 브라우저 메뉴에서 시작한다.

## 검수

```sh
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
```

브라우저를 직접 조작해 검수할 때는 `npx --no-install playwright cli`를 사용할 수 있다.

TIMEMORE DOT 연결은 실기기 검증 대기 상태다. 패킷을 수집할 때는 Android Chrome에서 HTTPS 배포의 `dot-spike.html`을 연다.
