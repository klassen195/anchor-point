-- Optional post-grade quiz review for learners.

alter table public.quiz_settings
  add column if not exists allow_review_after_grade boolean not null default false;
