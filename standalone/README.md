# AI 보험 상담사 — 독립 실행 버전

고객용과 관리자용을 서로 다른 Cloudflare Workers URL로 실행합니다. ChatGPT 로그인이나 GPT Sites 호스팅을 사용하지 않습니다.

현재는 **배포 준비 코드**입니다. 운영 URL, Cloudflare 계정, D1/R2, 관리자 Access 인증 및 봇 연결 설정이 필요합니다. 실제 고객 조회나 배포 완료를 의미하지 않습니다.

```
npm install
npm run build
npm test
```

운영 연결 후 `npm run deploy:customer`, `npm run deploy:admin`으로 각각 배포합니다. 설정 순서는 [독립 서버 연결 안내](docs/INDEPENDENT-HOSTING.md)를 참고하세요.

- 상담 화면과 기존 설문 흐름 유지
- 고객은 서명된 기기 쿠키로 이용, 고객 간 기록 분리
- 관리자 주소는 본인 이메일로 Cloudflare Access 인증
- 고객 주소에서 관리자 화면/API 접근 차단
- 조회 완료 상태일 때만 결과 열기
- 기존 봇 프로토콜 유지, 독립 서버 연결 파일에서 GPT 서비스 토큰 제거

이 폴더는 별도 배포 대상입니다. 저장소 루트의 기존 버블보험 화면은 변경하지 않습니다.
