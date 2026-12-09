"""PDF inspection for the export checks, built on pdfplumber (MIT) instead of PyMuPDF (AGPL).

Coordinates follow PyMuPDF's convention used by the earlier checks: points, origin at the top-left of the page,
y growing downwards. pdfplumber reports the same values as x0/top/x1/bottom.
"""
from dataclasses import dataclass

import pdfplumber


@dataclass(frozen=True)
class Box:
    x0: float
    y0: float
    x1: float
    y1: float

    @property
    def width(self):
        return self.x1 - self.x0

    @property
    def height(self):
        return self.y1 - self.y0


@dataclass(frozen=True)
class Drawing:
    """A vector path: rectangles, lines and curves alike.

    kind is PyMuPDF's drawing type: 's' stroked only, 'f' filled only, 'fs' filled and stroked.
    """
    rect: Box
    kind: str
    width: float
    color: tuple


def _color(value):
    if value is None:
        return ()
    if isinstance(value, (int, float)):
        return (float(value),) * 3
    value = tuple(float(v) for v in value)
    return value * 3 if len(value) == 1 else value


def drawings(page):
    """Every vector path on a pdfplumber page, like PyMuPDF's page.get_drawings()."""
    rows = []
    for obj in [*page.rects, *page.lines, *page.curves]:
        stroke, fill = bool(obj.get('stroke')), bool(obj.get('fill'))
        kind = ('f' if fill else '') + ('s' if stroke else '')
        if not kind:
            continue
        rows.append(Drawing(Box(obj['x0'], obj['top'], obj['x1'], obj['bottom']), kind if kind != 'sf' else 'fs',
                            float(obj.get('linewidth') or 0), _color(obj.get('stroking_color')) if stroke else ()))
    return rows


def page_text(page):
    """Text in the PDF's drawing order, like PyMuPDF's page.get_text().

    pdfplumber's extract_text() orders by visual line, which interleaves a wrapped question with the
    "□ 동의 □ 미동의" boxes beside it; the characters themselves keep the content-stream order.
    The checks compare text with all whitespace removed, so only the order of visible characters matters.
    """
    return ''.join(char['text'] for char in page.chars)


def search(page, needle):
    """Boxes of each literal occurrence of needle, like PyMuPDF's page.search_for()."""
    return [Box(m['x0'], m['top'], m['x1'], m['bottom']) for m in page.search(needle, regex=False, case=True)]


def spans(pdf):
    """Runs of text with one size and fill colour, like the spans of PyMuPDF's get_text('dict')."""
    rows = []
    for page in pdf.pages:
        for word in page.extract_words(keep_blank_chars=True, use_text_flow=True, extra_attrs=['size', 'non_stroking_color']):
            rows.append({'text': word['text'], 'size': float(word['size']), 'color': _color(word['non_stroking_color'])})
    return rows


def render(page, path, zoom=1.0):
    """Save a PNG of the page at zoom × 72 dpi, like PyMuPDF's get_pixmap(matrix=Matrix(zoom, zoom))."""
    page.to_image(resolution=72 * zoom).save(path)


def open_pdf(path):
    return pdfplumber.open(path)
