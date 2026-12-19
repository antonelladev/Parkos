insert into public.permissions(key, description) values
  ('org.manage','Editar organización'),
  ('members.manage','Gestionar membresías'),
  ('facilities.read','Consultar instalaciones'),
  ('facilities.manage','Gestionar instalaciones'),
  ('audit.read','Consultar auditoría')
on conflict (key) do update set description = excluded.description;
