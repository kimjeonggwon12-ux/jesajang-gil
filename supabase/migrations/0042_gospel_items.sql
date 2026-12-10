-- 2026-12-09(사용자): 복음방 필수 과목 6개 과 = 과목마다 방. 서브 탭(강의 영상·실전 PPT·실전 교안·멘트·관련 영상·교육 가이드)에 시리즈로 올림.
-- 파일은 비공개 R2(gospel/…) — 표엔 열쇠·이름·크기만. 올리기 = 교육부·전도부, 보기·내려받기 = 교사·관리자(서버 action gospel.js).
create table if not exists gospel_items (
  id         bigserial primary key,
  item_id    text unique not null,
  lesson     int  not null check (lesson between 1 and 6),
  kind       text not null check (kind in ('video','ppt','plan','ment','rel','guide')),
  title      text not null default '',
  body       text not null default '',
  link       text not null default '',
  file_key   text not null default '',
  file_name  text not null default '',
  file_size  bigint not null default 0,
  status     text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists gospel_items_lesson on gospel_items (lesson, kind, id);
alter table gospel_items enable row level security;
