-- Library: the starter shelf's free books open from their whole PDFs at once. The site itself
-- serves them (public/starter-books/<slug>.pdf), so a book's file_path holds that address, the
-- same way its cover_path holds "/book-covers/<slug>.webp". Only books with no file yet are
-- changed (a file an admin uploaded stays), archived ones are left alone, and the file can be run
-- again safely. 19 books (The Book of Five Rings has no free English translation).

update public.books b
set file_path = '/starter-books/' || s.slug || '.pdf'
from (values
  ('the-art-of-war', 'The Art of War', 'Sun Tzu'),
  ('meditations', 'Meditations', 'Marcus Aurelius'),
  ('the-prince', 'The Prince', 'Niccolò Machiavelli'),
  ('tao-te-ching', 'Tao Te Ching', 'Laozi'),
  ('autobiography-of-benjamin-franklin', 'The Autobiography of Benjamin Franklin', 'Benjamin Franklin'),
  ('pride-and-prejudice', 'Pride and Prejudice', 'Jane Austen'),
  ('jane-eyre', 'Jane Eyre', 'Charlotte Brontë'),
  ('the-great-gatsby', 'The Great Gatsby', 'F. Scott Fitzgerald'),
  ('a-christmas-carol', 'A Christmas Carol', 'Charles Dickens'),
  ('the-adventures-of-sherlock-holmes', 'The Adventures of Sherlock Holmes', 'Arthur Conan Doyle'),
  ('the-hound-of-the-baskervilles', 'The Hound of the Baskervilles', 'Arthur Conan Doyle'),
  ('dracula', 'Dracula', 'Bram Stoker'),
  ('frankenstein', 'Frankenstein', 'Mary Shelley'),
  ('the-picture-of-dorian-gray', 'The Picture of Dorian Gray', 'Oscar Wilde'),
  ('jekyll-and-hyde', 'The Strange Case of Dr. Jekyll and Mr. Hyde', 'Robert Louis Stevenson'),
  ('treasure-island', 'Treasure Island', 'Robert Louis Stevenson'),
  ('the-time-machine', 'The Time Machine', 'H. G. Wells'),
  ('alices-adventures-in-wonderland', 'Alice''s Adventures in Wonderland', 'Lewis Carroll'),
  ('the-wonderful-wizard-of-oz', 'The Wonderful Wizard of Oz', 'L. Frank Baum')
) as s(slug, title, author)
where b.title = s.title
  and b.author = s.author
  and b.file_path is null
  and b.status <> 'archived';
