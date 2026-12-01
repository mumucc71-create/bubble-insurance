# 독립 보험 상담 앱

현재 상태: 독립 Cloudflare Workers 배포용 코드. 운영 배포 및 실제 보험사 조회는 아직 미검증.

## 구성

- customer Worker: 로그인 없는 고객 앱, 고객별 서명 쿠키, 상담 API, 토큰 인증 봇/휴대폰 API.
- admin Worker: 별도 주소, Cloudflare Access 본인 이메일 인증 후 관리자 화면/API만 제공.
- 두 Worker는 같은 D1 DB, R2 버킷, OPERATOR_LOGIN_SECRET 및 관리자/기기 설정을 사용.
- 공개 고객 주소에서 관리자 화면/API는 404. 관리자 주소는 Access JWT의 서명/발급자/대상/유효기간/이메일을 서버에서 확인.
- 사용자 입력 oai-* 헤더는 전부 제거. 관리자 신원은 검증 이후 내부 요청에만 주입.
- 정적 파일도 run_worker_first=true로 인증 경로를 우회하지 못하게 설정.
- 고객 민감정보/접속 토큰/암호화 키를 GitHub 또는 브라우저 localStorage에 넣지 않음. 기존 브라우저 메모리 폼과 암호화 R2 저장 구조를 유지.

## 최초 운영 연결

1. Cloudflare 계정에서 R2 버킷 및 D1 데이터베이스를 새로 생성.
2. wrangler.customer.jsonc / wrangler.admin.jsonc의 데이터베이스 ID, 버킷명, 실제 두 origin을 입력. placeholder를 그대로 배포하지 말 것.
3. 각 파일의 ADMIN_ORIGIN과 CUSTOMER_ORIGIN은 서로 같아야 하며 customer와 admin 주소는 서로 달라야 함.
4. D1에 drizzle/0000_operator_login.sql, 0001_device_download.sql, 0002_operator_phones.sql을 순서대로 실행. 다른 테이블은 기존 런타임이 생성.
5. 고객/관리자 Worker에 동일한 비밀값 OPERATOR_LOGIN_SECRET(최소 32자 무작위)와 OPERATOR_LOGIN_DEVICES를 설정. 관리자/봇의 ownerSubject는 OPERATOR_OWNER_SUBJECT와 일치해야 함. 새 설치이므로 기본 관리자 ID는 insurance-owner. 과거 자료를 옮길 때는 기존 ownerSubject 매핑과 암호화 키를 먼저 계획.
6. admin Worker에만 ACCESS_ISSUER, ACCESS_AUDIENCE, ADMIN_EMAIL을 설정. Access 애플리케이션에서 실제 관리자 hostname의 모든 경로를 보호하고 본인 이메일 하나만 허용. 고객 Worker에는 Access 로그인을 걸지 않음.
7. node scripts/build.mjs, node --test tests/external.test.mjs 실행 후 각 wrangler 설정으로 배포. 일반 Wrangler CLI를 설치한 환경에서 실행.
8. 두 실제 URL에서 익명 고객 진입, 관리자 인증, 다른 계정 거부, 신청/설문/조회 큐를 확인. 이 단계 전까지 실제 주민등록번호를 수집하지 말 것.

## 봇 재연결

기존 롯데 브라우저 세션이나 로그인 코드는 이번 이전에서 수정하지 않음. 봇용 서버 주소는 CUSTOMER_ORIGIN으로 설정하고 등록된 Bearer 토큰을 사용. GPT Sites 서비스 토큰은 독립 서버에서 사용하지 않음.

노트북 연결 파일을 발급하려면 OPERATOR_DEVICE_DELIVERY에 실제 등록한 기기의 ownerSubject, deviceId, bearerToken, generation, expiresAt을 비밀값으로 설정. 기존 1회 다운로드 및 기한 검증은 유지. 발급 응답은 고객 서버 origin과 Bearer 토큰만 포함.

기존 APK/ZIP은 GPT 사이트 주소가 내장되어 있어 독립 배포본에서 제공하지 않음. 실제 사용 중인 최신 봇의 서버 주소/헤더를 변경한 후 실제 로그인 세션 유지와 고객등록·조회 결과 전달까지 별도로 검증할 것. 레거시 시작봇을 최신 완성 봇으로 오인해 배포하지 않음.

## 데이터 이전

기존 GPT Sites DB/R2/비밀값을 자동 복사하지 않았음. 기존 신청/관리자 세션은 독립 서버에 자동 승계되지 않음. 기존 서비스는 이번 Git 브랜치로 변경되지 않음.

## 검증 참고

Cloudflare 공식 문서: https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
정적 파일 라우팅: https://developers.cloudflare.com/workers/static-assets/routing/worker-script/
