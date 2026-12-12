"""Builds the German shelf's PDFs from supabase/german-books (books.json + texts/<slug>.md).

Each book becomes public/starter-books/<slug>.pdf, laid out like the English starter books
(A5, a serif face, a title page, a linked table of contents, one chapter per page start,
page numbers at the foot, PDF bookmarks for every chapter) and ends with a short note about the
edition. The page count of every PDF is written back to books.json ("pages").

Run from the repository root:  python3 scripts/german-books/build_pdfs.py
Needs reportlab (pip install reportlab) and the Liberation fonts (fonts-liberation).
The output is deterministic for the same input (fixed creation date, invariant ids).
"""

import json
import re
import sys
from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A5
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
)
from reportlab.platypus.flowables import Flowable
from reportlab import rl_config

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "supabase" / "german-books" / "books.json"
TEXTS = ROOT / "supabase" / "german-books" / "texts"
OUT = ROOT / "public" / "starter-books"

rl_config.invariant = 1  # same bytes for the same input

FONT_DIRS = [Path("/usr/share/fonts/truetype/liberation"), Path("/usr/share/fonts/liberation")]


def font_file(name: str) -> str:
    for d in FONT_DIRS:
        if (d / name).exists():
            return str(d / name)
    sys.exit(f"missing font {name}: install fonts-liberation")


pdfmetrics.registerFont(TTFont("Serif", font_file("LiberationSerif-Regular.ttf")))
pdfmetrics.registerFont(TTFont("Serif-Bold", font_file("LiberationSerif-Bold.ttf")))
pdfmetrics.registerFont(TTFont("Serif-Italic", font_file("LiberationSerif-Italic.ttf")))
pdfmetrics.registerFont(TTFont("Serif-BoldItalic", font_file("LiberationSerif-BoldItalic.ttf")))
pdfmetrics.registerFont(TTFont("Sans-Bold", font_file("LiberationSans-Bold.ttf")))
pdfmetrics.registerFontFamily(
    "Serif", normal="Serif", bold="Serif-Bold", italic="Serif-Italic", boldItalic="Serif-BoldItalic"
)

INK = HexColor("#111111")
LINK = HexColor("#1a3fd6")

LEVEL_NAMES = {
    "A1": "Stufe A1 · Anfänger",
    "A2": "Stufe A2 · Grundlagen",
    "B1": "Stufe B1 · Mittelstufe",
}


