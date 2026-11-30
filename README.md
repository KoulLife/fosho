# Fosho — 한국형 개인 자산관리 앱

토스(Toss) 스타일의 모바일 퍼스트 디자인 시스템 + FastAPI + PostgreSQL로 구축한 개인 자산관리 웹 애플리케이션입니다.

## 주요 기능
- **회원가입 / 로그인**: JWT 인증 + 개인 전용 iOS Webhook 토큰 발급/재발급
- **한국형 자산 관리**: ISA, 파킹통장, 일반 입출금 통장, 한국/미국 주식·증권, 코인, 현금, 신용카드, 대출
- **보유 종목 & 시세 동기화**: 국내/미국 주식(Yahoo Finance), 코인(Upbit), USD/KRW 환율 자동 갱신 + 매일 장 마감 스케줄러(`APScheduler`)
- **거래 내역 & 이체**: 수입/지출/이체 직접 입력, 검색/유형 필터, 계좌 잔액 실시간 반영
- **월별 예산**: 카테고리별 월 예산 설정 및 진행률 추적
- **차트 (Apache ECharts SVG)**: 순자산 추이(1M/3M/1Y/ALL), 자산 비중 도넛, 월별 현금흐름 Sankey 다이어그램
- **자동수집**:
  - **iOS 단축어 Webhook** (`POST /api/v1/ingest/webhook`): 한국 카드/은행 SMS·Apple Pay 문구 자동 파싱 + 카테고리 자동 분류 + 중복 거래 차단
  - **명세서 파일 업로드**: UTF-8 / CP949(EUC-KR) CSV 및 Excel(`.xlsx`) 파싱 + 중복 거래 차단

## 로컬 실행 방법

### 1. PostgreSQL 실행 (Docker Desktop 실행 시)
```bash
docker compose up -d
```
(`backend/.env`에서 `DATABASE_URL`을 PostgreSQL로 선택. Docker 미실행 시 기본 SQLite로 즉시 구동 가능)

### 2. 백엔드 (FastAPI)
```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload --port 8000
```
- API 문서(Swagger): http://localhost:8000/docs

### 3. 프론트엔드 (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
- 웹 앱: http://localhost:5173
