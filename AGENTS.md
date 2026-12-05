# UI 작업

화면이나 인터랙션을 변경하기 전에 디자인 가이드를 읽고, 합의한 디자인 규칙은 같은 문서에 반영한다. 로컬에 `PROJECT_SPEC.md`가 있으면 제품과 차트의 상세 배경을 확인할 수 있다. [UI 디자인 가이드](docs/ui-design.md)

# 브라우저 검수

rill의 브라우저 검수와 디버깅에는 Playwright Agent CLI 스킬을 사용한다. 프로젝트에서는 `npx --no-install playwright cli`로 고정된 Playwright 버전을 실행할 수 있다. CI에서 반복하는 회귀 검수는 `npm run test:e2e`로 실행한다.

검사와 배포 빌드 미리보기 명령은 개발 문서에 둔다. [개발과 검수](docs/development.md)
