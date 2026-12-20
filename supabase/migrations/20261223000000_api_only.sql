begin;
-- Solo el API de Parkos (y la administración local) puede usar el rol authenticated sobre
-- las tablas. La API de datos de Supabase (PostgREST, rol authenticator) queda sin filas:
-- sin esto, un usuario con su token podría cerrar sesiones a 0 o alterar su cierre de caja.
do $$
declare t text;
begin
 for t in select tablename from pg_tables where schemaname='public' and rowsecurity loop
  execute format('create policy api_only on public.%I as restrictive for all to authenticated using(session_user in (''parkos_api'',''postgres'')) with check(session_user in (''parkos_api'',''postgres''))',t);
 end loop;
end $$;
commit;
