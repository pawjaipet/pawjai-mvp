begin;

alter table public.dogs add column birth_month date;
alter table public.dogs add column birth_month_estimated boolean not null default true;
alter table public.dogs add constraint dogs_birth_month_first_day check
  (birth_month is null or (extract(day from birth_month) = 1 and birth_month >= date '1900-01-01'));
comment on column public.dogs.birth_month is 'Canonical birth month, encoded as first day only; not a claim about birthday. Age is calculated at read time.';
comment on column public.dogs.age_months is 'Deprecated legacy age snapshot. Do not use for matching/display; calculate from birth_month.';

create schema if not exists private;
-- Preserve original age, timestamp and birth traits for review/rollback without exposing a new public API.
create table private.dog_birth_month_backfill_20261124 as
select d.id, d.age_months, d.created_at, d.updated_at,
  (select jsonb_agg(jsonb_build_object('value', t.trait_value)) from public.dog_traits t where t.dog_id=d.id and t.trait_type='birth_date') as birth_traits
from public.dogs d;
revoke all on private.dog_birth_month_backfill_20261124 from public, anon, authenticated;

-- Existing date traits take precedence over upload-age estimates. Keep the original traits intact.
with known as (
  select dog_id, min(left(trait_value,7) || '-01')::date as month
  from public.dog_traits
  where trait_type='birth_date' and trait_value ~ '^[12][0-9]{3}-(0[1-9]|1[0-2])-[0-9]{2}$'
  group by dog_id having count(distinct left(trait_value,7))=1
)
update public.dogs d set birth_month=k.month
from known k where k.dog_id=d.id and k.month <= date_trunc('month', now() at time zone 'Asia/Bangkok')::date;

update public.dogs d set birth_month=(date_trunc('month', d.created_at at time zone 'Asia/Bangkok') - make_interval(months => d.age_months))::date
where birth_month is null and age_months is not null
  and not exists(select 1 from public.dog_traits t where t.dog_id=d.id and t.trait_type='birth_date');

-- Old open forms/importers can still submit age while the UI release rolls out.
create or replace function private.normalize_dog_birth_month() returns trigger
language plpgsql set search_path='' as $$
begin
  if TG_OP='INSERT' and NEW.birth_month is null and NEW.age_months is not null then
    NEW.birth_month := (date_trunc('month', NEW.created_at at time zone 'Asia/Bangkok') - make_interval(months => NEW.age_months))::date;
    NEW.birth_month_estimated := true;
  end if;
  if TG_OP='UPDATE' and NEW.age_months is distinct from OLD.age_months
      and NEW.birth_month is not distinct from OLD.birth_month then
    -- A legacy client deliberately changed its age estimate today.
    NEW.birth_month := case when NEW.age_months is null then null else
      (date_trunc('month', now() at time zone 'Asia/Bangkok') - make_interval(months => NEW.age_months))::date end;
    NEW.birth_month_estimated := true;
  end if;
  if NEW.birth_month > date_trunc('month', now() at time zone 'Asia/Bangkok')::date then
    raise exception 'Birth month cannot be in the future';
  end if;
  return NEW;
end;
$$;
revoke all on function private.normalize_dog_birth_month() from public, anon, authenticated;
create trigger normalize_dog_birth_month before insert or update on public.dogs
for each row execute function private.normalize_dog_birth_month();
commit;
