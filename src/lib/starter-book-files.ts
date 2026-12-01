/**
 * The PDFs of the starter shelf's 19 public-domain books (Standard Ebooks editions, the whole book
 * each, 16 MB together). They are served by the site itself from `/starter-books/<slug>.pdf`; the
 * admin's «ارفع ملفات الكتب المجانية» puts each one on its book (the same upload as «ارفع ملف
 * الكتاب»). «The Book of Five Rings» has no free English translation, so it has no file here.
 * Titles and authors are those of supabase/starter-books/books.json (a test checks they match).
 */

export type StarterFile = { slug: string; title: string; author: string };

export const STARTER_FILES: readonly StarterFile[] = [
  { slug: "the-art-of-war", title: "The Art of War", author: "Sun Tzu" },
  { slug: "meditations", title: "Meditations", author: "Marcus Aurelius" },
  { slug: "the-prince", title: "The Prince", author: "Niccolò Machiavelli" },
  { slug: "tao-te-ching", title: "Tao Te Ching", author: "Laozi" },
  {
    slug: "autobiography-of-benjamin-franklin",
    title: "The Autobiography of Benjamin Franklin",
    author: "Benjamin Franklin",
  },
  { slug: "pride-and-prejudice", title: "Pride and Prejudice", author: "Jane Austen" },
  { slug: "jane-eyre", title: "Jane Eyre", author: "Charlotte Brontë" },
  { slug: "the-great-gatsby", title: "The Great Gatsby", author: "F. Scott Fitzgerald" },
  { slug: "a-christmas-carol", title: "A Christmas Carol", author: "Charles Dickens" },
  {
    slug: "the-adventures-of-sherlock-holmes",
    title: "The Adventures of Sherlock Holmes",
    author: "Arthur Conan Doyle",
  },
  {
    slug: "the-hound-of-the-baskervilles",
    title: "The Hound of the Baskervilles",
    author: "Arthur Conan Doyle",
  },
  { slug: "dracula", title: "Dracula", author: "Bram Stoker" },
  { slug: "frankenstein", title: "Frankenstein", author: "Mary Shelley" },
  {
    slug: "the-picture-of-dorian-gray",
    title: "The Picture of Dorian Gray",
    author: "Oscar Wilde",
  },
  {
    slug: "jekyll-and-hyde",
    title: "The Strange Case of Dr. Jekyll and Mr. Hyde",
    author: "Robert Louis Stevenson",
  },
  { slug: "treasure-island", title: "Treasure Island", author: "Robert Louis Stevenson" },
  { slug: "the-time-machine", title: "The Time Machine", author: "H. G. Wells" },
  {
    slug: "alices-adventures-in-wonderland",
    title: "Alice's Adventures in Wonderland",
    author: "Lewis Carroll",
  },
  {
    slug: "the-wonderful-wizard-of-oz",
    title: "The Wonderful Wizard of Oz",
    author: "L. Frank Baum",
  },
];

export const starterFileUrl = (slug: string) => `/starter-books/${slug}.pdf`;

/** A book file the site itself serves (a starter book's), opened without a signed link. */
export function isSiteBookFile(path: string | null | undefined): boolean {
  return /^\/starter-books\/[a-z0-9-]+\.pdf$/.test(path ?? "");
}

/** Title or author in a form that ignores case, accents and punctuation. */
export function plainKey(text: string | null | undefined): string {
  return (text ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

type LibraryBook = {
  id: string;
  title: string;
  author: string | null;
  file_path: string | null;
  status?: string;
};

export type StarterRow<B extends LibraryBook = LibraryBook> = StarterFile & {
  /** The book in the library (null when it was never added or was deleted). */
  book: B | null;
  /** "ready": it has a file; "missing": no such book; "todo": the file can be added. */
  state: "ready" | "missing" | "todo";
};

/** Each starter file with its book in the library (archived books are left alone). */
export function starterRows<B extends LibraryBook>(books: readonly B[]): StarterRow<B>[] {
  const live = books.filter((b) => b.status !== "archived");
  return STARTER_FILES.map((file) => {
    const title = plainKey(file.title);
    const author = plainKey(file.author);
    const book =
      live.find((b) => plainKey(b.title) === title && plainKey(b.author) === author) ?? null;
    return { ...file, book, state: !book ? "missing" : book.file_path ? "ready" : "todo" };
  });
}
