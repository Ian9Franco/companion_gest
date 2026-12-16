-- Solo referencias internas. Los nombres y rutas se resuelven bajo los permisos actuales.
begin;
alter table public.tasks add column if not exists drive_refs text[] not null default '{}';
alter table public.tasks add constraint tasks_drive_refs_valid check (
  array_ndims(drive_refs) = 1 and
  (cardinality(drive_refs)=0 or array_to_string(drive_refs,',','!') ~
   '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})?(,[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})?)*$')
);
commit;
