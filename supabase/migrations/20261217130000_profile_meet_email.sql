-- Email opcional para invitaciones Google Meet (distinto del email de login en auth/profiles.email)
alter table public.profiles
  add column if not exists meet_email text;

comment on column public.profiles.meet_email is
  'Gmail/Google opcional para invitaciones Meet; si es null se usa profiles.email';

update public.profiles
set meet_email = 'fangermarketing@gmail.com'
where id = 'bcaf312f-863f-4446-bab7-9423bb7da1e0'
  and meet_email is null;