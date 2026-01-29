"""
Document Generator for Certificates and Forms
Generates pixel-perfect PDFs matching the Library templates.
"""

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import inch
from reportlab.lib import colors
from reportlab.pdfgen import canvas
from reportlab.platypus import Table, TableStyle, Paragraph
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from io import BytesIO
import os


def _normalize_author(name: str) -> str:
    """Normalize honorifics to 'Mr.' / 'Ms.' and uppercase surname/body.
    Also trims and collapses spaces."""
    if not name:
        return ''
    raw = ' '.join(name.strip().split())
    lower = raw.lower()
    prefix = ''
    rest = raw

    # Detect leading honorifics
    if lower.startswith(('mr ', 'mr.', 'mr. ')):
        prefix = 'Mr.'
        rest = raw.split(None, 1)[1] if ' ' in raw else ''
    elif lower.startswith(('ms ', 'ms.', 'ms. ')):
        prefix = 'Ms.'
        rest = raw.split(None, 1)[1] if ' ' in raw else ''
    elif lower.startswith(('mrs ', 'mrs.', 'mrs. ')):
        prefix = 'Mrs.'
        rest = raw.split(None, 1)[1] if ' ' in raw else ''
    else:
        # Attempt to split on first space to preserve first token if it looks like honorific
        tokens = raw.split()
        if tokens and tokens[0].rstrip('.').lower() in {'mr', 'ms', 'mrs'}:
            base = tokens[0].rstrip('.').lower()
            prefix = base.capitalize() + '.'
            rest = ' '.join(tokens[1:])

    rest_upper = rest.upper() if rest else ''
    if prefix:
        return f'{prefix} {rest_upper}'.strip()
    return rest_upper or raw.upper()


def _format_authors_list(authors):
    """Join authors with comma and '&' before the last. Escape XML for Paragraph."""
    normalized = [_normalize_author(a) for a in authors if a and a.strip()]
    if not normalized:
        return ''
    if len(normalized) == 1:
        result = normalized[0]
    elif len(normalized) == 2:
        result = f'{normalized[0]} & {normalized[1]}'
    else:
        result = ', '.join(normalized[:-1]) + f', & {normalized[-1]}'
    # Escape XML entities for Paragraph
    return (result
            .replace('&', '&amp;')
            .replace('<', '&lt;')
            .replace('>', '&gt;'))


