-- Clear the content of the English and German lessons, so new lessons can be made from zero.
--
-- The deletion is permanent.
--
-- Removed (only for books whose target language is 'en' or 'de'):
--   * the lessons, and with them (on delete cascade): slides, lesson contents, runs and item
--     results, learner progress and stars, lesson files and links, study actions
--   * the PDF grammar guides of those books
-- Kept: languages, books and their page text, path stops (exercises / resources) and their order,
-- and every file already stored in the buckets (they just stop being referenced).
-- The "taught" bookmark of those books goes back to page 0, so a book can be taught from its start.

-- Before: how many lessons will go.
select c.target_language as language, count(l.id) as lessons_before
from public.rita_curricula c
left join public.rita_lessons l on l.curriculum_id = c.id
where c.target_language in ('en', 'de')
group by c.target_language
order by c.target_language;

delete from public.rita_lessons l
using public.rita_curricula c
where l.curriculum_id = c.id
  and c.target_language in ('en', 'de');

delete from public.rita_lesson_guides g
using public.rita_curricula c
where g.curriculum_id = c.id
  and c.target_language in ('en', 'de');

update public.rita_curricula
set taught_cursor = 0
where target_language in ('en', 'de')
  and taught_cursor <> 0;

-- After: must show 0 lessons and 0 guides for both languages.
select c.target_language as language,
       (select count(*) from public.rita_lessons l where l.curriculum_id = c.id) as lessons_after,
       (select count(*) from public.rita_lesson_guides g where g.curriculum_id = c.id) as guides_after
from public.rita_curricula c
where c.target_language in ('en', 'de')
order by c.target_language;