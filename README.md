# 잿빛 맹세 (Ashen Oath) — 모바일 쿼터뷰 액션 전투 프로토타입

브라우저에서 바로 플레이: **https://flying-brains.github.io/ashen-oath-proto/**

- 휴대폰 가로 화면 기준 (왼쪽 가상 스틱 이동, 오른쪽 공격·회피·스킬 버튼). PC는 키보드로도 조작 가능
- 3막 + 보스 3명, 약 30분 분량. 자동 전투·결제 요소 없음
- 일시정지 메뉴: 화질(자동/높음/낮음), 프레임 제한(60/30/제한 없음), 조명 효과, 프레임 표시

## 구조
- `index.html`, `js/` — 게임 (Canvas 2D, 빌드 과정 없음)
- `assets/` — 플레이어·적 스프라이트 시트 (Blender에서 렌더)
- `tools/` — 스프라이트 제작 도구
  - `blender_knight.py`, `blender_enemies.py`: Blender 모델·자세·8방향 렌더
  - `sprite-gen.html/js`: 플레이어 자세(IK) 정의와 시트 굽기, `bake_enemies.py`: 적 시트 굽기
  - `sprite_server.py`: 로컬 확인용 서버 (`python tools/sprite_server.py` → http://localhost:8816)
  - `perf-bench.js`: 단계별 그리기 비용 측정