def generate_certificate(authors, department, title, issued_date, logo_path=None):
    """
    Generate Certificate for Thesis Submission
    Exactly matches the uploaded certificate template
    """
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4
    
    # === HEADER SECTION ===
    y = height - 0.5*inch
    
    # Reference information (top row)
    c.setFont("Times-Roman", 8)
    c.drawString(0.75*inch, y, "Reference No.: BatStateU-CE-11")
    c.drawCentredString(width/2, y, "Effectivity Date: May 18, 2022")
    c.drawRightString(width - 0.75*inch, y, "Revision No.: 02")
    
    y -= 0.4*inch
    
    # Logo (if available)
    if logo_path and os.path.exists(logo_path):
        try:
            # Enlarge logo slightly
            c.drawImage(logo_path, 0.75*inch, y - 0.95*inch, width=0.9*inch, height=0.9*inch, preserveAspectRatio=True)
        except:
            pass
    
    # University Header (centered, next to logo area)
    header_y = y - 0.1*inch
    c.setFont("Times-Bold", 10)
    c.drawCentredString(width/2, header_y, "Republic of the Philippines")
    
    header_y -= 0.18*inch
    c.setFont("Times-Bold", 16)
    c.drawCentredString(width/2, header_y, "BATANGAS STATE UNIVERSITY")
    
    header_y -= 0.2*inch
    # Must NOT be italicized
    c.setFont("Times-Bold", 12)
    c.setFillColorRGB(0.7, 0.1, 0.1)  # Maroon color
    c.drawCentredString(width/2, header_y, "The National Engineering University")
    c.setFillColorRGB(0, 0, 0)  # Reset to black
    
    header_y -= 0.18*inch
    c.setFont("Times-Bold", 11)
    c.drawCentredString(width/2, header_y, "Lipa Campus")
    
    header_y -= 0.15*inch
    # Address (bold per request)
    c.setFont("Times-Bold", 9)
    c.drawCentredString(width/2, header_y, "A. Tanco Drive, Marawoy, Lipa City, Batangas, Philippines 4217")
    
    header_y -= 0.13*inch
    # Tel Nos. should NOT be bold
    c.setFont("Times-Roman", 9)
    c.drawCentredString(width/2, header_y, "Tel Nos.: (+63 43) 980-0385 loc. 3110")
    
    header_y -= 0.13*inch
    # E-mail and website (regular)
    c.drawCentredString(width/2, header_y, "E-mail Address: library.lipa@g.batstate-u.edu.ph | Website Address: https://library.batstate-u.edu.ph")
    
    # Horizontal line under header
    header_y -= 0.15*inch
    c.setLineWidth(1)
    c.line(0.75*inch, header_y, width - 0.75*inch, header_y)
    
    # === TITLE SECTION ===
    y = header_y - 0.5*inch
    c.setFont("Times-Bold", 14)
    c.drawCentredString(width/2, y, "CERTIFICATION FOR THESIS SUBMISSION")
    
    # === BODY TEXT ===
    y -= 0.6*inch
    margin_left = 1*inch
    margin_right = width - 1*inch
    text_width = margin_right - margin_left
    
    # Build certification paragraph with author formatting rules
    authors_text = _format_authors_list(authors)
    dept_text = department.upper() if department else "COLLEGE OF ARTS AND SCIENCES"
    title_text = title.upper() if title else "THESIS TITLE"
    
    # Match the specified wording exactly (no "hardbound"); 1st line indent
    cert_text = (
        f'This is to certify that <b>{authors_text}</b> of the <b>{dept_text}</b> '
        f'submitted copies of their Thesis entitled <b>"{title_text}."</b>'
    )
    
    # Use Paragraph for text wrapping with first line indent
    style = ParagraphStyle(
        'CertBody',
        fontName='Times-Roman',
        fontSize=12,
        leading=16,
        alignment=TA_JUSTIFY,
        spaceAfter=0,
        firstLineIndent=36  # 0.5 inch for visible first-line indent
    )
    
    para = Paragraph(cert_text, style)
    para_width, para_height = para.wrap(text_width, 3*inch)
    para.drawOn(c, margin_left, y - para_height)
    
    # === ISSUANCE DATE ===
    y = y - para_height - 0.3*inch
    
    day = issued_date.day
    suffix = 'th'
    if day in [1, 21, 31]:
        suffix = 'st'
    elif day in [2, 22]:
        suffix = 'nd'
    elif day in [3, 23]:
        suffix = 'rd'
    month = issued_date.strftime('%B')
    year = issued_date.year
    
    issuance_text = (
        f'Issued this {day}{suffix} day of {month} {year} in Batangas State University '
        f'The National Engineering University Lipa Campus – Library Services, Marawoy, Lipa City.'
    )
    
    # Use Paragraph to get first-line indent and consistent wrapping
    issuance_style = ParagraphStyle(
        'Issuance',
        fontName='Times-Roman',
        fontSize=12,
        leading=16,
        alignment=TA_JUSTIFY,
        firstLineIndent=36,  # 0.5 inch
        spaceAfter=0
    )
    issuance_para = Paragraph(issuance_text, issuance_style)
    iw, ih = issuance_para.wrap(text_width, 1.2*inch)
    issuance_para.drawOn(c, margin_left, y - ih)
    y = y - ih
    
    # === SIGNATURE BLOCK ===
    y = 2.5*inch
    sig_x = width - 3*inch
    
    c.setFont("Times-Bold", 12)
    c.drawString(sig_x, y, "ENGR. JONNAH R. MELO")
    y -= 0.15*inch
    c.setFont("Times-Italic", 10)
    c.drawString(sig_x, y, "Head, Library Services")
    
    # === RESEARCHERS SECTION ===
    y = 1.8*inch
    c.setFont("Times-Bold", 11)
    for i, author in enumerate(authors):
        c.drawString(margin_left, y - (i * 0.2*inch), author.upper())
    
    y -= (len(authors) * 0.2*inch) + 0.1*inch
    c.setFont("Times-Roman", 10)
    c.drawString(margin_left, y, "Researchers")
    
    # === FOOTER ===
    c.setFont("Times-BoldItalic", 9)
    c.setFillColorRGB(0.7, 0.1, 0.1)
    c.drawCentredString(width/2, 0.5*inch, "Leading Innovations, Transforming Lives, Building the Nation")
    
    c.save()
    buf.seek(0)
    return buf


