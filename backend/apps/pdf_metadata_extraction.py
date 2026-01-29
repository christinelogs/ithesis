"""
PDF metadata extraction for Upload Thesis auto-fill.

Constraints:
- Backend-only parsing (no external services)
- Strict rule-based parsing
- Do not fabricate values; return empty strings when missing/uncertain
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from PyPDF2 import PdfReader


ABSTRACT_MAX_WORDS = 300


@dataclass(frozen=True)
class ExtractedThesisFields:
    authors: str = ""
    authors_list: Tuple[str, ...] = ()
    title: str = ""
    abstract: str = ""
    adviser: str = ""
    department_code: str = ""
    debug: Optional[Dict[str, object]] = None

    def as_dict(self) -> Dict[str, str]:
        data: Dict[str, object] = {
            "authors": self.authors,
            "authors_list": list(self.authors_list),
            "title": self.title,
            "abstract": self.abstract,
            "adviser": self.adviser,
            "department_code": self.department_code,
        }
        if self.debug:
            # Debug must never include raw PDF text; only safe diagnostics (counts/flags/marker indices).
            data["debug"] = self.debug
        return data  # type: ignore[return-value]


_RE_MULTI_SPACE = re.compile(r"[ \t]+")
_RE_WORD = re.compile(r"\S+")
_RE_ALPHA = re.compile(r"[A-Za-z]")
_RE_LONG_ALPHA_RUN = re.compile(r"[A-Za-z]{25,}")
_RE_SPACE_BEFORE_PUNCT = re.compile(r"\s+([,.;:!?])")
_RE_SPACE_AFTER_OPEN_PAREN = re.compile(r"([\(\[\{])\s+")
_RE_MISSING_SPACE_AFTER_SENTENCE_PUNCT = re.compile(r"([.!?])([A-Za-z])")
_RE_MISSING_SPACE_AFTER_PUNCT = re.compile(r"([,;:])([A-Za-z])")


def _clean_line(line: str) -> str:
    line = line.replace("\u00a0", " ")  # NBSP
    line = _RE_MULTI_SPACE.sub(" ", line)
    return line.strip()


def _split_lines_preserve_blanks(text: str) -> List[str]:
    # Normalize newlines
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    return [_clean_line(l) for l in text.split("\n")]


def _upper_alpha_only(s: str) -> str:
    return re.sub(r"[^A-Z]", "", s.upper())


def _word_count(text: str) -> int:
    return len(_RE_WORD.findall(text.strip()))


def trim_to_max_words(text: str, max_words: int = ABSTRACT_MAX_WORDS) -> str:
    words = _RE_WORD.findall(text.strip())
    if len(words) <= max_words:
        return text.strip()
    return " ".join(words[:max_words]).strip()


def _space_ratio(text: str) -> float:
    """
    Heuristic quality metric for PDF extraction:
    Some PDFs yield text with almost no spaces (e.g., "Thisstudyassessed..."), which breaks parsing.
    """
    if not text:
        return 0.0
    letters = len(_RE_ALPHA.findall(text))
    if letters <= 0:
        return 0.0
    spaces = text.count(" ")
    return spaces / max(1, letters)


def _looks_garbled_no_space_text(text: str) -> bool:
    """
    Detect PyPDF2 outputs that are "text-like" but have unrealistic spacing.
    If true, we should try pdftotext (-layout) even if PyPDF2 returned plenty of characters.
    """
    if not text:
        return False
    # Only apply to sufficiently long text so short headings aren't penalized.
    if len(text) < 200:
        return False
    sr = _space_ratio(text)
    if sr < 0.08:
        return True
    # Also treat repeated long alpha runs as suspicious (often indicates missing word boundaries).
    if len(_RE_LONG_ALPHA_RUN.findall(text)) >= 3:
        return True
    return False


def normalize_extracted_paragraph_text(text: str) -> str:
    """
    Normalize extracted block text for user display and downstream parsing.
    Goals:
    - Preserve paragraph breaks (blank lines)
    - Join hard-wrapped lines into paragraphs
    - Normalize whitespace and common punctuation spacing issues
    """
    if not isinstance(text, str):
        return ""
    text = text.replace("\u00a0", " ")
    text = text.replace("\r\n", "\n").replace("\r", "\n")

    # Split lines while preserving blank lines
    raw_lines = text.split("\n")
    lines: List[str] = []
    for l in raw_lines:
        cleaned = _clean_line(l)
        # Preserve blank lines as paragraph separators
        if cleaned == "":
            lines.append("")
        else:
            lines.append(cleaned)

    paragraphs: List[str] = []
    current_parts: List[str] = []

    def _flush():
        if not current_parts:
            return
        paragraphs.append(" ".join(current_parts).strip())
        current_parts.clear()

    for line in lines:
        if line == "":
            _flush()
            continue
        if not current_parts:
            current_parts.append(line)
            continue

        prev = current_parts[-1]
        # De-hyphenate common line-break hyphenation: "inter-" + "national" -> "international"
        if prev.endswith("-") and line and line[0].islower():
            current_parts[-1] = prev[:-1] + line
        else:
            current_parts.append(line)

    _flush()

    normalized_paragraphs: List[str] = []
    for p in paragraphs:
        p = _RE_MULTI_SPACE.sub(" ", p).strip()
        # Remove spaces before punctuation: "word ." -> "word."
        p = _RE_SPACE_BEFORE_PUNCT.sub(r"\1", p)
        # Remove spaces after opening brackets: "( word" -> "(word"
        p = _RE_SPACE_AFTER_OPEN_PAREN.sub(r"\1", p)
        # Insert missing spaces after punctuation where followed by a letter.
        # This avoids breaking decimals like "3.14" (next char isn't a letter).
        p = _RE_MISSING_SPACE_AFTER_SENTENCE_PUNCT.sub(r"\1 \2", p)
        p = _RE_MISSING_SPACE_AFTER_PUNCT.sub(r"\1 \2", p)
        normalized_paragraphs.append(p)

    return "\n\n".join([p for p in normalized_paragraphs if p]).strip()


_MIN_TEXT_CHARS_FOR_PARSE = 80


@lru_cache(maxsize=1)
def _resolve_pdftotext_path() -> Optional[str]:
    """
    Resolve a pdftotext executable path.
    - Prefer system pdftotext if present
    - Fallback to the vendored Poppler in the repo (Windows)
    """
    system_path = shutil.which("pdftotext")
    if system_path:
        return system_path

    here = Path(__file__).resolve()
    exe_name = "pdftotext.exe" if os.name == "nt" else "pdftotext"
    for parent in here.parents:
        candidate = parent / "poppler-25.07.0" / "Library" / "bin" / exe_name
        if candidate.exists():
            return str(candidate)
    return None


def _extract_text_with_pdftotext(file_obj, *, max_pages: int, debug: Optional[Dict[str, object]] = None) -> str:
    exe = _resolve_pdftotext_path()
    if not exe:
        if debug is not None:
            debug["pdftotext_available"] = False
        return ""

    if debug is not None:
        debug["pdftotext_available"] = True
        debug["pdftotext_path"] = "resolved"  # do not expose filesystem paths

    # Write PDF to a temp file (pdftotext needs a file path)
    tmp_path = None
    try:
        try:
            file_obj.seek(0)
        except Exception:
            pass

        with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as tmp:
            tmp_path = tmp.name
            # UploadedFile supports chunks(); fall back to read()
            if hasattr(file_obj, "chunks"):
                for chunk in file_obj.chunks():
                    tmp.write(chunk)
            else:
                tmp.write(file_obj.read())

        # Extract first N pages to stdout
        cmd = [
            exe,
            "-f",
            "1",
            "-l",
            str(max_pages),
            "-layout",
            tmp_path,
            "-",
        ]
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=20,
            check=False,
        )
        out = (proc.stdout or "").strip()
        if debug is not None:
            debug["pdftotext_returncode"] = proc.returncode
            debug["pdftotext_chars"] = len(out)
        if proc.returncode == 0 and out:
            if debug is not None:
                debug["extractor"] = "pdftotext"
            return out
        return ""
    except Exception as e:
        if debug is not None:
            debug["pdftotext_error"] = type(e).__name__
        return ""
    finally:
        if tmp_path:
            try:
                os.remove(tmp_path)
            except Exception:
                pass


def extract_text_from_pdf(file_obj, *, max_pages: int = 10, debug: Optional[Dict[str, object]] = None) -> str:
    """
    Extract text from a PDF using PyPDF2.
    Note: PDF text extraction is inherently imperfect; we keep this conservative and
    rely on strict parsing rules to avoid fabricating data.
    """
    try:
        # Ensure we're reading from the beginning (Django upload handlers may have advanced the cursor)
        try:
            file_obj.seek(0)
        except Exception:
            pass
        reader = PdfReader(file_obj)
    except Exception:
        # If PyPDF2 fails outright, try pdftotext fallback.
        text = _extract_text_with_pdftotext(file_obj, max_pages=max_pages, debug=debug)
        if debug is not None and "extractor" not in debug:
            debug["extractor"] = "none"
        return text

    pages = []
    try:
        for i, page in enumerate(reader.pages):
            if i >= max_pages:
                break
            try:
                pages.append(page.extract_text() or "")
            except Exception:
                pages.append("")
    except Exception:
        return ""

    text = "\n".join(pages).strip()
    if debug is not None:
        debug["pypdf2_chars"] = len(text)
        debug["pypdf2_space_ratio"] = round(_space_ratio(text), 4) if text else 0.0

    # Fallback for PDFs where PyPDF2 returns too little/garbled text (common despite selectable text)
    if len(text) < _MIN_TEXT_CHARS_FOR_PARSE:
        fallback = _extract_text_with_pdftotext(file_obj, max_pages=max_pages, debug=debug)
        if fallback and len(fallback) >= len(text):
            return fallback

    # Fallback for PDFs where PyPDF2 returns lots of characters but has broken spacing
    # (e.g., "Thisstudyassessed..." with almost no spaces).
    if _looks_garbled_no_space_text(text):
        fallback = _extract_text_with_pdftotext(file_obj, max_pages=max_pages, debug=debug)
        if fallback:
            # Prefer fallback if it looks healthier, or if it is comparable size.
            if not _looks_garbled_no_space_text(fallback) or len(fallback) >= int(len(text) * 0.70):
                if debug is not None:
                    debug["fallback_reason"] = "pypdf2_garbled_spacing"
                    debug["pdftotext_space_ratio"] = round(_space_ratio(fallback), 4)
                return fallback

    if debug is not None and "extractor" not in debug:
        debug["extractor"] = "pypdf2"
    return text


def _looks_like_section_heading(line: str) -> bool:
    """
    Detect likely section headings (e.g., INTRODUCTION, CHAPTER 1, REFERENCES).
    We intentionally keep this strict to avoid cutting the abstract too early.
    """
    if not line:
        return False
    if len(line) < 3 or len(line) > 80:
        return False
    # Headings are typically all-caps; reject anything with lowercase letters.
    if re.search(r"[a-z]", line):
        return False
    if line.endswith("."):
        return False
    # Must contain at least one letter
    if not re.search(r"[A-Z]", line):
        return False
    # Too many words is unlikely a heading
    words = re.findall(r"[A-Z0-9]+", line)
    if len(words) > 8:
        return False
    return True


_STOPLINE_PATTERNS = [
    # Institution / boilerplate commonly present on cover pages
    r"BATANGAS\s+STATE\s+UNIVERSITY",
    r"THE\s+NATIONAL\s+ENGINEERING\s+UNIVERSITY",
    r"\bTNEU\b",
    r"\bLIPA\b",
    r"\bCAMPUS\b",
    r"\bCOLLEGE\b",
    r"\bDEPARTMENT\b",
    r"\bLIBRARY\b",
    r"\bA\s+THESIS\b",
    r"\bTHESIS\b\s+(PAPER|MANUSCRIPT)?",
    r"\bA\s+CAPSTONE\s+PROJECT\b",
    r"\bCAPSTONE\s+PROJECT\b",
    r"\bPRESENTED\s+TO\b",
    r"\bIN\s+PARTIAL\s+FULFILLMENT\b",
    r"\bIN\s+PARTIAL\s+FULFILLMENT\b",
    r"\bSUBMITTED\b",
    r"\bPRESENTED\b",
    r"\bBACHELOR\b",
    r"\bMASTER\b",
    r"\bDEGREE\b",
    r"\bREQUIREMENTS\b",
    r"\bSCHOOL\s+YEAR\b",
    r"\bADVISER\b",
    r"\bADVISOR\b",
]
_RE_STOPLINE = re.compile("|".join(_STOPLINE_PATTERNS), re.IGNORECASE)

_TITLE_STOPLINE_PATTERNS = [
    # Title-specific boilerplate markers. Keep this tighter than _RE_STOPLINE
    # so we don't reject valid titles containing words like "college", "university", or "lipa".
    r"BATANGAS\s+STATE\s+UNIVERSITY",
    r"THE\s+NATIONAL\s+ENGINEERING\s+UNIVERSITY",
    r"\bTNEU\b",
    r"\bA\s+THESIS\b",
    r"\bA\s+CAPSTONE\s+PROJECT\b",
    r"\bCAPSTONE\s+PROJECT\b",
    r"\bTHESIS\b\s+(PAPER|MANUSCRIPT)?",
    r"\bPRESENTED\s+TO\b",
    r"\bIN\s+A?\s*PARTIAL\s+FULFILLMENT\b",
    r"\bSUBMITTED\b",
    r"\bREQUIREMENTS\b",
    r"\bSCHOOL\s+YEAR\b",
    r"\bADVISER\b",
    r"\bADVISOR\b",
]
_RE_TITLE_STOPLINE = re.compile("|".join(_TITLE_STOPLINE_PATTERNS), re.IGNORECASE)

_RE_MONTH_YEAR = re.compile(
    r"\b(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)\b\s*,?\s*\b(19|20)\d{2}\b",
    re.IGNORECASE,
)
_RE_YEAR_ONLY = re.compile(r"\b(19|20)\d{2}\b")
_RE_NAME_TOKEN = re.compile(r"^[A-Z][A-Z'\-]*\.?$", re.IGNORECASE)


def _is_likely_title_continuation_line(line: str) -> bool:
    """
    Accept short continuation lines that belong to a multi-line title.
    Example: "Usage Monitoring" (2 words) should be included when it follows a strong title line.
    """
    if not line:
        return False
    if len(line) < 4 or len(line) > 140:
        return False
    if _RE_TITLE_STOPLINE.search(line):
        return False
    if not re.search(r"[A-Za-z]", line):
        return False
    # Continuation lines are often short
    if len(line.split()) > 6:
        return False
    # Exclude obvious institution-only lines
    if re.fullmatch(r"BATANGAS\s+STATE\s+UNIVERSITY", line.strip(), flags=re.IGNORECASE):
        return False
    if re.fullmatch(r"THE\s+NATIONAL\s+ENGINEERING\s+UNIVERSITY", line.strip(), flags=re.IGNORECASE):
        return False
    return True


def _join_title_lines(block: List[str]) -> str:
    """
    Join title lines into a single string, handling common hyphenation at line breaks.
    """
    parts: List[str] = []
    for line in block:
        line = _clean_line(line)
        if not line:
            continue
        if parts:
            prev = parts[-1]
            # De-hyphenate only when a word was broken across lines (e.g., "inter-" + "national")
            if prev.endswith("-") and line and line[0].islower():
                parts[-1] = prev[:-1] + line
                continue
        parts.append(line)
    return " ".join(parts).strip()


def _is_likely_author_name_line(line: str) -> bool:
    """
    Conservative detector for author name lines when no explicit "BY" label exists.
    Intended for cover pages: short, name-like lines near the bottom.
    """
    if not line:
        return False
    if len(line) < 4 or len(line) > 80:
        return False
    if _RE_STOPLINE.search(line):
        return False
    # Avoid dates / IDs
    if _RE_YEAR_ONLY.search(line):
        return False
    if re.search(r"\d", line):
        return False
    # Avoid label-like lines
    if re.fullmatch(r"(BY|BY:)\s*", line.strip(), flags=re.IGNORECASE):
        return False
    if re.search(r"\b(ADVISER|ADVISOR)\b", line, flags=re.IGNORECASE):
        return False

    tokens = [t for t in re.split(r"\s+", line.strip()) if t]
    if len(tokens) < 2 or len(tokens) > 7:
        return False
    if not re.search(r"[A-Za-z]", line):
        return False

    # Each token should look like a name segment / initial / suffix.
    allowed_suffixes = {"JR", "SR", "II", "III", "IV", "V"}
    for tok in tokens:
        cleaned = re.sub(r"[(),]", "", tok)
        upper = cleaned.upper().rstrip(".")
        if upper in allowed_suffixes:
            continue
        # Allow initials like "D." or "A."
        if len(upper) == 1 and cleaned.endswith("."):
            continue
        # Allow "D." where token is 2 incl '.'
        if len(cleaned) <= 2 and cleaned.endswith(".") and cleaned[0].isalpha():
            continue
        if not _RE_NAME_TOKEN.match(cleaned):
            return False

    # Reject if it looks like a long phrase rather than names
    lower = line.lower()
    if any(k in lower for k in ["presented", "faculty", "requirements", "partial", "fulfillment", "degree", "thesis", "capstone"]):
        return False

    return True


def _find_month_year_index(lines: List[str], max_scan: int = 600) -> Optional[int]:
    for i, line in enumerate(lines[:max_scan]):
        if line and _RE_MONTH_YEAR.search(line):
            return i
    return None


def _extract_authors_list_without_by(lines: List[str]) -> List[str]:
    """
    Fallback author extraction for formats without an explicit "BY" label.
    Strategy:
    - Prefer a tight author block near the bottom, commonly above the MONTH YEAR line.
    - Otherwise, choose the best-looking contiguous name block on the cover page.
    """
    search_lines = lines[:500]

    # 1) Anchor on the month/year line if present.
    date_idx = _find_month_year_index(search_lines, max_scan=len(search_lines))
    if date_idx is not None:
        collected: List[str] = []
        started = False
        for j in range(date_idx - 1, max(-1, date_idx - 45), -1):
            nxt = search_lines[j]
            if not nxt:
                if started and collected:
                    break
                continue
            if _is_likely_author_name_line(nxt):
                started = True
                collected.append(_clean_line(nxt).upper())
                if len(collected) >= 6:
                    break
                continue
            # Stop once we've started and hit a non-name line
            if started:
                break
        if collected:
            collected.reverse()
            return collected

    # 2) Best contiguous block heuristic (prefer later blocks).
    best: List[str] = []
    best_score = -1
    for i in range(0, len(search_lines)):
        if not _is_likely_author_name_line(search_lines[i]):
            continue
        block: List[str] = []
        for j in range(i, min(i + 10, len(search_lines))):
            line = search_lines[j]
            if not line:
                break
            if _is_likely_author_name_line(line):
                block.append(_clean_line(line).upper())
                if len(block) >= 6:
                    break
            else:
                break
        if len(block) < 2:
            continue
        # Score: prefer longer blocks and blocks closer to the bottom
        score = (len(block) * 100) + i
        if score > best_score:
            best_score = score
            best = block

    if best:
        # If only one line and it contains " AND ", split conservatively.
        if len(best) == 1 and re.search(r"\s+AND\s+", best[0], flags=re.IGNORECASE):
            parts = re.split(r"\s+AND\s+", best[0], flags=re.IGNORECASE)
            parts = [p.strip() for p in parts if p.strip()]
            if len(parts) >= 2 and all(len(p.split()) >= 2 for p in parts):
                return [p.upper() for p in parts]
        return best

    return []


def _is_likely_title_line(line: str) -> bool:
    if not line:
        return False
    if len(line) < 12 or len(line) > 220:
        return False
    if _RE_TITLE_STOPLINE.search(line):
        return False
    if not re.search(r"[A-Za-z]", line):
        return False
    if len(line.split()) < 3:
        return False
    # Avoid obvious institution-only lines; keep this conservative so titles that mention locations
    # (e.g., "... LIPA") are not rejected.
    if re.fullmatch(r"BATANGAS\s+STATE\s+UNIVERSITY", line.strip(), flags=re.IGNORECASE):
        return False
    if re.fullmatch(r"THE\s+NATIONAL\s+ENGINEERING\s+UNIVERSITY", line.strip(), flags=re.IGNORECASE):
        return False
    return True


def _find_first_index(lines: List[str], pattern: str, max_scan: int = 250) -> Optional[int]:
    rx = re.compile(pattern, re.IGNORECASE)
    for i, line in enumerate(lines[:max_scan]):
        if line and rx.search(line):
            return i
    return None


def _extract_authors(lines: List[str]) -> str:
    """
    Extract author/s via a conservative "BY" block on the cover page.
    Returns uppercase text, or empty string if not confidently found.
    """
    # Work on the first chunk of lines where author/title are most likely.
    search_lines = lines[:200]

    for i, line in enumerate(search_lines):
        u = _upper_alpha_only(line)
        if u == "BY" or line.strip().upper().startswith("BY:") or line.strip().upper() == "BY":
            collected: List[str] = []
            # collect next non-empty lines until blank or likely boilerplate/heading
            for j in range(i + 1, min(i + 12, len(search_lines))):
                nxt = search_lines[j]
                if not nxt:
                    if collected:
                        break
                    continue
                if _RE_STOPLINE.search(nxt):
                    break
                if _looks_like_section_heading(nxt):
                    break
                # Guard: if line is too long, it's probably not an author line
                if len(nxt) > 120:
                    break
                collected.append(nxt)
                # If we see commas, likely multiple authors on one line; stop early.
                if "," in nxt and len(collected) >= 1:
                    # Allow a second line if it looks like continuation (rare)
                    pass
            raw = " ".join(collected).strip()
            # Confidence: must have at least 2 words and some letters
            if raw and len(raw.split()) >= 2 and re.search(r"[A-Za-z]", raw):
                return raw.upper()
            return ""

    return ""


def _extract_authors_list(lines: List[str]) -> List[str]:
    """
    Extract authors as a list based on a "By" marker.

    Handles formats where each author is on a separate line (common on cover pages),
    and avoids splitting on commas because names can be "LAST, FIRST M."
    """
    search_lines = lines[:300]
    by_idx: Optional[int] = None
    for i, line in enumerate(search_lines):
        u = _upper_alpha_only(line)
        if u == "BY" or line.strip().upper().startswith("BY:") or line.strip().upper() == "BY":
            by_idx = i
            break
    if by_idx is None:
        return _extract_authors_list_without_by(lines)

    collected: List[str] = []
    for j in range(by_idx + 1, min(by_idx + 20, len(search_lines))):
        nxt = search_lines[j]
        if not nxt:
            if collected:
                break
            continue
        # Stop at adviser label/name blocks or boilerplate
        if re.fullmatch(r"ADVISER\s*:?", nxt.strip(), flags=re.IGNORECASE):
            break
        if _RE_STOPLINE.search(nxt):
            break
        if _looks_like_section_heading(nxt):
            break
        if len(nxt) > 120:
            break
        collected.append(nxt)

    authors: List[str] = []
    for raw in collected:
        name = _clean_line(raw)
        if not name:
            continue
        if len(name.split()) < 2:
            continue
        if not re.search(r"[A-Za-z]", name):
            continue
        if re.search(r"\bCOLLEGE\b|\bDEPARTMENT\b", name, flags=re.IGNORECASE):
            continue
        authors.append(name.upper())

    # If only one line and it contains " AND " between two names, split conservatively.
    if len(authors) == 1 and re.search(r"\s+AND\s+", authors[0], flags=re.IGNORECASE):
        parts = re.split(r"\s+AND\s+", authors[0], flags=re.IGNORECASE)
        parts = [p.strip() for p in parts if p.strip()]
        if len(parts) >= 2 and all(len(p.split()) >= 2 for p in parts):
            return [p.upper() for p in parts]

    return authors


def _extract_title(lines: List[str], debug: Optional[Dict[str, object]] = None) -> str:
    """
    Extract thesis title conservatively from the cover page.
    Heuristic: choose a likely title block before the "BY" line, excluding boilerplate.
    Returns ALL CAPS title, or empty string if uncertain.
    """
    # Tighter matcher for typical thesis cover pages:
    # Header (university/college) -> TITLE -> "A Capstone Project..." -> By -> Authors
    search_lines = lines[:250]

    by_idx = _find_first_index(search_lines, r"^\s*BY\s*:?\s*$")
    capstone_idx = _find_first_index(search_lines, r"\bA\s+CAPSTONE\s+PROJECT\b")
    partial_idx = _find_first_index(search_lines, r"\bIN\s+A?\s*PARTIAL\s+FULFILLMENT\b")
    thesis_idx = _find_first_index(search_lines, r"\bA\s+THESIS\b")
    if debug is not None:
        debug["marker_by_idx"] = by_idx
        debug["marker_capstone_idx"] = capstone_idx
        debug["marker_partial_idx"] = partial_idx
        debug["marker_a_thesis_idx"] = thesis_idx

    bounds = [i for i in [by_idx, capstone_idx, partial_idx, thesis_idx] if isinstance(i, int)]
    upper_bound = min(bounds) if bounds else min(90, len(search_lines))

    # Determine where the cover-page header ends. Some documents start directly with the title
    # (no university header); in that case, start at the very top.
    header_end_idx: Optional[int] = None
    header_markers = re.compile(
        r"(BATANGAS\s+STATE\s+UNIVERSITY|THE\s+NATIONAL\s+ENGINEERING\s+UNIVERSITY|LIPA\s+(CAMPUS|CITY)|\bCOLLEGE\s+OF\b|\bDEPARTMENT\s+OF\b)",
        re.IGNORECASE,
    )
    for i, line in enumerate(search_lines[: min(40, upper_bound)]):
        if line and header_markers.search(line):
            header_end_idx = i

    start_idx = 0
    if header_end_idx is not None:
        # Start after the first blank following the header (if present)
        start_idx = header_end_idx + 1
        for j in range(header_end_idx + 1, upper_bound):
            if not search_lines[j]:
                start_idx = j + 1
                break

    # Prefer the best-looking title block (1-5 lines) in a reasonable window.
    # Some cover pages have extra blank/formatting lines before the title.
    window_end = min(start_idx + 60, upper_bound)
    best_score = -1
    best_raw = ""

    for i in range(start_idx, window_end):
        if not _is_likely_title_line(search_lines[i]):
            continue
        for span in (1, 2, 3, 4, 5):
            if i + span > upper_bound:
                continue
            block = search_lines[i : i + span]
            if not block:
                continue
            # Require first line to look title-like; allow short continuation lines after it.
            if not _is_likely_title_line(block[0]):
                continue
            if any((not l) for l in block):
                continue
            if any((not _is_likely_title_line(l) and not _is_likely_title_continuation_line(l)) for l in block[1:]):
                continue
            raw = _join_title_lines(list(block))
            if not raw or len(raw.split()) < 3:
                continue
            # Score: prefer longer/multi-line titles and earlier position
            score = min(len(raw), 260) + ((span - 1) * 20) - (i * 2)
            if score > best_score:
                best_score = score
                best_raw = raw

    if best_raw:
        if debug is not None:
            debug["title_method"] = "block"
            debug["title_chars"] = len(best_raw)
        return best_raw.upper()

    # Fallback: best-looking single line in region
    best_score = -1
    best_line = ""
    for i in range(start_idx, upper_bound):
        line = search_lines[i]
        if not _is_likely_title_line(line):
            continue
        score = min(len(line), 180) - (i * 2)
        if score > best_score:
            best_score = score
            best_line = line
    if best_line:
        if debug is not None:
            debug["title_method"] = "single_line"
            debug["title_chars"] = len(best_line)
        return best_line.upper()

    # Last-resort fallback (layout-robust):
    # Some PDFs flatten line breaks so the title gets merged with header text.
    # Extract substring between the header (College/University/Campus) and the first stop marker.
    raw = " ".join([l for l in lines[:400] if l]).strip()
    if not raw:
        if debug is not None:
            debug["title_method"] = "raw_boundary"
            debug["title_reject_reason"] = "no_raw_text"
        return ""

    raw_lower = raw.lower()

    # End boundary: earliest stop marker after the header
    end_markers = [
        r"\ba\s+capstone\s+project\b",
        r"\bin\s+a?\s*partial\s+fulfillment\b",
        r"\ba\s+thesis\b",
        r"\bby\b",
    ]
    end_pos = None
    for pat in end_markers:
        m = re.search(pat, raw_lower)
        if m:
            end_pos = m.start() if end_pos is None else min(end_pos, m.start())
    if end_pos is None or end_pos <= 0:
        if debug is not None:
            debug["title_method"] = "raw_boundary"
            debug["title_reject_reason"] = "no_end_marker"
        return ""

    # Start boundary: end of the last header-like marker before end_pos
    header_markers = [
        r"batangas\s+state\s+university",
        r"the\s+national\s+engineering\s+university",
        r"lipa\s+campus",
        r"lipa\s+city",
        r"college\s+of\s+[a-z\s,&]+(?:\([a-z]{2,5}\))?",
        r"department\s+of\s+[a-z\s,&]+",
    ]
    start_pos = 0
    for pat in header_markers:
        for m in re.finditer(pat, raw_lower[:end_pos]):
            start_pos = max(start_pos, m.end())

    candidate = raw[start_pos:end_pos].strip(" \t-:•|")
    candidate = re.sub(r"\s+", " ", candidate).strip()

    # Reject if it still looks like boilerplate rather than a title.
    if not candidate:
        if debug is not None:
            debug["title_method"] = "raw_boundary"
            debug["title_reject_reason"] = "empty_candidate"
        return ""
    if len(candidate) < 12 or len(candidate) > 240:
        if debug is not None:
            debug["title_method"] = "raw_boundary"
            debug["title_reject_reason"] = "length_out_of_range"
        return ""
    if len(candidate.split()) < 3:
        if debug is not None:
            debug["title_method"] = "raw_boundary"
            debug["title_reject_reason"] = "too_few_words"
        return ""
    if _RE_TITLE_STOPLINE.search(candidate):
        if debug is not None:
            debug["title_method"] = "raw_boundary"
            debug["title_reject_reason"] = "matched_stopline"
        return ""
    # Must contain letters
    if not re.search(r"[A-Za-z]", candidate):
        if debug is not None:
            debug["title_method"] = "raw_boundary"
            debug["title_reject_reason"] = "no_letters"
        return ""
    # Must not still be ONLY the institution header (but allow generic "university/college" words in real titles)
    if re.fullmatch(r"BATANGAS\s+STATE\s+UNIVERSITY", candidate.strip(), flags=re.IGNORECASE) or re.fullmatch(
        r"THE\s+NATIONAL\s+ENGINEERING\s+UNIVERSITY",
        candidate.strip(),
        flags=re.IGNORECASE,
    ):
        if debug is not None:
            debug["title_method"] = "raw_boundary"
            debug["title_reject_reason"] = "looks_like_header"
        return ""

    if debug is not None:
        debug["title_method"] = "raw_boundary"
        debug["title_chars"] = len(candidate)
    return candidate.upper()


def _extract_abstract(lines: List[str]) -> str:
    """
    Extract abstract only if an ABSTRACT heading exists.
    Capture verbatim text until the next clear section heading; trim to 300 words.
    """
    # Find ABSTRACT heading
    idx: Optional[int] = None
    for i, line in enumerate(lines[:2000]):
        if _upper_alpha_only(line) == "ABSTRACT":
            idx = i
            break
    if idx is None:
        return ""

    collected: List[str] = []
    # Capture after heading
    for j in range(idx + 1, min(idx + 800, len(lines))):
        line = lines[j]
        if not line:
            # Keep paragraph spacing lightly, but don't overdo it
            if collected and collected[-1] != "":
                collected.append("")
            continue
        # Stop at next heading (common after abstract)
        if _looks_like_section_heading(line) and _upper_alpha_only(line) != "ABSTRACT":
            break
        collected.append(line)

    # Join, preserving paragraph breaks
    raw = "\n".join(collected).strip()
    if not raw:
        return ""

    normalized = normalize_extracted_paragraph_text(raw)
    trimmed = trim_to_max_words(normalized, ABSTRACT_MAX_WORDS)
    return trimmed


_DEPARTMENT_RULES: List[Tuple[str, str]] = [
    ("CABE", r"College\s+of\s+Accountancy,\s*Business,\s+and\s+Economics"),
    ("CAS", r"College\s+of\s+Arts\s+and\s+Sciences"),
    ("CET", r"College\s+of\s+Engineering\s+Technology"),
    ("CICS", r"College\s+of\s+Informatics\s+and\s+Computing\s+Sciences"),
    ("CTE", r"College\s+of\s+Teacher\s+Education"),
]


def _extract_department_code(lines: List[str]) -> str:
    """
    Extract department code only when there is a clear match in the PDF.
    Acceptable departments:
      - CABE, CAS, CET, CICS, CTE

    Confidence rule:
      - Return a code only if exactly ONE department matches across the searched text.
      - Match either full college name or the department code in parentheses (e.g., "(CICS)").
    """
    haystack = "\n".join(lines[:600])
    matches: List[str] = []
    for code, name_pat in _DEPARTMENT_RULES:
        if re.search(name_pat, haystack, flags=re.IGNORECASE):
            matches.append(code)
            continue
        if re.search(rf"\(\s*{re.escape(code)}\s*\)", haystack, flags=re.IGNORECASE):
            matches.append(code)
            continue
    # De-dup while preserving order
    seen = set()
    uniq = []
    for m in matches:
        if m not in seen:
            seen.add(m)
            uniq.append(m)
    if len(uniq) == 1:
        return uniq[0]
    return ""


def _extract_adviser(lines: List[str]) -> str:
    """
    Extract adviser only if explicitly labeled as "Adviser" (as per provided PDF format).
    Returns ALL CAPS, or empty string if missing/uncertain.
    """
    search_lines = lines[:500]
    for i, line in enumerate(search_lines):
        if not line:
            continue
        # Case 1: "Adviser: Name"
        m = re.search(r"\bADVISER\b\s*:?\s*(.+)$", line, flags=re.IGNORECASE)
        if m:
            candidate = _clean_line(m.group(1))
            if candidate and not _RE_STOPLINE.search(candidate) and len(candidate) <= 120:
                # Confidence: must look like a name (>=2 words, contains letters)
                if len(candidate.split()) >= 2 and re.search(r"[A-Za-z]", candidate):
                    return candidate.upper()
            # If we matched a label but value is empty, fall through to Case 2

        # Case 2: line is just "Adviser" / "Adviser:" (cover pages often put the name above this label)
        if re.fullmatch(r"ADVISER\s*:?", line.strip(), flags=re.IGNORECASE):
            # Common format: previous non-empty line is the adviser name, followed by "Adviser"
            for k in range(i - 1, max(i - 4, -1), -1):
                prev = search_lines[k]
                if not prev:
                    continue
                candidate = _clean_line(prev)
                if candidate and not _RE_STOPLINE.search(candidate) and len(candidate) <= 120:
                    if len(candidate.split()) >= 2 and re.search(r"[A-Za-z]", candidate):
                        return candidate.upper()

            # Take the next non-empty line as the adviser name
            for j in range(i + 1, min(i + 6, len(search_lines))):
                nxt = search_lines[j]
                if not nxt:
                    continue
                if _RE_STOPLINE.search(nxt) or _looks_like_section_heading(nxt):
                    break
                candidate = _clean_line(nxt)
                if len(candidate) > 120:
                    break
                if len(candidate.split()) >= 2 and re.search(r"[A-Za-z]", candidate):
                    return candidate.upper()
            return ""

    return ""


def extract_thesis_fields_from_pdf(file_obj, *, max_pages: int = 10, debug: bool = False) -> ExtractedThesisFields:
    """
    Entry point used by the API endpoint.
    Returns empty strings for missing/uncertain sections (never fabricated).
    """
    debug_info: Optional[Dict[str, object]] = {} if debug else None
    text = extract_text_from_pdf(file_obj, max_pages=max_pages, debug=debug_info)
    if not text:
        if debug_info is not None:
            debug_info["text_chars"] = 0
            debug_info["lines"] = 0
            debug_info["result"] = "no_text_extracted"
        return ExtractedThesisFields(debug=debug_info)

    lines = _split_lines_preserve_blanks(text)

    authors_list = _extract_authors_list(lines)
    # Keep legacy authors string for backwards compatibility; prefer authors_list in the UI.
    authors = "\n".join(authors_list) if authors_list else _extract_authors(lines)
    title = _extract_title(lines, debug=debug_info)
    abstract = _extract_abstract(lines)
    adviser = _extract_adviser(lines)
    department_code = _extract_department_code(lines)

    # Title must be "confidently identified": if title is too short or looks like boilerplate, drop it.
    if title and (_RE_STOPLINE.search(title) or len(title) < 12 or len(title.split()) < 3):
        title = ""

    # Authors must be at least two words and contain letters
    if authors and (len(authors.split()) < 2 or not re.search(r"[A-Z]", authors)):
        authors = ""
        authors_list = []

    # Adviser must be at least two words and contain letters
    if adviser and (len(adviser.split()) < 2 or not re.search(r"[A-Z]", adviser)):
        adviser = ""

    # Department code must be one of the known codes
    if department_code and department_code not in {c for c, _ in _DEPARTMENT_RULES}:
        department_code = ""

    if debug_info is not None:
        debug_info["text_chars"] = len(text)
        debug_info["lines"] = len(lines)
        debug_info["authors_list_count"] = len(authors_list)
        debug_info["title_found"] = bool(title)
        debug_info["abstract_found"] = bool(abstract)
        debug_info["abstract_words"] = _word_count(abstract) if abstract else 0
        debug_info["adviser_found"] = bool(adviser)
        debug_info["department_code_found"] = bool(department_code)
        debug_info["result"] = "ok"

    return ExtractedThesisFields(
        authors=authors,
        authors_list=tuple(authors_list),
        title=title,
        abstract=abstract,
        adviser=adviser,
        department_code=department_code,
        debug=debug_info,
    )


