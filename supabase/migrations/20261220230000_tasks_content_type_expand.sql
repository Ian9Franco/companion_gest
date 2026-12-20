-- Alinear el check de content_type con los tipos del planificador en la app (Foto, Reel, etc.).

alter table public.tasks drop constraint if exists tasks_content_type_check;

alter table public.tasks add constraint tasks_content_type_check check (
  content_type in (
    'Flyer',
    'Foto',
    'Video',
    'Diseño',
    'Carrusel',
    'Álbum',
    'Album',
    'Carta',
    'Emailing',
    'Mailing',
    'Web',
    'Reel',
    'Historia',
    'Infografía',
    'Anuncio',
    'Podcast',
    'Presentación',
    'Logo',
    'Otro'
  )
);