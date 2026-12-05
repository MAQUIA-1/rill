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

## 공통 UI

색상, 글자 크기, 간격, 터치 영역, 모서리와 전환은 [tokens.css](src/ui/styles/tokens.css)에서 정의한다. [components.css](src/ui/styles/components.css)는 버튼, 입력, 토글, 시트의 공통 스타일을 제공한다.

`Button`의 `primary`는 저장·적용 같은 주요 동작, `secondary`는 보조 동작, `quiet`는 가벼운 동작, `row`는 목록과 시트 메뉴에 사용한다. 아이콘만 있는 버튼은 `IconButton`에 접근성 이름을 전달한다. 페이지의 저장 동작은 `ScreenHeader`에 두고, 시트의 적용·취소는 스크롤 본문과 분리한 `Sheet`의 `footer`에 둔다. 변경을 버리는 확인에는 `ConfirmActions`의 `tone="danger"`를 사용한다.

단계 순서는 손잡이에서 드래그하거나 방향키로 바꾼다. 단계 설정에서는 이름과 참고 유량을 편집한다. 리마인더는 전용 영역에서 추가하고 추출 시작 기준 시각(초)과 내용을 입력한다. 기존에 시각이 비어 있던 리마인더는 편집할 때 기존 예정 시각을 표시하고, 레시피를 저장할 때 그 시각을 기록한다.

저울 연결은 연결 전 브루잉 화면의 중앙 버튼에서 시작한다. 저울이 연결됐거나 추출 세션이 열려 있으면 설정에서 저울을 관리한다.
