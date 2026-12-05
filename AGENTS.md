# UI 작업

화면이나 인터랙션을 변경하기 전에 Rill의 디자인 원칙을 읽는다. 여러 화면에 공통으로 적용할 원칙이 바뀌면 같은 문서에 반영한다. 로컬에 `PROJECT_SPEC.md`가 있으면 제품과 차트의 상세 배경을 확인할 수 있다. [Rill 디자인 원칙](docs/ui-design.md)

UI를 추가하거나 변경할 때는 기존 패턴, 토큰, 공통 컴포넌트를 먼저 확인한다. 공통 값은 토큰에서 관리하고, 여러 화면이 공유하는 조작과 상태는 공통 구현에서 관리한다. 가이드에는 적용 기준과 구현 링크를 두고, 변경한 흐름은 관련 화면 크기와 입력 방식에서 검수한다. [Rill 디자인 시스템](docs/design-system.md)

# 브라우저 검수

rill의 브라우저 검수와 디버깅에는 Playwright Agent CLI 스킬을 사용한다. 프로젝트에서는 `npx --no-install playwright cli`로 고정된 Playwright 버전을 실행할 수 있다. CI에서 반복하는 회귀 검수는 `npm run test:e2e`로 실행한다.

검사와 배포 빌드 미리보기 명령은 개발 문서에 둔다. [개발과 검수](docs/development.md)
