-- SmartStudy Migration 005: strict University -> Course -> Year -> Semester modules
-- Additive only. Does not recreate or modify migrations 003 or 004.
begin;

-- A course must be uniquely addressable together with its owning university.
create unique index if not exists courses_id_university_id_key
  on public.courses (id, university_id);

-- Store the university on each unit so the database can enforce the full hierarchy.
alter table public.units
  add column if not exists university_id uuid;

update public.units u
set university_id = c.university_id
from public.courses c
where c.id = u.course_id
  and u.university_id is distinct from c.university_id;

-- Legacy NULLs are assigned to the first module slot. The live audit found no
-- NULL/out-of-range values, but these updates make the migration safe for legacy rows.
update public.units
set year_of_study = case
  when year_of_study between 1 and 4 then year_of_study
  else 1
end
where year_of_study is null or year_of_study not between 1 and 4;

update public.units
set semester = case
  when semester between 1 and 2 then semester
  else 1
end
where semester is null or semester not between 1 and 2;

alter table public.units
  alter column university_id set not null,
  alter column year_of_study set default 1,
  alter column year_of_study set not null,
  alter column semester set default 1,
  alter column semester set not null;

-- Replace the earlier wider ranges (year 1-10, semester 1-4).
alter table public.units drop constraint if exists units_year_of_study_check;
alter table public.units drop constraint if exists units_semester_check;

alter table public.units
  add constraint units_year_of_study_check
    check (year_of_study between 1 and 4),
  add constraint units_semester_check
    check (semester between 1 and 2);

-- Retain the existing course_id FK and additionally enforce that the selected
-- university is exactly the university which owns that course.
alter table public.units
  drop constraint if exists units_course_university_fkey;

alter table public.units
  add constraint units_course_university_fkey
  foreign key (course_id, university_id)
  references public.courses (id, university_id)
  on update cascade
  on delete cascade;

create index if not exists units_module_lookup_idx
  on public.units (course_id, year_of_study, semester, position);

create index if not exists units_university_module_lookup_idx
  on public.units (university_id, course_id, year_of_study, semester, position);

commit;
