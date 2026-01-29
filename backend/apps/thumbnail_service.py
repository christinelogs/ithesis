import os
import io
import hashlib
from PIL import Image, ImageDraw, ImageFont
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
import logging

logger = logging.getLogger(__name__)


class ThumbnailService:
    """Service for generating PDF thumbnails with multiple fallback methods"""
    
    def __init__(self):
        self.thumbnail_size = (200, 280)  # Width x Height
        self.thumbnail_quality = 85
        self.cache_dir = os.path.join(settings.MEDIA_ROOT, 'thumbnails')
        self.ensure_cache_directory()
    
    def ensure_cache_directory(self):
        """Ensure thumbnail cache directory exists"""
        if not os.path.exists(self.cache_dir):
            os.makedirs(self.cache_dir, exist_ok=True)
    
    def get_thumbnail_path(self, thesis_id, file_hash):
        """Get the path for a cached thumbnail"""
        filename = f"thumb_{thesis_id}_{file_hash[:8]}.jpg"
        return os.path.join(self.cache_dir, filename)
    
    def get_file_hash(self, file_path):
        """Generate a hash of the file for cache invalidation"""
        try:
            with open(file_path, 'rb') as f:
                file_content = f.read()
                return hashlib.md5(file_content).hexdigest()
        except Exception:
            return str(os.path.getmtime(file_path))
    
    def _draw_card_background(self, base_img: Image.Image) -> Image.Image:
        """Add a soft gradient background and subtle card styling."""
        width, height = self.thumbnail_size
        bg = Image.new('RGB', (width, height), '#ffffff')
        draw = ImageDraw.Draw(bg)

        # Soft vertical gradient (very subtle)
        top_color = (250, 250, 252)
        bottom_color = (242, 245, 250)
        for y in range(height):
            ratio = y / max(1, height - 1)
            r = int(top_color[0] * (1 - ratio) + bottom_color[0] * ratio)
            g = int(top_color[1] * (1 - ratio) + bottom_color[1] * ratio)
            b = int(top_color[2] * (1 - ratio) + bottom_color[2] * ratio)
            draw.line([(0, y), (width, y)], fill=(r, g, b))

        # Card border
        draw.rectangle([(0, 0), (width - 1, height - 1)], outline='#e5e7eb')
        return bg

    def _paste_with_shadow(self, canvas: Image.Image, content: Image.Image, x: int, y: int) -> None:
        """Paste content with a soft shadow behind it."""
        draw = ImageDraw.Draw(canvas)
        shadow_offset = 3
        shadow_rect = [
            x - 2 + shadow_offset,
            y - 2 + shadow_offset,
            x + content.width + 2 + shadow_offset,
            y + content.height + 2 + shadow_offset,
        ]
        draw.rectangle(shadow_rect, fill='#e5e7eb')
        canvas.paste(content, (x, y))

    def generate_thumbnail_poppler(self, file_path):
        """Generate thumbnail using Poppler (pdf2image) - Best quality"""
        try:
            from pdf2image import convert_from_path
            import os
            
            # Get the path to the local Poppler installation
            # Use Django's BASE_DIR to get the backend directory, then go up one level to project root
            from django.conf import settings
            project_root = os.path.dirname(settings.BASE_DIR)
            poppler_path = os.path.join(project_root, 'poppler-25.07.0', 'Library', 'bin')
            
            # Convert first page to image
            images = convert_from_path(
                file_path,
                first_page=1,
                last_page=1,
                dpi=150,  # Good balance of quality and size
                fmt='jpeg',
                poppler_path=poppler_path
            )
            
            if not images:
                return None
            
            # Get the first page
            first_page = images[0]
            
            # Resize to fit inside the content area while maintaining aspect ratio
            max_w, max_h = self.thumbnail_size[0] - 20, self.thumbnail_size[1] - 50
            first_page.thumbnail((max_w, max_h), Image.Resampling.LANCZOS)

            # Create styled background canvas
            thumbnail = self._draw_card_background(Image.new('RGB', self.thumbnail_size, 'white'))

            # Center position for the page image
            x = (self.thumbnail_size[0] - first_page.width) // 2
            y = 10 + (max_h - first_page.height) // 2

            # Paste page with soft shadow
            self._paste_with_shadow(thumbnail, first_page, x, y)

            # Draw a subtle border around the page image
            draw = ImageDraw.Draw(thumbnail)
            draw.rectangle([x - 1, y - 1, x + first_page.width + 1, y + first_page.height + 1], outline='#d1d5db')

            # Small footer bar with PDF label
            footer_h = 24
            draw.rectangle([(0, self.thumbnail_size[1] - footer_h), (self.thumbnail_size[0], self.thumbnail_size[1])], fill='#f3f4f6')
            try:
                font_small = ImageFont.truetype('arial.ttf', 11)
            except Exception:
                try:
                    font_small = ImageFont.truetype('/System/Library/Fonts/Arial.ttf', 11)
                except Exception:
                    font_small = ImageFont.load_default()
            draw.text((10, self.thumbnail_size[1] - footer_h + 6), 'PDF • Click to view', fill='#374151', font=font_small)

            return thumbnail
            
        except ImportError:
            logger.warning("pdf2image not available, falling back to placeholder")
            return None
        except Exception as e:
            logger.warning(f"Poppler thumbnail generation failed: {e}")
            return None
    
    def generate_thumbnail_pypdf2(self, file_path):
        """Generate thumbnail using PyPDF2 - Fallback method"""
        try:
            import PyPDF2
            from reportlab.pdfgen import canvas
            from reportlab.lib.pagesizes import letter
            from reportlab.lib.utils import ImageReader
            import tempfile
            
            # Read PDF metadata
            with open(file_path, 'rb') as file:
                pdf_reader = PyPDF2.PdfReader(file)
                if len(pdf_reader.pages) == 0:
                    return None
                
                # Get first page
                first_page = pdf_reader.pages[0]
                
                # Extract text for preview
                text = first_page.extract_text()
                title = text[:50] + "..." if len(text) > 50 else text
                
                # Create a simple text-based thumbnail
                return self.create_text_thumbnail(title, "PDF Document")
                
        except ImportError:
            logger.warning("PyPDF2 not available")
            return None
        except Exception as e:
            logger.warning(f"PyPDF2 thumbnail generation failed: {e}")
            return None
    
    def _wrap_text(self, draw: ImageDraw.ImageDraw, text: str, font: ImageFont.ImageFont, max_width: int, max_lines: int = 2):
        words = (text or '').split()
        lines = []
        current = ''
        for word in words:
            test = word if not current else current + ' ' + word
            w, _ = draw.textbbox((0, 0), test, font=font)[2:4]
            if w <= max_width:
                current = test
            else:
                if current:
                    lines.append(current)
                current = word
                if len(lines) >= max_lines - 1:
                    break
        if current and len(lines) < max_lines:
            lines.append(current)
        # Ellipsis if truncated
        remaining_words = len(words) - len(' '.join(lines).split())
        if remaining_words > 0 and lines:
            lines[-1] = (lines[-1] + '…') if not lines[-1].endswith('…') else lines[-1]
        return lines

    def create_text_thumbnail(self, title, subtitle):
        """Create a text-based thumbnail as final fallback"""
        try:
            # Styled background
            thumbnail = self._draw_card_background(Image.new('RGB', self.thumbnail_size, 'white'))
            draw = ImageDraw.Draw(thumbnail)
            
            # Try to use a system font, fallback to default
            try:
                font_large = ImageFont.truetype("arial.ttf", 16)
                font_small = ImageFont.truetype("arial.ttf", 12)
            except:
                try:
                    font_large = ImageFont.truetype("/System/Library/Fonts/Arial.ttf", 16)
                    font_small = ImageFont.truetype("/System/Library/Fonts/Arial.ttf", 12)
                except:
                    font_large = ImageFont.load_default()
                    font_small = ImageFont.load_default()
            
            # PDF icon (simple folded corner page)
            icon_size = 42
            icon_x = (self.thumbnail_size[0] - icon_size) // 2
            icon_y = 18
            draw.rectangle([icon_x, icon_y, icon_x + icon_size, icon_y + icon_size], outline='#94a3b8', width=2)
            draw.polygon([icon_x + icon_size - 12, icon_y, icon_x + icon_size, icon_y, icon_x + icon_size, icon_y + 12], fill='#94a3b8')

            # Title lines (wrapped)
            max_text_width = self.thumbnail_size[0] - 24
            lines = self._wrap_text(draw, title or 'PDF Document', font_large, max_text_width, max_lines=2)
            y_text = icon_y + icon_size + 8
            for line in lines:
                bbox = draw.textbbox((0, 0), line, font=font_large)
                line_w = bbox[2] - bbox[0]
                x = (self.thumbnail_size[0] - line_w) // 2
                draw.text((x, y_text), line, fill='#334155', font=font_large)
                y_text += (bbox[3] - bbox[1]) + 2

            # Subtitle
            sub = subtitle or 'Click to view'
            sub_bbox = draw.textbbox((0, 0), sub, font=font_small)
            sub_w = sub_bbox[2] - sub_bbox[0]
            sub_x = (self.thumbnail_size[0] - sub_w) // 2
            draw.text((sub_x, y_text + 2), sub, fill='#64748b', font=font_small)

            # Footer strip
            footer_h = 20
            draw.rectangle([(0, self.thumbnail_size[1] - footer_h), (self.thumbnail_size[0], self.thumbnail_size[1])], fill='#f3f4f6')
            try:
                font_chip = ImageFont.truetype('arial.ttf', 10)
            except Exception:
                try:
                    font_chip = ImageFont.truetype('/System/Library/Fonts/Arial.ttf', 10)
                except Exception:
                    font_chip = ImageFont.load_default()
            draw.text((8, self.thumbnail_size[1] - footer_h + 4), 'PDF', fill='#475569', font=font_chip)
            
            return thumbnail
            
        except Exception as e:
            logger.error(f"Text thumbnail generation failed: {e}")
            return None
    
    def generate_thumbnail(self, thesis_id, file_path):
        """Generate thumbnail with multiple fallback methods"""
        try:
            # Check if thumbnail already exists and is recent
            file_hash = self.get_file_hash(file_path)
            cached_path = self.get_thumbnail_path(thesis_id, file_hash)
            
            if os.path.exists(cached_path):
                # Check if cached thumbnail is newer than the file
                if os.path.getmtime(cached_path) > os.path.getmtime(file_path):
                    with open(cached_path, 'rb') as f:
                        return f.read()
            
            # Try Poppler first (best quality)
            thumbnail = self.generate_thumbnail_poppler(file_path)
            
            # Fallback to PyPDF2 if Poppler fails
            if thumbnail is None:
                thumbnail = self.generate_thumbnail_pypdf2(file_path)
            
            # Final fallback to text thumbnail
            if thumbnail is None:
                thumbnail = self.create_text_thumbnail("PDF Document", "Click to view")
            
            if thumbnail is None:
                return None
            
            # Convert to bytes
            img_buffer = io.BytesIO()
            thumbnail.save(img_buffer, format='JPEG', quality=self.thumbnail_quality)
            img_bytes = img_buffer.getvalue()
            
            # Cache the thumbnail
            try:
                with open(cached_path, 'wb') as f:
                    f.write(img_bytes)
            except Exception as e:
                logger.warning(f"Failed to cache thumbnail: {e}")
            
            return img_bytes
            
        except Exception as e:
            logger.error(f"Thumbnail generation failed for thesis {thesis_id}: {e}")
            return None
    
    def get_thumbnail_for_thesis(self, thesis):
        """Get thumbnail for a thesis with caching"""
        try:
            if not thesis.document_file:
                # Generate a placeholder thumbnail for theses without documents
                thumbnail_img = self.create_text_thumbnail("No Document", "Document not available")
                if thumbnail_img:
                    return self._image_to_bytes(thumbnail_img)
                return None
            
            # Get file path
            if hasattr(thesis.document_file, 'path'):
                file_path = thesis.document_file.path
            else:
                file_path = os.path.join(settings.MEDIA_ROOT, str(thesis.document_file))
            
            if not os.path.exists(file_path):
                # Generate a placeholder thumbnail for missing files
                logger.warning(f"Document file not found for thesis {thesis.id}: {file_path}")
                thumbnail_img = self.create_text_thumbnail("File Missing", "Document not found")
                if thumbnail_img:
                    return self._image_to_bytes(thumbnail_img)
                return None
            
            return self.generate_thumbnail(thesis.id, file_path)
            
        except Exception as e:
            logger.error(f"Error getting thumbnail for thesis {thesis.id}: {e}")
            # Return a placeholder thumbnail on error
            thumbnail_img = self.create_text_thumbnail("Error", "Thumbnail generation failed")
            if thumbnail_img:
                return self._image_to_bytes(thumbnail_img)
            return None
    
    def _image_to_bytes(self, image):
        """Convert PIL Image to bytes"""
        try:
            img_buffer = io.BytesIO()
            image.save(img_buffer, format='JPEG', quality=self.thumbnail_quality)
            return img_buffer.getvalue()
        except Exception as e:
            logger.error(f"Failed to convert image to bytes: {e}")
            return None


# Global instance
thumbnail_service = ThumbnailService()
