# 내 눈은 몇 K? — 1분 눈 해상도 테스트

줄무늬(사인파 격자) 방향 맞히기로 내 눈의 해상도(PPD)를 재고, 우리 집 TV·폰에 4K·8K가 필요한지 판정하는 정적 웹앱. 서버·API·외부 라이브러리 없음, 측정 데이터 전송 없음.

## 파일 구성과 데이터 흐름
```
index.html      단계 5개: intro → calib(카드로 화면 크기) → distance → test(줄무늬) → result
style.css
js/psy.js       순수 함수: 화면 PPD·최대 표시 주파수·최소 거리, 2-down-1-up 계단법 + 최대우도 임계값 추정, TV/폰 판정, 소수시력 환산
js/app.js       단계 진행, 줄무늬 렌더링(장치 픽셀 1:1, 원형 창), 결과·TV 표·공유 카드(1080×1350)·공유 링크
test/psy.test.mjs  기하·TV 판정 수치 + 가상 관찰자 200회×3 시뮬레이션으로 계단법 검증
```
카드 짧은 변(53.98mm) 맞춤 → css px/mm → ×devicePixelRatio = 장치 px/mm → 입력 거리로 화면 PPD 계산 → 줄무늬 주파수(cpd)를 장치 픽셀 주파수로 변환해 그림(최대 1/3 주기/px) → 계단법으로 문제 배치(24~30문제) → 전체 응답 최대우도 적합(β=3.5, λ=0.02) → 79.4% 지점 = 임계 cpd → 눈 PPD = 2×cpd → TV 해상도별 PPD와 비교

## 검증 (2026-12-11, Node 22 / Chrome headless, iPhone 크기 에뮬레이션 390×844 @3x)
- `node test/psy.test.mjs` 11개 통과: 55" 4K @2.5m = 137.6 PPD, 94 PPD@30cm → 456 ppi 등 손계산 일치. 가상 관찰자(임계 15/30/45 cpd)에서 중앙값 15.6/31.4/46.3 cpd(오차 4% 이내), 평균 36~37회 시행.
- 브라우저: 전 단계 통과, 이상적 관찰자 → 화면 한계 '≥' 표시, 무작위 응답 → 낮은 값 + 다시 하기 안내. 콘솔 오류 0.
- **실제 사람·실제 폰으로는 아직 안 해 봄 (실행 테스트 필요).** 특히 iOS Safari에서 캔버스 1:1 표시, 카드 맞추기 손맛.

## 실행
- 로컬: 이 폴더에서 `python3 -m http.server 8000` → http://localhost:8000 (ES 모듈이라 file:// 불가). 폰에서 보려면 배포 후 URL로.
- 테스트: `node test/psy.test.mjs`

## 배포 (우진 직접, 공개 URL 생성)
GitHub Pages: 새 public 저장소(예: `my-eye-k`) → 이 폴더 파일 전체를 루트에 업로드 → Settings → Pages → Deploy from a branch, `main` / `/ (root)` → 1~2분 뒤 `https://<아이디>.github.io/my-eye-k/`

## 근거와 한계
- 비교 기준: Ashraf, Chapiro, Mantiuk, "Resolution limit of the eye: how many pixels can we see?", Nature Communications (2025), DOI 10.1038/s41467-025-64679-2 — 정면·흑백 평균 94 PPD(빨강·초록 89, 노랑·보라 53). 측정 방법이 달라 참고 비교만.
- 계단법: 2-down-1-up(Levitt, JASA 1971)으로 문제를 배치하고, 결과는 전체 응답 최대우도 적합으로 79.4% 지점을 계산. 줄무늬는 서브픽셀 색 단서를 막으려고 대각선(╲/╱).
- 정밀도(시뮬레이션, 모델 일치 가정): 평균 약 24문제, 중앙값 오차 4% 이내, 개인 1회 측정의 10~90% 범위는 약 ±33%.
- 소수시력 환산 30 cpd ≈ 1.0 은 대략적 관례 값. 의료 검사 아님.
- 화면 한계: 폰 60cm에서 약 60 cpd까지 표시 → 그 이상인 눈은 '≥'로 표시.
