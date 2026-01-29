"""
Official 2-page Usage Analytics Export Report generator.

Generates a pixel-aligned, institutionally compliant PDF by using the official
template PDF (`ReportFormat.pdf`) as a background and overlaying ONLY the dynamic
values (titles, chart, table numbers) at fixed coordinates.

Data sources (per requirements):
- Certificates & Forms -> Requestor Information modal -> CertificateRequest
- Review Submissions -> review duration -> ThesisReviewLog
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from io import BytesIO
import os
from calendar import monthrange
from typing import Dict, List, Tuple, Optional

from django.utils import timezone

from reportlab.pdfgen import canvas
from reportlab.lib.colors import Color, black, white, HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.graphics.shapes import Drawing, String
from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.charts.textlabels import Label

from PyPDF2 import PdfReader, PdfWriter

from apps.models import CertificateRequest, ThesisReviewLog
from apps.course_mapping import get_department_for_course


# Template page size (points) from pdfinfo: 936 x 612 (13" x 8.5") landscape
PAGE_W_PTS = 936.0
PAGE_H_PTS = 612.0


# Fixed course labels (order must match the template exactly)
COURSE_LABELS_ORDER: List[str] = [
    "BS PSY",
    "BA COMM",
    "BIT ELT",
    "BIT CPT",
    "BIT I&C",
    "BIT ELX",
    "BS IE",
    "BS CS",
    "BS IT",
    "BSBA HRM",
    "BSBA OM",
    "BSBA MM",
    "BS MA",
    "BS PA",
    "BSEd Mathematics",
    "BSEd Science",
    "BSEd English",
    "Faculty & Non-Teaching",
    "Outside Researcher",
]

# Map template course labels to official course names stored from Requestor Information.
# Note: BS IE and BS CS are not in the current requestor course list; they will remain 0.
COURSE_LABEL_TO_COURSE_NAME: Dict[str, Optional[str]] = {
    "BS PSY": "BS Psychology",
    "BA COMM": "BA Communication",
    "BIT ELT": "Bachelor of Electrical Engineering Technology",
    "BIT CPT": "Bachelor of Computer Engineering Technology",
    "BIT I&C": "Bachelor of Instrumentation & Control",
    "BIT ELX": "Bachelor of Electronics Engineering Technology",
    "BS IE": None,
    "BS CS": None,
    "BS IT": "BS Information Technology",
    "BSBA HRM": "BSBA Major in Human Resource Management",
    "BSBA OM": "BSBA Major Operations Management",
    "BSBA MM": "BSBA Major in Marketing Management",
    "BS MA": "Bachelor of Science in Management Accounting",
    "BS PA": "Bachelor in Public Administration",
    "BSEd Mathematics": "BSED Major in Mathematics",
    "BSEd Science": "BSED Major in Science",
    "BSEd English": "BSED Major in English",
    "Faculty & Non-Teaching": None,  # from category
    "Outside Researcher": None,      # from category
}

COURSE_NAME_TO_LABEL: Dict[str, str] = {
    v: k for k, v in COURSE_LABEL_TO_COURSE_NAME.items() if v
}


# Page 1 layout anchors extracted from template bbox (top-left origin)
P1_TITLE_BBOX = (210.241, 120.024, 472.979, 132.414)

# Page 1 course table numeric column center + row y centers (top-left origin)
P1_COURSE_NUM_X = 805.478
P1_COURSE_ROW_Y = [
    122.388, 134.229, 146.071, 157.912, 169.753,
    181.594, 193.435, 205.276, 217.117, 228.958,
    240.799, 252.641, 264.482, 276.323, 288.164,
    300.005, 311.846, 323.687, 335.528, 347.369,
]

# Page 1 summary table column centers + row y centers (top-left origin)
P1_SUMMARY_COL_X_MID = 795.610   # mid column (Male/Female values)
P1_SUMMARY_COL_X_RIGHT = 835.080 # right column (Total + other summary values)
P1_SUMMARY_ROW_Y = {
    "male": 404.320,
    "female": 422.927,
    "merged_total": 413.624,
    "total_thesis_request": 451.684,
    "on_time": 475.366,
    "over_time": 499.048,
    "unserved": 522.731,  # from bbox find_unserved.py
}

# Page 1 chart bbox (detected from PNG border; top-left origin)
P1_CHART_BBOX = (50.160, 104.400, 642.000, 341.520)  # x0,y0,x1,y1 (top-left origin)


# Page 2 layout anchors extracted from template bbox (top-left origin)
# Tight title-line bbox (prevents the white clearing rectangle from covering the table header)
P2_TITLE_BBOX = (378.238, 141.074, 559.718, 152.449)
P2_DAY_X = {
    1: 146.696, 2: 169.808, 3: 192.920, 4: 216.032, 5: 239.144, 6: 262.255, 7: 285.367, 8: 308.479,
    9: 331.591, 10: 354.703, 11: 377.815, 12: 400.927, 13: 424.038, 14: 447.150, 15: 470.262, 16: 493.374,
    17: 516.486, 18: 539.598, 19: 562.709, 20: 585.821, 21: 608.933, 22: 632.045, 23: 655.157, 24: 678.269,
    25: 701.381, 26: 724.492, 27: 747.604, 28: 770.716, 29: 793.828, 30: 816.940, 31: 838.447,
}
P2_SUBTOTAL_X = 866.695
P2_ROW_Y = {
    "CET": 208.041,
    "CAS": 233.721,
    "CICS": 259.401,
    "CE": 285.081,
    "CABE": 310.761,
    "CTE": 336.440,
    "FACULTY / EMPLOYEE": 356.342,
    "OUTSIDE RESEARCHER": 381.380,
    "OVERALL TOTAL": 407.702,
}


@dataclass(frozen=True)
class OfficialReportData:
    year: int
    month: int
    month_name: str
    # page1 chart & course table counts in template order (without TOTAL)
    course_counts: Dict[str, int]
    # page1 summary
    male_requestors: int
    female_requestors: int
    total_requestors: int
    total_thesis_requests: int
    delivered_on_time: int
    delivered_over_time: int
    unserved: int
    # page2 table: rows -> daily counts + subtotal
    daily_counts: Dict[str, List[int]]  # row -> len(days_in_month)
    subtotals: Dict[str, int]           # row -> int
    days_in_month: int


class FontMissingError(RuntimeError):
    pass


def _y_from_top(y_top: float) -> float:
    """Convert a y coordinate expressed from the TOP to ReportLab (bottom-left) y."""
    return PAGE_H_PTS - y_top


def _register_required_fonts() -> Dict[str, str]:
    """
    Register Times New Roman and Calibri from the OS font directory.
    Strict compliance: we avoid substituting fonts silently.
    """
    # Common Windows font locations
    windir = os.environ.get("WINDIR", r"C:\Windows")
    fonts_dir = os.path.join(windir, "Fonts")

    def pick(*candidates: str) -> Optional[str]:
        for name in candidates:
            p = os.path.join(fonts_dir, name)
            if os.path.exists(p):
                return p
        return None

    times = pick("times.ttf")
    times_b = pick("timesbd.ttf")
    times_i = pick("timesi.ttf")
    times_bi = pick("timesbi.ttf")
    calibri = pick("calibri.ttf")
    calibri_b = pick("calibrib.ttf")

    missing = [k for k, v in {
        "times.ttf": times,
        "timesbd.ttf": times_b,
        "timesi.ttf": times_i,
        "timesbi.ttf": times_bi,
        "calibri.ttf": calibri,
        "calibrib.ttf": calibri_b,
    }.items() if not v]
    if missing:
        raise FontMissingError(
            "Required font files are missing from the system Fonts directory: "
            + ", ".join(missing)
        )

    fonts = {
        "TNR": "TNR",
        "TNR-B": "TNR-B",
        "TNR-I": "TNR-I",
        "TNR-BI": "TNR-BI",
        "CAL": "CAL",
        "CAL-B": "CAL-B",
    }
    # idempotent register
    if "TNR" not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont("TNR", times))
        pdfmetrics.registerFont(TTFont("TNR-B", times_b))
        pdfmetrics.registerFont(TTFont("TNR-I", times_i))
        pdfmetrics.registerFont(TTFont("TNR-BI", times_bi))
        pdfmetrics.registerFont(TTFont("CAL", calibri))
        pdfmetrics.registerFont(TTFont("CAL-B", calibri_b))
    return fonts


def _month_range(year: int, month: int) -> Tuple[datetime, datetime, int]:
    days = monthrange(year, month)[1]
    start = timezone.make_aware(datetime(year, month, 1))
    end = start + timedelta(days=days)
    return start, end, days


def _normalize_course_name(course: Optional[str]) -> Optional[str]:
    if not course:
        return None
    return " ".join(course.strip().split())


def build_official_report_data(year: int, month: int) -> OfficialReportData:
    month_name = datetime(year, month, 1).strftime("%B")
    start, end, days = _month_range(year, month)

    # Certificates & Forms: requestor info
    reqs = CertificateRequest.objects.filter(
        requested_at__gte=start,
        requested_at__lt=end,
    ).only("gender", "category", "course", "requested_at", "doc_type")

    male = reqs.filter(gender="Male").count()
    female = reqs.filter(gender="Female").count()
    total_requestors = reqs.count()

    course_counts: Dict[str, int] = {k: 0 for k in COURSE_LABELS_ORDER}
    for r in reqs.iterator():
        if r.category == "Student":
            cname = _normalize_course_name(r.course)
            label = COURSE_NAME_TO_LABEL.get(cname) if cname else None
            if label:
                course_counts[label] += 1
        elif r.category == "Faculty":
            course_counts["Faculty & Non-Teaching"] += 1
        elif r.category == "Outside Researcher":
            course_counts["Outside Researcher"] += 1

    # Review Submissions: delivered on time / over time
    logs = ThesisReviewLog.objects.filter(
        review_ended_at__isnull=False,
        review_ended_at__gte=start,
        review_ended_at__lt=end,
    ).only("review_started_at", "review_ended_at", "review_duration_seconds", "delivered_on_time")

    total_thesis_requests = logs.count()
    delivered_on_time = 0
    delivered_over_time = 0
    for log in logs.iterator():
        duration = log.review_duration_seconds
        if duration is None and log.review_started_at and log.review_ended_at:
            duration = int((log.review_ended_at - log.review_started_at).total_seconds())
        if duration is None:
            # if we cannot compute duration, do not guess; treat as over-time bucket conservatively
            delivered_over_time += 1
            continue
        if duration <= 600:
            delivered_on_time += 1
        else:
            delivered_over_time += 1

    # Unserved: per global constraint
    unserved = 0

    # Page 2 daily table from Certificates & Forms
    rows_order = [
        "CET", "CAS", "CICS", "CE", "CABE", "CTE",
        "FACULTY / EMPLOYEE", "OUTSIDE RESEARCHER",
    ]
    daily: Dict[str, List[int]] = {r: [0] * days for r in rows_order}

    for r in reqs.iterator():
        day_idx = (r.requested_at.day - 1) if r.requested_at else None
        if day_idx is None or day_idx < 0 or day_idx >= days:
            continue
        if r.category == "Student":
            cname = _normalize_course_name(r.course)
            dept = get_department_for_course(cname) if cname else None
            if dept in daily:
                daily[dept][day_idx] += 1
            # If mapping fails, we do not guess.
        elif r.category == "Faculty":
            daily["FACULTY / EMPLOYEE"][day_idx] += 1
        elif r.category == "Outside Researcher":
            daily["OUTSIDE RESEARCHER"][day_idx] += 1

    # Compute subtotals and overall total row
    subtotals = {r: sum(vals) for r, vals in daily.items()}
    overall = [0] * days
    for r in rows_order:
        for i in range(days):
            overall[i] += daily[r][i]
    daily["OVERALL TOTAL"] = overall
    subtotals["OVERALL TOTAL"] = sum(overall)

    return OfficialReportData(
        year=year,
        month=month,
        month_name=month_name,
        course_counts=course_counts,
        male_requestors=male,
        female_requestors=female,
        total_requestors=total_requestors,
        total_thesis_requests=total_thesis_requests,
        delivered_on_time=delivered_on_time,
        delivered_over_time=delivered_over_time,
        unserved=unserved,
        daily_counts=daily,
        subtotals=subtotals,
        days_in_month=days,
    )


def _draw_centered_text(c: canvas.Canvas, x: float, y: float, text: str, font: str, size: float, color=black):
    c.setFont(font, size)
    c.setFillColor(color)
    w = pdfmetrics.stringWidth(text, font, size)
    c.drawString(x - (w / 2.0), y, text)


def _cover_rect_center(c: canvas.Canvas, x: float, y: float, w: float, h: float, fill: Color):
    c.setFillColor(fill)
    c.setStrokeColor(fill)
    c.rect(x - w / 2.0, y - h / 2.0, w, h, stroke=0, fill=1)


def _build_chart_drawing(values: List[int], title: str, fonts: Dict[str, str], width: float, height: float) -> Drawing:
    """
    Build a chart drawing that closely matches the template style:
    - blue bars
    - rotated x labels
    - horizontal grid lines
    - value labels above bars
    """
    d = Drawing(width, height)

    # Title
    t = Label()
    t.fontName = fonts["TNR-I"]
    t.fontSize = 10
    t.setText(title)
    t.x = width / 2.0
    t.y = height - 12
    t.textAnchor = "middle"
    d.add(t)

    bc = VerticalBarChart()
    bc.x = 38
    bc.y = 28
    bc.width = width - 56
    bc.height = height - 60
    bc.data = [values]
    bc.strokeColor = black
    bc.valueAxis.valueMin = 0
    vmax = max(values) if values else 0
    bc.valueAxis.valueMax = max(3, vmax)
    bc.valueAxis.valueStep = 1 if bc.valueAxis.valueMax <= 5 else max(1, int(round(bc.valueAxis.valueMax / 5)))
    bc.valueAxis.labels.fontName = fonts["CAL"]
    bc.valueAxis.labels.fontSize = 7
    bc.valueAxis.strokeColor = black
    bc.valueAxis.gridStrokeColor = Color(0.8, 0.8, 0.8)  # light gray gridlines
    bc.valueAxis.visibleGrid = 1

    # X labels: template already has the labels; avoid duplicating them in the overlay chart
    bc.categoryAxis.categoryNames = COURSE_LABELS_ORDER
    bc.categoryAxis.labels.fontName = fonts["CAL"]
    bc.categoryAxis.labels.fontSize = 0.1
    bc.categoryAxis.labels.fillColor = white
    bc.categoryAxis.labels.angle = 45
    bc.categoryAxis.labels.boxAnchor = "ne"
    bc.categoryAxis.tickDown = 2

    # Bars
    bc.barLabels.visible = 0
    bc.bars[0].fillColor = HexColor("#4472C4")  # Office blue
    bc.bars[0].strokeColor = HexColor("#4472C4")

    d.add(bc)

    # Value labels above bars
    # Approximate label positions based on chart geometry.
    try:
        # barWidth is computed internally; use category step as approximation
        step = bc.width / max(1, len(values))
        for i, v in enumerate(values):
            # x position near center of each category
            x = bc.x + (i + 0.5) * step
            # y position relative to value axis
            y = bc.y + (v / max(1, bc.valueAxis.valueMax)) * bc.height + 2
            s = String(x, y, str(v))
            s.fontName = fonts["CAL"]
            s.fontSize = 6
            s.textAnchor = "middle"
            s.fillColor = Color(0.4, 0.4, 0.4)
            d.add(s)
    except Exception:
        # do not fail report generation if labels cannot be placed
        pass

    return d


def build_official_usage_report_pdf(
    year: int,
    month: int,
    template_pdf_path: str,
) -> bytes:
    """
    Build final 2-page PDF as bytes.
    """
    fonts = _register_required_fonts()
    data = build_official_report_data(year, month)

    # --- Build overlay PDF (2 pages) ---
    overlay_buf = BytesIO()
    c = canvas.Canvas(overlay_buf, pagesize=(PAGE_W_PTS, PAGE_H_PTS))

    # Colors sampled from template renders (RGB/255)
    blue_mid_male = Color(86/255.0, 147/255.0, 202/255.0)
    blue_mid_female = Color(91/255.0, 155/255.0, 213/255.0)
    blue_total_row = Color(91/255.0, 155/255.0, 213/255.0)
    light_blue = Color(180/255.0, 198/255.0, 231/255.0)
    # TOTAL number cell background in the course table uses a different (darker) blue
    course_total_num_bg = Color(68/255.0, 114/255.0, 196/255.0)

    # Page 1: title
    title1 = f"Total Number of Requestor of Thesis for the Month of {data.month_name} {data.year}"
    x0, y0, x1, y1 = P1_TITLE_BBOX
    title_cx_top = (x0 + x1) / 2.0
    title_cy_top = (y0 + y1) / 2.0
    # cover old title region
    _cover_rect_center(
        c,
        title_cx_top,
        _y_from_top(title_cy_top),
        w=(x1 - x0) + 140,
        h=(y1 - y0) + 8,
        fill=white,
    )
    _draw_centered_text(c, title_cx_top, _y_from_top(title_cy_top) - 4, title1, fonts["TNR-I"], 11, Color(0.35, 0.35, 0.35))

    # Page 1: chart
    cx0, cy0, cx1, cy1 = P1_CHART_BBOX
    # inner white area (keep blue border intact)
    inset = 2.2
    inner_x0 = cx0 + inset
    inner_x1 = cx1 - inset
    inner_y0_top = cy0 + inset
    inner_y1_top = cy1 - inset
    inner_w = inner_x1 - inner_x0
    inner_h = inner_y1_top - inner_y0_top
    # cover inside
    c.setFillColor(white)
    c.setStrokeColor(white)
    c.rect(inner_x0, _y_from_top(inner_y1_top), inner_w, inner_h, stroke=0, fill=1)

    chart_values = [data.course_counts.get(lbl, 0) for lbl in COURSE_LABELS_ORDER]
    chart_title = title1  # same wording as requirement
    drawing = _build_chart_drawing(chart_values, chart_title, fonts, width=inner_w, height=inner_h)
    drawing_x = inner_x0
    drawing_y = _y_from_top(inner_y1_top)  # bottom of the inner area
    drawing.drawOn(c, drawing_x, drawing_y)

    # Page 1: course table numbers (right table)
    # The row_y list includes TOTAL at the end.
    course_rows_with_total = COURSE_LABELS_ORDER + ["TOTAL"]
    total_course_count = sum(data.course_counts.get(lbl, 0) for lbl in COURSE_LABELS_ORDER)
    for i, row_label in enumerate(course_rows_with_total):
        if i >= len(P1_COURSE_ROW_Y):
            break
        y_top = P1_COURSE_ROW_Y[i]
        y = _y_from_top(y_top)
        x = P1_COURSE_NUM_X
        value = total_course_count if row_label == "TOTAL" else data.course_counts.get(row_label, 0)

        # Clear previous digits by covering most of the cell interior (avoid gridlines).
        # This prevents ghosting/double-printed digits when template already contains sample numbers.
        bg = course_total_num_bg if row_label == "TOTAL" else white
        fg = white if row_label == "TOTAL" else black
        _cover_rect_center(c, x, y, w=56, h=9, fill=bg)
        _draw_centered_text(c, x, y - 3.5, str(value), fonts["CAL-B"], 9.5, fg)

    # Page 1: summary numbers
    # Male (mid blue cell)
    _cover_rect_center(c, P1_SUMMARY_COL_X_MID, _y_from_top(P1_SUMMARY_ROW_Y["male"]), w=26, h=12, fill=blue_mid_male)
    _draw_centered_text(c, P1_SUMMARY_COL_X_MID, _y_from_top(P1_SUMMARY_ROW_Y["male"]) - 4, str(data.male_requestors), fonts["CAL-B"], 10, black)

    # Female (mid blue cell)
    _cover_rect_center(c, P1_SUMMARY_COL_X_MID, _y_from_top(P1_SUMMARY_ROW_Y["female"]), w=26, h=12, fill=blue_mid_female)
    _draw_centered_text(c, P1_SUMMARY_COL_X_MID, _y_from_top(P1_SUMMARY_ROW_Y["female"]) - 4, str(data.female_requestors), fonts["CAL-B"], 10, black)

    # Total requestors (right merged cell covering both rows)
    merged_y = _y_from_top(P1_SUMMARY_ROW_Y["merged_total"])
    _cover_rect_center(c, P1_SUMMARY_COL_X_RIGHT, merged_y, w=36, h=28, fill=light_blue)
    _draw_centered_text(c, P1_SUMMARY_COL_X_RIGHT, merged_y - 4, str(data.total_requestors), fonts["CAL-B"], 10, black)

    # Total thesis request (right column, light blue)
    for key, val in [
        ("total_thesis_request", data.total_thesis_requests),
        ("on_time", data.delivered_on_time),
        ("over_time", data.delivered_over_time),
        ("unserved", data.unserved),
    ]:
        y = _y_from_top(P1_SUMMARY_ROW_Y[key])
        _cover_rect_center(c, P1_SUMMARY_COL_X_RIGHT, y, w=36, h=14, fill=light_blue)
        _draw_centered_text(c, P1_SUMMARY_COL_X_RIGHT, y - 4, str(val), fonts["CAL-B"], 10, black)

    c.showPage()

    # --- Page 2 overlay ---
    title2 = f"USE of Thesis for the Month of {data.month_name} {data.year}"
    x0, y0, x1, y1 = P2_TITLE_BBOX
    title_cx_top = (x0 + x1) / 2.0
    title_cy_top = (y0 + y1) / 2.0
    _cover_rect_center(
        c,
        title_cx_top,
        _y_from_top(title_cy_top),
        w=(x1 - x0) + 40,
        h=(y1 - y0) + 10,
        fill=white,
    )
    _draw_centered_text(c, title_cx_top, _y_from_top(title_cy_top) - 6, title2, fonts["TNR-B"], 14, black)

    # Table values (days 1..days_in_month)
    rows_order = [
        "CET", "CAS", "CICS", "CE", "CABE", "CTE",
        "FACULTY / EMPLOYEE", "OUTSIDE RESEARCHER",
        "OVERALL TOTAL",
    ]

    # backgrounds
    subtotal_bg = light_blue
    overall_bg = blue_total_row

    for row in rows_order:
        y_top = P2_ROW_Y.get(row)
        if y_top is None:
            continue
        y = _y_from_top(y_top)
        is_overall = row == "OVERALL TOTAL"
        row_bg = overall_bg if is_overall else white
        row_fg = white if is_overall else black
        # daily cells
        counts = data.daily_counts.get(row, [0] * data.days_in_month)
        for day in range(1, data.days_in_month + 1):
            x = P2_DAY_X.get(day)
            if x is None:
                continue
            # Clear the existing template digit (usually "0") with enough padding to avoid
            # double-render artifacts, but keep the box safely inside the cell grid lines.
            # Digit bbox in the template is ~4.8 x 11.5 pts; we clear with extra vertical
            # padding to fully erase the underlying template digit (prevents "ghost u" artifacts).
            _cover_rect_center(c, x, y, w=12, h=18, fill=row_bg)
            _draw_centered_text(c, x, y - 3.5, str(counts[day - 1]), fonts["CAL"], 8.5, row_fg)

        # subtotal cell
        sub_x = P2_SUBTOTAL_X
        sub_bg = overall_bg if is_overall else subtotal_bg
        _cover_rect_center(c, sub_x, y, w=18, h=18, fill=sub_bg)
        _draw_centered_text(c, sub_x, y - 3.5, str(data.subtotals.get(row, 0)), fonts["CAL-B"], 8.5, row_fg)

    c.save()
    overlay_buf.seek(0)

    # --- Merge overlay onto template ---
    template_reader = PdfReader(template_pdf_path)
    overlay_reader = PdfReader(overlay_buf)
    writer = PdfWriter()

    for i in range(2):
        base_page = template_reader.pages[i]
        overlay_page = overlay_reader.pages[i]
        base_page.merge_page(overlay_page)
        writer.add_page(base_page)

    out = BytesIO()
    writer.write(out)
    out.seek(0)
    return out.getvalue()


