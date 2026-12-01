# GitHub Pages + Supabase

고객 화면: /bubble-insurance/customer/
관리자 화면: /bubble-insurance/admin/
API: Supabase insurance-api Edge Function

ChatGPT와 Cloudflare 로그인을 사용하지 않습니다. 기존 루트 버블보험 화면은 유지합니다.

고객은 로그인 화면 없이 임시 기기 세션으로 사용합니다. 무작위 접근 토큰은 sessionStorage에만 보관하며, 서버에는 토큰 해시와 기한만 저장합니다. 보험정보는 서버 암호화 후 비공개 insurance_app 스키마에 저장합니다. SQL/API 키는 브라우저에 전달하지 않습니다.

관리자는 기존 Supabase 이메일/비밀번호로 로그인합니다. auth/v1/user 검증 후 insurance_app.owners 허용 계정 및 활성 auth.sessions를 검사합니다. 관리 계정을 지정하기 전에는 모든 계정이 관리자 API에서 차단됩니다. 관리자 토큰은 메모리에만 보관합니다.

주의: 관리자 주소 분리 자체는 인증이 아닙니다. GitHub Pages의 HTML/JS는 공개되며 실제 고객정보 접근은 서버가 검사합니다.

관리자 소유자 지정은 본인 이메일 확인 후 해당 계정만 허용해야 합니다. 현재 owners는 비어 있습니다. 실제 노트북 봇의 새 주소/기기 토큰 연결, 롯데 고객등록과 보장조회는 아직 검증하지 않았습니다. 기존 노트북 세션을 변경하지 않았습니다.

원본 서버는 backend/core.mjs에 보존하고, backend/adapters.mjs에서 Postgres 저장소와 기존 큐 API를 연결합니다. schema.sql은 이미 적용한 초기 마이그레이션이므로 재실행하지 마세요. 운영 암호화 키는 서버에서 생성했으며 Git에 포함되지 않습니다.