def esc(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def read_book(slug: str):
    """Chapters as (title, [paragraphs]) from the plain markdown file."""
    chapters = []
    for line in (TEXTS / f"{slug}.md").read_text(encoding="utf-8").splitlines():
        if line.startswith("# "):
            chapters.append((line[2:].strip(), []))
        elif line.strip():
            if not chapters:
                sys.exit(f"{slug}: text before the first heading")
            chapters[-1][1].append(line.strip())
    if not chapters:
        sys.exit(f"{slug}: no chapters")
    return chapters


class Bookmark(Flowable):
    """An invisible anchor: a named destination plus an outline entry."""

    def __init__(self, key: str, title: str | None):
        super().__init__()
        self.key, self.title = key, title
        self.width = self.height = 0

    def draw(self):
        self.canv.bookmarkPage(self.key)
        if self.title:
            self.canv.addOutlineEntry(self.title, self.key, level=0, closed=False)


class TitleBlock(Flowable):
    """The centred capital title and author, like the English editions' title pages."""

    def __init__(self, title: str, author: str, width: float):
        super().__init__()
        self.title, self.author, self.width = title.upper(), author.upper(), width
        self.lines = self._wrap(self.title, 22, width)
        self.height = len(self.lines) * 26 + 40

    @staticmethod
    def _wrap(text, size, width):
        words, lines, cur = text.split(), [], ""
        for w in words:
            trial = f"{cur} {w}".strip()
            if pdfmetrics.stringWidth(trial, "Sans-Bold", size) <= width or not cur:
                cur = trial
            else:
                lines.append(cur)
                cur = w
        if cur:
            lines.append(cur)
        return lines

    def draw(self):
        c = self.canv
        c.setFillColor(INK)
        y = self.height - 22
        c.setFont("Sans-Bold", 22)
        for line in self.lines:
            c.drawCentredString(self.width / 2, y, line)
            y -= 26
        c.setFont("Sans-Bold", 12)
        author = self.author if pdfmetrics.stringWidth(self.author, "Sans-Bold", 12) <= self.width else self.author[:60]
        c.drawCentredString(self.width / 2, y - 12, author)


def styles(level: str):
    body_size = 11.5 if level in ("A1", "A2") else 10.5
    leading = body_size * 1.45
    return {
        "h1": ParagraphStyle("h1", fontName="Serif-Bold", fontSize=20, leading=26, textColor=INK, spaceAfter=10),
        "by": ParagraphStyle("by", fontName="Serif", fontSize=10, leading=14, textColor=INK, spaceAfter=24),
        "h2": ParagraphStyle("h2", fontName="Serif-Bold", fontSize=15, leading=20, textColor=INK, spaceAfter=14),
        "body": ParagraphStyle(
            "body", fontName="Serif", fontSize=body_size, leading=leading, textColor=INK,
            alignment=TA_LEFT, spaceAfter=body_size * 0.8,
        ),
        "toc": ParagraphStyle("toc", fontName="Serif", fontSize=10.5, leading=17, textColor=INK, leftIndent=14),
        "small": ParagraphStyle("small", fontName="Serif", fontSize=9.5, leading=14, textColor=INK, spaceAfter=8),
        "center": ParagraphStyle("center", fontName="Serif-Italic", fontSize=10, leading=14, alignment=TA_CENTER),
    }


def build(book: dict) -> int:
    slug, title, author, level = book["slug"], book["title"], book["author"], book["level"]
    chapters = read_book(slug)
    st = styles(level)
    width, height = A5
    margin_x, margin_top, margin_bottom = 16 * mm, 16 * mm, 18 * mm
    frame = Frame(margin_x, margin_bottom, width - 2 * margin_x, height - margin_top - margin_bottom,
                  leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)

    def footer(canvas, _doc):
        canvas.saveState()
        canvas.setFont("Serif", 8)
        canvas.setFillColor(INK)
        canvas.drawCentredString(width / 2, 9 * mm, str(canvas.getPageNumber()))
        canvas.restoreState()

    out = OUT / f"{slug}.pdf"
    doc = BaseDocTemplate(
        str(out), pagesize=A5, title=title, author=author, subject=f"Deutsch · {level}",
        creator="Uzywa", producer="Uzywa", lang="de",
        leftMargin=margin_x, rightMargin=margin_x, topMargin=margin_top, bottomMargin=margin_bottom,
    )
    doc.addPageTemplates([PageTemplate(id="page", frames=[frame], onPage=footer)])

    story = [
        Bookmark("titlepage", "Titelseite"),
        Paragraph(esc(title), st["h1"]),
        Paragraph(f"Von <b>{esc(author)}</b>.", st["by"]),
        Spacer(1, 30),
        TitleBlock(title, author, frame._width),
        Spacer(1, 40),
        Paragraph(esc(LEVEL_NAMES.get(level, f"Stufe {level}")), st["center"]),
        PageBreak(),
        Bookmark("inhalt", "Inhalt"),
        Paragraph("Inhalt", st["h2"]),
    ]
    for i, (name, _paras) in enumerate(chapters, 1):
        story.append(Paragraph(f'{i}. <a href="#ch{i}" color="#1a3fd6">{esc(name)}</a>', st["toc"]))
    story.append(Paragraph(f'{len(chapters) + 1}. <a href="#about" color="#1a3fd6">Über dieses Buch</a>', st["toc"]))

    for i, (name, paras) in enumerate(chapters, 1):
        story += [PageBreak(), Bookmark(f"ch{i}", name), Paragraph(esc(name), st["h2"])]
        story += [Paragraph(esc(p), st["body"]) for p in paras]

    words = sum(len(p.split()) for _n, ps in chapters for p in ps)
    story += [
        PageBreak(),
        Bookmark("about", "Über dieses Buch"),
        Paragraph("Über dieses Buch", st["h2"]),
        Paragraph(f"<i>{esc(title)}</i> ist ein Lesebuch für Deutschlernende, {esc(LEVEL_NAMES.get(level, level))}.", st["small"]),
        Paragraph(esc(book["edition_note"]), st["small"]),
        Paragraph(f"Länge: etwa {round(words, -1)} Wörter.", st["small"]),
        Paragraph("Für die Bibliothek von Uzywa geschrieben, 2026. Viel Spaß beim Lesen!", st["small"]),
    ]
    doc.build(story)

    pages = len(re.findall(rb"/Type\s*/Page[^s]", out.read_bytes()))
    return pages


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    for book in data["books"]:
        book["pages"] = build(book)
        print(f"{book['slug']}: {book['pages']} pages")
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
