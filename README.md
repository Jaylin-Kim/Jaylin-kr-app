# 제일린쌤 · Office Korean, K-Drama Style

외국인 학습자를 위한 한국어 학습 웹앱입니다. 파일 하나(`index.html`)로 동작하고, GitHub Pages에서 https 주소로 바로 열립니다.

- **학생**: 단어장 선택(All / Basic / Office / K-Drama / 학생별 맞춤), 플래시카드, 발음 듣기, 내 목소리 녹음·비교(녹음은 브라우저 안에서만 처리), 쓰기 숙제 제출, **선생님 피드백 확인**
- **체험수업 맛보기(Preply·어메이징토커 Trial)**: 상단 선생님 인사 카드(접기/펼치기 · 경력 3줄 · 목표 3버튼 `Office & Career` / `K-Drama & Daily` / `TOPIK & Grammar` → 추천 단어장 필터 + `In our trial lesson, we'll…` 미리보기 전환 · `Try 1-Min Korean Preview →`), **1-Min Trial Mission**(Listen·Record·Write 자동 체크 3단계 진행바, 완료 시 축하 배너와 `Copy my 1-min practice note` 버튼), 하단 체험수업 안내 카드
- **선생님**(PIN `1234`): 제출 현황·피드백, **단어 관리(추가·수정·삭제·배정)**, **Google Sheets 연결**

## 학생 링크

- 레벨 덱: `https://jaylin-kim.github.io/Jaylin-kr-app/?deck=office`
- 학생별 맞춤: `https://jaylin-kim.github.io/Jaylin-kr-app/?student=mina`
- 시트까지 한 번에: `https://jaylin-kim.github.io/Jaylin-kr-app/?api=웹앱URL&student=mina`

선생님 모드 → 시트 연결 탭에서 학생 링크를 자동으로 만들어 복사할 수 있습니다.

## 단어는 어떻게 들어가나

1. 선생님 모드 → **단어 관리**에서 카드를 추가합니다(한국어 표현, 로마자, 영어 뜻, 예문, 뉘앙스, 쓰기 질문, 카테고리·레벨, 배정 학생 `all` 또는 `mina`).
2. 카드마다 `audioUrl`(예: `audio/nunchi.mp3`)을 넣으면 그 mp3를 재생하고, 없으면 기기 음성(`speechSynthesis`)으로 읽습니다. `audio/` 폴더에 카드별 mp3가 있습니다.
3. 저장하면 이 기기(`localStorage`)에 즉시 반영되고, 시트가 연결되어 있으면 `Cards` 탭에도 저장됩니다.

## Google Sheets 무료 DB (선택)

`google-apps-script.gs`를 내 스프레드시트에 붙여 넣고 웹 앱으로 배포하면, 단어·제출물·피드백이 시트에 쌓여서 여러 기기와 학생 화면에서 함께 보입니다. 연결하지 않아도 앱은 이 기기에서 그대로 동작합니다.

1. 새 Google 스프레드시트 → **확장 프로그램 → Apps Script**
2. `google-apps-script.gs` 내용을 전체 복사해 붙여넣고 **저장**
3. **배포 → 새 배포 → 웹 앱**, 실행 계정 **나**, 액세스 **모든 사용자**로 배포
4. 나온 `…/exec` 주소를 앱의 **시트 연결 → Save & Sync**에 붙여넣기

시트에는 `Cards`(`id, ko, rom, meaning, example, exampleEn, tip, prompt, cat, catLabel, assign, audioUrl, updatedAt`)와
`Submissions`(`id, student, cardId, exprKo, text, createdAt, feedback, feedbackAt, status, updatedAt`) 탭이 자동으로 만들어집니다.

모든 요청은 GET입니다. Apps Script 웹 앱은 POST 리다이렉트에서 본문이 사라지는 경우가 있어, 앱은 `?action=…` 쿼리로만 주고받고 fetch가 막히는 브라우저를 위해 JSONP(`&callback=…`)도 지원합니다.

| action | 하는 일 |
| --- | --- |
| `ping` | 연결 확인, 카드·제출물 개수 |
| `init` | 카드·제출물 전체 읽기 |
| `saveCard` | 카드 추가/수정(upsert) |
| `deleteCard` | 카드 삭제 |
| `saveSubmission` | 쓰기 숙제 저장/수정 |
| `saveFeedback` | 선생님 피드백 저장 |
| `deleteSubmission` | 제출물 삭제 |
