-- Bản Tin Cá Nhân — chạy 1 lần trong Supabase > SQL Editor

create table if not exists articles (
  id            text primary key,          -- hash của URL
  url           text not null,
  source        text not null,
  title_orig    text not null,
  snippet       text,
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  status        text not null default 'new', -- new | skipped | ready
  topic         text,
  importance    int,
  cluster       text,                      -- nhãn sự kiện để gộp tin trùng
  cluster_size  int default 1,
  keywords      text[] default '{}',
  follows       text[] default '{}',
  title_vi      text,
  title_en      text,
  summary_vi    jsonb,                     -- {lead, points[], numbers[], implication}
  summary_en    jsonb,
  notified      boolean default false
);
create index if not exists articles_created_idx on articles (created_at desc);
create index if not exists articles_status_idx on articles (status);

create table if not exists digests (
  id          text primary key,            -- 2026-12-04-sang | 2026-12-04-toi
  edition     text not null,               -- sang | toi
  created_at  timestamptz not null default now(),
  article_ids text[] not null default '{}',
  headline    text
);

create table if not exists events (          -- hành vi đọc
  id          bigint generated always as identity primary key,
  article_id  text references articles(id) on delete cascade,
  action      text not null,               -- open | dwell | save | unsave | dismiss | read
  value       int default 0,               -- số giây đọc với action=dwell
  ts          timestamptz not null default now()
);
create index if not exists events_ts_idx on events (ts desc);

create table if not exists saved (
  article_id  text primary key references articles(id) on delete cascade,
  saved_at    timestamptz not null default now()
);

create table if not exists follows (
  id          bigint generated always as identity primary key,
  label       text not null unique,        -- tên hiển thị, cũng là từ khóa so khớp
  query       text,                        -- truy vấn Google News (mặc định = label)
  created_at  timestamptz not null default now()
);

create table if not exists muted_keywords (
  keyword     text primary key,
  created_at  timestamptz not null default now()
);

create table if not exists push_subscriptions (
  endpoint    text primary key,
  sub         jsonb not null,
  created_at  timestamptz not null default now()
);

create table if not exists notifications (
  id          bigint generated always as identity primary key,
  kind        text not null,               -- digest | alert
  article_id  text,
  title       text,
  ts          timestamptz not null default now()
);

-- Bảo mật: chỉ tài khoản đã đăng nhập (là anh) mới đọc/ghi được.
-- Sau lần đăng nhập đầu tiên, tắt "Allow new users to sign up" trong Authentication > Providers > Email.
do $$
declare t text;
begin
  foreach t in array array['articles','digests','events','saved','follows','muted_keywords','push_subscriptions','notifications'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists owner_all on %I', t);
    execute format('create policy owner_all on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- Đối tượng theo dõi mẫu (sửa trong app)
insert into follows (label, query) values
  ('Fed', 'Federal Reserve'),
  ('Pickleball', 'pickleball'),
  ('Bóng chuyền', 'volleyball'),
  ('Cầu lông', 'badminton BWF')
on conflict do nothing;
