export const LESSON_KIND = '수업 계획표';
// 12/1(사용자, 2차): 1. 수업 운영 / 2. 공통 학습 목표(소말입환자분이 순) / 3. 그 밖의 계획 — 칸은 1) 2) 번호.
//   키는 예전 기록과 이어지게 유지(입막음 = hush). 피드백 실행(fbDo)은 없앰 — 예전 글은 기타 상세 계획 아래로 붙여 보여 줌(서버).
//   네 번째 값 = 칸 묶음 제목.
const G1 = '1. 수업 운영', G2 = '2. 공통 학습 목표', G3 = '3. 그 밖의 계획';
export const LESSON_FIELDS = [
  ['title', '1) 수업 제목', 100, G1],
  ['goal', '2) 교육 목표', 300, G1],
  ['center', '3) 센터 소개', 1000, G1],
  ['review', '4) 복습하기', 1000, G1],
  ['method', '5) 수업 진행 방식', 1000, G1],
  ['hope', '1) 소망', 1000, G2],
  ['word', '2) 말씀의 절대성', 1000, G2],
  ['hush', '3) 입막음', 1000, G2],
  ['env', '4) 환경문제 해결', 1000, G2],
  ['self', '5) 자기보기', 1000, G2],
  ['discern', '6) 분별', 1000, G2],
  ['heresy', '7) 이단시비 해결', 1000, G2],
  ['moving', '1) 감동 주기', 1000, G3],
  ['helpers', '2) 협력자', 500, G3],
  ['plan', '3) 기타 상세 계획', 3000, G3],
];

// 12/2(사용자): 상담 미만 = '전도 계획' — 칸이 따로(제미나이 초안 → Claude 점검). 다섯째 값 = 칸 안 예시(placeholder).
//   감동 주기·협력자·기타 상세 계획은 수업 계획표와 같은 키라 단계가 올라가도 그대로 이어진다.
// 12/2(2차, 사용자): 지난 만남 돌아보기 삭제, 목표를 맨 위로, 장소·진행 순서 나눔, 3·4묶음 합침
const E1 = '1. 만남 운영', E2 = '2. 대상자 이해', E3 = '3. 상담 연결과 그 밖의 계획';
export const EVANGELISM_FIELDS = [
  ['goal', '1) 만남 목표', 300, E1, '예: 어색함을 풀고 속마음을 나눌 만큼 가까워지기'],
  ['title', '2) 만남 제목', 100, E1, '예: 점심 식사하며 안부 나누기'],
  ['place', '3) 장소', 300, E1, '예: 12시 직장 앞 식당 → 근처 찻집'],
  ['flow', '4) 진행 순서', 1000, E1, '예: 식사하며 안부 → 찻집에서 1시간 대화 → 다음 약속'],
  ['next', '5) 다음 만남 약속', 300, E1, '예: 헤어지기 전에 다음 주 토요일 산책 날짜 잡기'],
  ['life', '1) 일상과 관심사', 1000, E2, '예: 요즘 취미, 가족 이야기, 주말을 보내는 방식'],
  ['worry', '2) 고민과 아픔', 1000, E2, '예: 직장 관계로 힘들어함 — 조언보다 먼저 충분히 듣기'],
  ['faith', '3) 신앙 배경과 생각', 1000, E2, '예: 어릴 때 교회 다닌 기억, 성경에 궁금했던 점'],
  ['barrier', '4) 부담과 걸림돌', 1000, E2, '예: 퇴근 뒤 시간이 빠듯함 — 1시간 안에 편하게 마치기'],
  ['trust', '1) 친분 쌓기와 마음 열기', 1000, E3, '예: 같은 동네라는 공통점으로 말문 열기, 내 이야기도 솔직하게'],
  ['invite', '2) 상담으로 자연스럽게 잇기', 1000, E3, '예: 마음의 평안 이야기가 나오면 성경으로 도와줄 선생님 소개'],
  ['moving', '3) 감동 주기', 1000, E3, '예: 좋아한다는 유자차와 짧은 손편지 챙기기'],
  ['helpers', '4) 협력자', 500, E3, '예: 분위기를 부드럽게 풀어 줄 협력자 동행 요청'],
  ['plan', '5) 기타 상세 계획', 3000, E3, '예: 비 오면 산책 대신 찻집, 10분 먼저 도착해 기도'],
];
// 저장·보기는 두 표의 칸을 모두 다룬다(단계가 바뀌어도 예전 날 기록이 그대로 보이게)
// recap = 12/2 첫판 칸(지금 화면엔 없음) — 이미 적은 글은 보기에 남김
export const PLAN_FIELDS = [...EVANGELISM_FIELDS, ['recap', '지난 만남 돌아보기', 1000, E1], ...LESSON_FIELDS].filter(([key], i, all) => all.findIndex(f => f[0] === key) === i);
// 11/30(사용자): 상담 아래 단계 = '전도 계획', 상담 이상 = '수업 계획' (app.html trPlanWord와 같은 기준)
export const planWordFor = stage => /^(상담|복음방|센터)/.test(stage || '') ? '수업 계획' : '전도 계획';

export const LESSON_WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
export const lessonToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

export function lessonMonth(month, move = 0) {
  const [year, number] = month.split('-').map(Number);
  if (move) return new Date(Date.UTC(year, number - 1 + move, 1)).toISOString().slice(0, 7);
  const first = new Date(Date.UTC(year, number - 1, 1)).getUTCDay();
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return {year, number, first, length};
}
