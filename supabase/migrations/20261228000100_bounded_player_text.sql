-- TASK-080: what an account writes about itself has a size and can be seen.
--
-- `profiles` and `characters` are the two tables the browser writes. An appearance is about 200 bytes,
-- and nothing stopped one of many megabytes: a few accounts could use up the space of the project. A
-- name could carry invisible characters or turn the text after it around, and the neighbours read it.
-- The browser and the room already refuse such names (displayNameSchema); this is for who skips them.

update public.characters
   set appearance = default
 where octet_length(appearance::text) > 2048;

alter table public.characters
  add constraint characters_appearance_size_check check (octet_length(appearance::text) <= 2048);

-- Control characters, invisible ones, marks that change the direction of the text, and tags.
update public.profiles
   set display_name = 'Vecino'
 where display_name ~ '[\u0001-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]';

alter table public.profiles
  add constraint profiles_display_name_visible_check
    check (display_name !~ '[\u0001-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]');
