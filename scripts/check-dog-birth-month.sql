-- All write checks roll back. No profiles are created, deleted or permanently changed.
begin;
do $$
declare dog_id uuid; actual date;
begin
  select id into dog_id from public.dogs order by created_at limit 1;
  if dog_id is null then raise exception 'No dog available for rollback-only check'; end if;
  update public.dogs set birth_month='2025-04-01', birth_month_estimated=true where id=dog_id;
  select birth_month into actual from public.dogs where id=dog_id;
  if actual <> date '2025-04-01' then raise exception 'Birth month did not persist'; end if;
  begin
    update public.dogs set birth_month='2999-01-01' where id=dog_id;
    raise exception 'Future date accepted';
  exception when raise_exception then
    if SQLERRM <> 'Birth month cannot be in the future' then raise; end if;
  end;
  begin
    update public.dogs set birth_month='2025-04-15' where id=dog_id;
    raise exception 'Non-month date accepted';
  exception when check_violation then null;
  end;
  update public.dogs set birth_month=null where id=dog_id;
  select birth_month into actual from public.dogs where id=dog_id;
  if actual is not null then raise exception 'Clearing unknown month failed'; end if;
end;
$$;
rollback;