def generate_consent_form(authors, department, title, issued_date, chapter_selections, logo_path=None):
    """
    Generate Thesis/Dissertation Publicity Consent Form
    Exactly matches the uploaded form template
    """
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4
    
    # === HEADER SECTION ===
    y = height - 0.5*inch
    
    # Logo (if available)
    if logo_path and os.path.exists(logo_path):
        try:
            # Enlarge logo slightly for the form as well
            c.drawImage(logo_path, 0.75*inch, y - 0.95*inch, width=0.9*inch, height=0.9*inch, preserveAspectRatio=True)
        except:
            pass
    
    # University Header (centered, next to logo area)
    header_y = y - 0.1*inch
    c.setFont("Times-Bold", 10)
    c.drawCentredString(width/2, header_y, "Republic of the Philippines")
    
    header_y -= 0.18*inch
    c.setFont("Times-Bold", 16)
    c.drawCentredString(width/2, header_y, "BATANGAS STATE UNIVERSITY")
    
    header_y -= 0.2*inch
    # Must NOT be italicized
    c.setFont("Times-Bold", 12)
    c.setFillColorRGB(0.7, 0.1, 0.1)  # Maroon color
    c.drawCentredString(width/2, header_y, "The National Engineering University")
    c.setFillColorRGB(0, 0, 0)  # Reset to black
    
    header_y -= 0.18*inch
    c.setFont("Times-Bold", 11)
    c.drawCentredString(width/2, header_y, "Lipa Campus")
    
    header_y -= 0.15*inch
    c.setFont("Times-Roman", 9)
    c.drawCentredString(width/2, header_y, "A. Tanco Drive, Brgy. Marawoy, Lipa City, Batangas, Philippines 4217")
    
    header_y -= 0.13*inch
    # The form sample uses the longer Tel Nos. list; preserve accuracy
    c.drawCentredString(width/2, header_y, "Tel Nos.: (+63 43) 980-0385; 980-0387; 980-0392 to 94 loc. 3110")
    
    header_y -= 0.13*inch
    c.drawCentredString(width/2, header_y, "E-mail Address: library.lipa@g.batstate-u.edu.ph | Website Address: http://www.library.batstate-u.edu.ph")
    
    # Horizontal line under header
    header_y -= 0.15*inch
    c.setLineWidth(1)
    c.line(0.75*inch, header_y, width - 0.75*inch, header_y)
    
    # === TITLE SECTION ===
    y = header_y - 0.4*inch
    c.setFont("Times-Bold", 12)
    c.drawCentredString(width/2, y, "THESIS/DISSERTATION PUBLICITY CONSENT FORM")
    y -= 0.15*inch
    c.setFont("Times-Roman", 10)
    c.drawCentredString(width/2, y, "For Online Document Delivery (Scanning Services)")
    
    # === BODY TEXT ===
    y -= 0.4*inch
    margin_left = 0.75*inch
    margin_right = width - 0.75*inch
    text_width = margin_right - margin_left
    
    c.setFont("Times-Roman", 10)
    c.drawString(margin_left, y, "Dear Researcher(s),")
    
    y -= 0.3*inch
    intro_text = ("As part of our commitment to knowledge sharing and academic accessibility, the library offers an Online "
                  "Document Delivery or Scanning Services. This service allows authorized users (such as students, faculty, or "
                  "researchers) to request scanned copies of specific chapters of books and approved theses or dissertations housed "
                  "in our collection.")
    
    # Wrap intro text
    words = intro_text.split()
    lines = []
    line = ''
    for word in words:
        test_line = (line + ' ' + word).strip()
        if c.stringWidth(test_line, "Times-Roman", 10) < text_width:
            line = test_line
        else:
            if line:
                lines.append(line)
            line = word
    if line:
        lines.append(line)
    
    for line_text in lines:
        c.drawString(margin_left, y, line_text)
        y -= 0.15*inch
    
    y -= 0.15*inch
    privacy_text = ("To support this initiative while maintaining ethical standards and confidentiality, we kindly ask for your informed "
                    "consent regarding the selective public dissemination of your academic work.")
    
    # Wrap privacy text
    words = privacy_text.split()
    lines = []
    line = ''
    for word in words:
        test_line = (line + ' ' + word).strip()
        if c.stringWidth(test_line, "Times-Roman", 10) < text_width:
            line = test_line
        else:
            if line:
                lines.append(line)
            line = word
    if line:
        lines.append(line)
    
    for line_text in lines:
        c.drawString(margin_left, y, line_text)
        y -= 0.15*inch
    
    # === CONSENT SECTION ===
    y -= 0.25*inch
    c.setFont("Times-Bold", 11)
    c.drawString(margin_left, y, "CONSENT AND AGREEMENT")
    
    y -= 0.18*inch
    c.setFont("Times-Roman", 10)
    c.drawString(margin_left + 0.25*inch, y, "I/We, the undersigned author(s) of the thesis/dissertation titled:")
    
    y -= 0.25*inch
    # Title block with wrapping (italic, centered) and underline beneath
    title_text = title.upper() if title else "THESIS TITLE"
    title_style = ParagraphStyle('FormTitle', fontName='Times-Italic', fontSize=11, leading=14, alignment=TA_CENTER, spaceAfter=0)
    title_para = Paragraph(title_text, title_style)
    tw, th = title_para.wrap(text_width, 1.2*inch)
    title_para.drawOn(c, margin_left, y - th)
    # underline just under the last line
    c.line(margin_left + 0.2*inch, (y - th) - 0.05*inch, margin_right - 0.2*inch, (y - th) - 0.05*inch)
    
    y -= th + 0.35*inch
    c.setFont("Times-Roman", 10)
    submitted_text = f"submitted to Batangas State University, The National Engineering University – Lipa Campus on"
    c.drawString(margin_left, y, submitted_text)
    # Draw a line after 'on' to match the template
    text_w = c.stringWidth(submitted_text, "Times-Roman", 10)
    line_start_x = margin_left + text_w + 6
    line_end_x = margin_right - 0.2*inch
    if line_end_x > line_start_x:
        c.line(line_start_x, y - 0.03*inch, line_end_x, y - 0.03*inch)
    
    y -= 0.15*inch
    c.drawString(margin_left, y, "hereby grant the Office of the Library Services the permission to:")
    
    # Permission bullets
    y -= 0.25*inch
    bullets = [
        "1.   Publicize and deliver only selected parts of my thesis/dissertation upon request through the Online",
        "      Document Delivery and Scanning Services.",
        "2.   Automatically publicize the following sections:",
        "          •    Abstract",
        "          •    Appendices",
        "          •    References/Bibliography"
    ]
    
    c.setFont("Times-Roman", 9)
    for bullet in bullets:
        c.drawString(margin_left + 0.2*inch, y, bullet)
        y -= 0.13*inch
    
    y -= 0.1*inch
    c.setFont("Times-Roman", 10)
    chapter_intro = "3.   Publicize any of the following chapters (Chapters 1–5) based on my selected consent (please check those"
    c.drawString(margin_left + 0.2*inch, y, chapter_intro)
    y -= 0.15*inch
    c.drawString(margin_left + 0.2*inch, y, "      you allow to be shared upon request):")
    
    # === CHAPTER CHECKBOXES ===
    y -= 0.3*inch
    checkbox_size = 10
    checkbox_left_col = margin_left + 0.5*inch
    checkbox_right_col = width/2 + 0.3*inch
    
    chapters = [
        ("Chapter 1 – Introduction", checkbox_left_col, y, 'chapter_1'),
        ("Chapter 2 – Review of Related Literature", checkbox_left_col, y - 0.18*inch, 'chapter_2'),
        ("Chapter 3 – Methodology", checkbox_left_col, y - 0.36*inch, 'chapter_3'),
        ("Chapter 4 – Results and Discussion", checkbox_right_col, y, 'chapter_4'),
        ("Chapter 5 – Summary, Conclusion, and Recommendations", checkbox_right_col, y - 0.18*inch, 'chapter_5'),
    ]
    
    c.setFont("Times-Roman", 9)
    for chapter_name, x_pos, y_pos, chapter_key in chapters:
        # Draw checkbox
        c.rect(x_pos, y_pos - checkbox_size/2, checkbox_size, checkbox_size, stroke=1, fill=0)
        
        # Draw checkmark if selected
        if chapter_selections.get(chapter_key, False):
            c.setLineWidth(1.5)
            c.line(x_pos + 2, y_pos - 2, x_pos + 4, y_pos - 8)
            c.line(x_pos + 4, y_pos - 8, x_pos + 8, y_pos + 2)
            c.setLineWidth(1)
        
        # Draw chapter label
        c.drawString(x_pos + checkbox_size + 5, y_pos - 2, chapter_name)
    
    y -= 0.6*inch
    c.setFont("Times-Italic", 8)
    note_text = "Note: Only one chapter will be delivered per request. Full copies of theses/dissertations will not be provided under"
    c.drawString(margin_left + 0.3*inch, y, note_text)
    y -= 0.12*inch
    c.drawString(margin_left + 0.3*inch, y, "any circumstance through this service.")
    
    # === CONFIDENTIALITY SECTION ===
    y -= 0.3*inch
    c.setFont("Times-Bold", 10)
    c.drawString(margin_left, y, "CONFIDENTIALITY AND USAGE POLICY")
    
    y -= 0.18*inch
    c.setFont("Times-Roman", 9)
    policy_points = [
        "•    The library ensures the confidentiality of all personal and sensitive information included in your",
        "      thesis/dissertation.",
        "•    Requests for scanned chapters will be handled strictly for academic, research, or scholarly purposes.",
        "•    Requestors will be informed of their responsibility not to reproduce, redistribute, or misuse the content.",
        "•    Your thesis/dissertation remains your intellectual property, and this consent does not transfer copyright."
    ]
    
    for point in policy_points:
        c.drawString(margin_left + 0.2*inch, y, point)
        y -= 0.13*inch
    
    # === DECLARATION ===
    y -= 0.15*inch
    c.setFont("Times-Bold", 10)
    c.drawString(margin_left, y, "DECLARATION")
    
    y -= 0.18*inch
    c.setFont("Times-Roman", 9)
    declaration_text = ("By signing this form, I/we acknowledge that I/we have read and understood the above terms, and voluntarily grant "
                       "the BatStateU TheNEU – Lipa Campus, Office of the Library Services permission to publicize and distribute the "
                       "specified parts of my thesis/dissertation as described.")
    
    # Wrap declaration text
    words = declaration_text.split()
    lines = []
    line = ''
    for word in words:
        test_line = (line + ' ' + word).strip()
        if c.stringWidth(test_line, "Times-Roman", 9) < text_width - 0.2*inch:
            line = test_line
        else:
            if line:
                lines.append(line)
            line = word
    if line:
        lines.append(line)
    
    for line_text in lines:
        c.drawString(margin_left, y, line_text)
        y -= 0.13*inch
    
    # === SIGNATURE TABLE ===
    y -= 0.25*inch
    table_data = [
        ['Name(s) of Author(s)', 'Signature(s)'],
    ]
    
    # Add author rows (minimum 3)
    num_rows = max(3, len(authors))
    for i in range(num_rows):
        author_name = _normalize_author(authors[i]) if i < len(authors) else ''
        table_data.append([author_name, ''])
    
    table = Table(table_data, colWidths=[3.5*inch, 2.5*inch], rowHeights=[0.25*inch] + [0.3*inch] * num_rows)
    table.setStyle(TableStyle([
        ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
        ('FONT', (0, 0), (-1, 0), 'Times-Bold', 9),
        ('FONT', (0, 1), (-1, -1), 'Times-Roman', 9),
        ('ALIGN', (0, 0), (-1, 0), 'CENTER'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('LEFTPADDING', (0, 0), (-1, -1), 5),
        ('RIGHTPADDING', (0, 0), (-1, -1), 5),
    ]))
    
    table.wrapOn(c, width, height)
    # Draw the table slightly higher to leave more space for the footer
    table.drawOn(c, margin_left, y - (num_rows + 1) * 0.3*inch + 0.35*inch)
    
    # Update y based on the new table position, keeping a small gap below the table
    y = y - (num_rows + 1) * 0.3*inch + 0.35*inch - 0.25*inch
    
    # Date
    day = issued_date.day
    suffix = 'th'
    if day in [1, 21, 31]:
        suffix = 'st'
    elif day in [2, 22]:
        suffix = 'nd'
    elif day in [3, 23]:
        suffix = 'rd'
    month = issued_date.strftime('%B')
    year = issued_date.year
    
    c.setFont("Times-Roman", 9)
    c.drawString(margin_left, y, f"Date: {day}{suffix} day of {month} {year}")
    
    # === FOOTER ===
    c.setFont("Times-Italic", 10)
    c.setFillColorRGB(0.7, 0.1, 0.1)
    c.drawCentredString(width/2, 0.45*inch, "Leading Innovations, Transforming Lives, Building the Nation")
    
    c.save()
    buf.seek(0)
    return buf

