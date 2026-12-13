# CARPE DIEM DOG RACING V0.7.8.1 — 관리자 권한 표시 수정

## 수정 내용
- 메인 로그인 화면에서 관리자 여부와 인증 UID를 함께 보존합니다.
- 부모 페이지가 검증한 관리자 역할과 UID를 동일 출처 iframe 경주 화면으로 전달합니다.
- 실시간 대기실, 공용 경주 진행, 분배 설정 모듈이 동일한 부모 인증 정보를 사용합니다.
- 각 모듈은 iframe의 Firebase 인증 UID와 부모가 전달한 UID가 일치할 때만 관리자 UI를 표시합니다.
- 비관리자에게 관리자 UI가 표시되지 않도록 기존 역할 제한을 유지합니다.
- Firebase Rules는 변경하지 않았습니다. 실제 데이터 변경은 기존 Firebase 보안 규칙의 검증을 계속 받습니다.

## 수정 파일
- `index.html`
- `app.js`
- `race.js`
- `dograce/index.html`
- `dograce-online.js`
- `dograce-v076.js`
- `dograce-awards.js`
- `tests/static-audit.mjs`

## 검증 범위
로컬 JavaScript 문법, 기존 핵심 로직 테스트, 정적 참조 검사, 관리자 역할 전달 연결 검사를 수행합니다.
실제 GitHub Pages 배포, Firebase 실계정 로그인, 다중 브라우저 실시간 동작은 별도 실환경 확인이 필요합니다.
