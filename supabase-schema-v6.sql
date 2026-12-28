-- ============================================================
-- FitTrack – Schema v6: Keep bodyweight off the leaderboard  (run after v5)
-- Supabase Dashboard → SQL Editor → New Query → paste → Run
-- Safe to run more than once.
-- ============================================================

-- leaderboard_stats is readable by everyone. This trigger strips bodyweight
-- fields from every write, including writes from older cached app versions.
-- The DOTS score goes too, because bodyweight can be worked out from it.
create or replace function public.strip_leaderboard_bodyweight()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.stats := new.stats - 'bodyweight' - 'weightChangeWeek' - 'weightChangeMonth' - 'dots';
  return new;
end;
$$;

drop trigger if exists strip_leaderboard_bodyweight on public.leaderboard_stats;
create trigger strip_leaderboard_bodyweight
  before insert or update on public.leaderboard_stats
  for each row execute function public.strip_leaderboard_bodyweight();

-- Remove the values that are already stored.
update public.leaderboard_stats
set stats = stats - 'bodyweight' - 'weightChangeWeek' - 'weightChangeMonth' - 'dots';
