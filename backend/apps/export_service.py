import csv
import io
import json
from datetime import datetime
from django.http import HttpResponse, JsonResponse
from django.db.models import Q
from django.utils import timezone
from apps.models import Thesis, ActivityLog, Author, Department
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
from reportlab.lib.pagesizes import letter, A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT


class ExportService:
    def __init__(self):
        self.date_format = "%Y-%m-%d %H:%M:%S"
    
    def export_theses_csv(self, queryset, filename=None):
        """Export theses to CSV format"""
        if not filename:
            filename = f"theses_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
        
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        
        writer = csv.writer(response)
        
        # Write headers
        headers = [
            'ID', 'Title', 'Authors', 'Department', 'Adviser', 'Abstract', 'Keywords',
            'Status', 'Submission Type', 'Tracking Code', 'Submitted At', 'Approved At',
            'View Count', 'Download Count'
        ]
        writer.writerow(headers)
        
        # Write data
        for thesis in queryset:
            authors_str = ', '.join([author.name for author in thesis.authors.all()])
            writer.writerow([
                thesis.id,
                thesis.title,
                authors_str,
                thesis.department.name if thesis.department else '',
                thesis.adviser,
                thesis.abstract,
                thesis.keywords,
                thesis.status,
                thesis.submissionType,
                thesis.tracking_code,
                thesis.submitted_at.strftime(self.date_format) if thesis.submitted_at else '',
                thesis.approved_at.strftime(self.date_format) if thesis.approved_at else '',
                thesis.view_count,
                thesis.download_count
            ])
        
        return response
    
    def export_theses_excel(self, queryset, filename=None):
        """Export theses to Excel format"""
        if not filename:
            filename = f"theses_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
        
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Theses Export"
        
        # Headers
        headers = [
            'ID', 'Title', 'Authors', 'Department', 'Adviser', 'Abstract', 'Keywords',
            'Status', 'Submission Type', 'Tracking Code', 'Submitted At', 'Approved At',
            'View Count', 'Download Count'
        ]
        
        # Style headers
        header_font = Font(bold=True, color="FFFFFF")
        header_fill = PatternFill(start_color="366092", end_color="366092", fill_type="solid")
        header_alignment = Alignment(horizontal="center", vertical="center")
        
        for col, header in enumerate(headers, 1):
            cell = ws.cell(row=1, column=col, value=header)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = header_alignment
        
        # Data rows
        for row, thesis in enumerate(queryset, 2):
            authors_str = ', '.join([author.name for author in thesis.authors.all()])
            data = [
                thesis.id,
                thesis.title,
                authors_str,
                thesis.department.name if thesis.department else '',
                thesis.adviser,
                thesis.abstract,
                thesis.keywords,
                thesis.status,
                thesis.submissionType,
                thesis.tracking_code,
                thesis.submitted_at.strftime(self.date_format) if thesis.submitted_at else '',
                thesis.approved_at.strftime(self.date_format) if thesis.approved_at else '',
                thesis.view_count,
                thesis.download_count
            ]
            
            for col, value in enumerate(data, 1):
                ws.cell(row=row, column=col, value=value)
        
        # Auto-adjust column widths
        for column in ws.columns:
            max_length = 0
            column_letter = column[0].column_letter
            for cell in column:
                try:
                    if len(str(cell.value)) > max_length:
                        max_length = len(str(cell.value))
                except:
                    pass
            adjusted_width = min(max_length + 2, 50)
            ws.column_dimensions[column_letter].width = adjusted_width
        
        # Save to response
        response = HttpResponse(
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        
        wb.save(response)
        return response
    
    def export_theses_pdf(self, queryset, filename=None):
        """Export theses to PDF format"""
        if not filename:
            filename = f"theses_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
        
        response = HttpResponse(content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        
        # Create PDF document
        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=72, leftMargin=72,
                               topMargin=72, bottomMargin=18)
        
        # Styles
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            'CustomTitle',
            parent=styles['Heading1'],
            fontSize=16,
            spaceAfter=30,
            alignment=TA_CENTER,
            textColor=colors.darkblue
        )
        
        # Content
        story = []
        
        # Title
        title = Paragraph("iThesis Library - Theses Export Report", title_style)
        story.append(title)
        story.append(Spacer(1, 12))
        
        # Export info
        export_info = f"Generated on: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}"
        story.append(Paragraph(export_info, styles['Normal']))
        story.append(Paragraph(f"Total Records: {queryset.count()}", styles['Normal']))
        story.append(Spacer(1, 20))
        
        # Table data
        table_data = [['ID', 'Title', 'Authors', 'Department', 'Status', 'Submitted']]
        
        for thesis in queryset:
            authors_str = ', '.join([author.name for author in thesis.authors.all()])
            table_data.append([
                str(thesis.id),
                thesis.title[:50] + "..." if len(thesis.title) > 50 else thesis.title,
                authors_str[:30] + "..." if len(authors_str) > 30 else authors_str,
                thesis.department.name if thesis.department else '',
                thesis.status,
                thesis.submitted_at.strftime('%Y-%m-%d') if thesis.submitted_at else ''
            ])
        
        # Create table
        table = Table(table_data)
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 10),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('FONTSIZE', (0, 1), (-1, -1), 8),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ]))
        
        story.append(table)
        
        # Build PDF
        doc.build(story)
        pdf = buffer.getvalue()
        buffer.close()
        
        response.write(pdf)
        return response
    
    def export_activity_logs_csv(self, queryset, filename=None):
        """Export activity logs to CSV format"""
        if not filename:
            filename = f"activity_logs_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
        
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        
        writer = csv.writer(response)
        
        # Write headers
        headers = ['ID', 'User', 'Action', 'Details', 'Timestamp']
        writer.writerow(headers)
        
        # Write data
        for log in queryset:
            details_str = json.dumps(log.details) if log.details else ''
            writer.writerow([
                log.id,
                log.user.username if log.user else 'Anonymous',
                log.action,
                details_str,
                log.timestamp.strftime(self.date_format)
            ])
        
        return response
    
    def export_activity_logs_excel(self, queryset, filename=None):
        """Export activity logs to Excel format"""
        if not filename:
            filename = f"activity_logs_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
        
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Activity Logs Export"
        
        # Headers
        headers = ['ID', 'User', 'Action', 'Details', 'Timestamp']
        
        # Style headers
        header_font = Font(bold=True, color="FFFFFF")
        header_fill = PatternFill(start_color="366092", end_color="366092", fill_type="solid")
        header_alignment = Alignment(horizontal="center", vertical="center")
        
        for col, header in enumerate(headers, 1):
            cell = ws.cell(row=1, column=col, value=header)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = header_alignment
        
        # Data rows
        for row, log in enumerate(queryset, 2):
            details_str = json.dumps(log.details) if log.details else ''
            data = [
                log.id,
                log.user.username if log.user else 'Anonymous',
                log.action,
                details_str,
                log.timestamp.strftime(self.date_format)
            ]
            
            for col, value in enumerate(data, 1):
                ws.cell(row=row, column=col, value=value)
        
        # Auto-adjust column widths
        for column in ws.columns:
            max_length = 0
            column_letter = column[0].column_letter
            for cell in column:
                try:
                    if len(str(cell.value)) > max_length:
                        max_length = len(str(cell.value))
                except:
                    pass
            adjusted_width = min(max_length + 2, 50)
            ws.column_dimensions[column_letter].width = adjusted_width
        
        # Save to response
        response = HttpResponse(
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        
        wb.save(response)
        return response
    
    def export_activity_logs_pdf(self, queryset, filename=None):
        """Export activity logs to PDF format"""
        if not filename:
            filename = f"activity_logs_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
        
        response = HttpResponse(content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        
        # Create PDF document
        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=72, leftMargin=72,
                               topMargin=72, bottomMargin=18)
        
        # Styles
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            'CustomTitle',
            parent=styles['Heading1'],
            fontSize=16,
            spaceAfter=30,
            alignment=TA_CENTER,
            textColor=colors.darkblue
        )
        
        # Content
        story = []
        
        # Title
        title = Paragraph("iThesis Library - Activity Logs Export Report", title_style)
        story.append(title)
        story.append(Spacer(1, 12))
        
        # Export info
        export_info = f"Generated on: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}"
        story.append(Paragraph(export_info, styles['Normal']))
        story.append(Paragraph(f"Total Records: {queryset.count()}", styles['Normal']))
        story.append(Spacer(1, 20))
        
        # Table data
        table_data = [['ID', 'User', 'Action', 'Timestamp']]
        
        for log in queryset:
            table_data.append([
                str(log.id),
                log.user.username if log.user else 'Anonymous',
                log.action,
                log.timestamp.strftime('%Y-%m-%d %H:%M')
            ])
        
        # Create table
        table = Table(table_data)
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 9),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ]))
        
        story.append(table)
        
        # Build PDF
        doc.build(story)
        pdf = buffer.getvalue()
        buffer.close()
        
        response.write(pdf)
        return response


export_service = ExportService()
