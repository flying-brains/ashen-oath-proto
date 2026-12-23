# 각인의 기사 (Knight of Brands) — 모바일 쿼터뷰 액션 전투 프로토타입

브라우저에서 바로 플레이: **https://flying-brains.github.io/ashen-oath-proto/**

- 휴대폰 가로 화면 기준 (왼쪽 가상 스틱 이동, 오른쪽 공격·회피·스킬 버튼). PC는 키보드로도 조작 가능
- 로그라이트: 3막 갈림길 지도(전투·정예·휴식·상점·사건·보스), 판마다 다른 지도와 적 구성, 쓰러지면 처음부터
- 무기 3종: 대검(기본), 해머(느리고 붕괴에 강함, 도약 내려찍기), 쌍검(빠르고 가벼움, 관통 돌진). 판을 시작할 때 고름
- 계열 각인(패링·회피·처형·기세): 한 계열 3개를 모으면 맹세 각인. 한 판 약 25분. 자동 전투·결제 요소 없음
- 일시정지 메뉴: 화질(자동/높음/낮음), 프레임 제한(60/30/제한 없음), 조명 효과, 프레임 표시

## 구조
- `index.html`, `js/` — 게임 (Canvas 2D, 빌드 과정 없음). `js/weapons.js`: 무기별 수치·차지·궁극기, `js/run.js`: 지도·적 구성·각인 계열·사건·상점·저장
- `assets/` — 플레이어·적 스프라이트 시트 (Blender에서 렌더)
- `tools/` — 스프라이트 제작 도구
  - `blender_knight.py`, `blender_enemies.py`: Blender 모델·자세·8방향 렌더 (주인공은 `build('hammer')`처럼 무기별로)
  - `sprite-gen.html/js`: 플레이어 자세(IK) 정의와 시트 굽기, `bake_enemies.py`: 적 시트 굽기
  - `sprite_server.py`: 로컬 확인용 서버 (`python tools/sprite_server.py` → http://localhost:8816)
  - `perf-bench.js`: 단계별 그리기 비용 측정
