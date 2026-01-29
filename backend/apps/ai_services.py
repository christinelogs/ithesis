"""
AI Services for iThesis
Advanced NLP processing, content analysis, and recommendation systems
"""

import re
import json
import logging
from typing import List, Dict, Tuple, Optional
from collections import Counter
from dataclasses import dataclass
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)

@dataclass
class AITagResult:
    """Result of AI tag generation"""
    tags: List[str]
    entities: List[str]
    categories: List[str]
    confidence_scores: Dict[str, float]
    processing_time: float

@dataclass
class RecommendationResult:
    """Result of content recommendation"""
    similar_theses: List[Dict]
    similarity_scores: List[float]
    recommendation_reasons: List[str]

class AIService:
    """Advanced AI service for thesis content analysis and recommendations"""
    
    def __init__(self):
        self.stopwords = self._load_stopwords()
        self.academic_keywords = self._load_academic_keywords()
        self.topic_categories = self._load_topic_categories()
        self.main_topics = self._load_main_topics()
        self.vectorizer = TfidfVectorizer(
            max_features=1000,
            stop_words='english',
            ngram_range=(1, 3),
            min_df=2
        )
        
    def _load_stopwords(self) -> set:
        """Load comprehensive stopwords list"""
        return set([
            'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 
            'have', 'has', 'had', 'but', 'not', 'you', 'your', 'their', 'our', 'out', 
            'into', 'about', 'over', 'under', 'between', 'among', 'than', 'then', 
            'been', 'being', 'also', 'can', 'will', 'would', 'could', 'should', 'may', 
            'might', 'one', 'two', 'three', 'four', 'five', 'using', 'use', 'used', 
            'based', 'study', 'research', 'paper', 'thesis', 'system', 'data', 
            'analysis', 'method', 'methods', 'approach', 'result', 'results', 'new', 
            'proposed', 'design', 'development', 'model', 'models', 'case', 'effect', 
            'effects', 'application', 'applications', 'different', 'various', 'several',
            'many', 'some', 'all', 'each', 'every', 'both', 'either', 'neither',
            'first', 'second', 'third', 'last', 'next', 'previous', 'following',
            'important', 'significant', 'major', 'main', 'primary', 'secondary',
            'however', 'therefore', 'furthermore', 'moreover', 'additionally',
            'conclusion', 'conclusions', 'summary', 'summarize', 'discussion'
        ])
    
    def _load_academic_keywords(self) -> Dict[str, List[str]]:
        """Load academic domain keywords for better categorization"""
        return {
            'computer_science': [
                'algorithm', 'programming', 'software', 'database', 'network', 'security',
                'artificial intelligence', 'machine learning', 'data structure', 'computing',
                'information technology', 'cybersecurity', 'web development', 'mobile app'
            ],
            'engineering': [
                'mechanical', 'electrical', 'civil', 'chemical', 'aerospace', 'biomedical',
                'materials', 'manufacturing', 'construction', 'infrastructure', 'design',
                'optimization', 'simulation', 'control systems', 'robotics'
            ],
            'business': [
                'management', 'marketing', 'finance', 'economics', 'strategy', 'leadership',
                'entrepreneurship', 'accounting', 'human resources', 'operations',
                'supply chain', 'international business', 'e-commerce', 'startup'
            ],
            'education': [
                'pedagogy', 'curriculum', 'teaching', 'learning', 'assessment', 'evaluation',
                'educational technology', 'student', 'teacher', 'classroom', 'instruction',
                'academic performance', 'educational psychology', 'special education'
            ],
            'healthcare': [
                'medical', 'health', 'patient', 'treatment', 'diagnosis', 'therapy',
                'nursing', 'pharmacy', 'public health', 'mental health', 'clinical',
                'healthcare management', 'medical technology', 'healthcare policy'
            ]
        }
    
    def _load_topic_categories(self) -> Dict[str, List[str]]:
        """Load topic categories for content classification"""
        return {
            'methodology': ['quantitative', 'qualitative', 'mixed methods', 'experimental', 'survey', 'case study'],
            'technology': ['digital', 'online', 'mobile', 'web', 'software', 'hardware', 'automation'],
            'social': ['social media', 'community', 'society', 'culture', 'behavior', 'psychology'],
            'economic': ['cost', 'benefit', 'financial', 'economic', 'budget', 'investment', 'profit'],
            'environmental': ['sustainability', 'environment', 'green', 'renewable', 'climate', 'energy'],
            'educational': ['learning', 'teaching', 'education', 'student', 'academic', 'curriculum']
        }
    
    def _load_main_topics(self) -> Dict[str, List[str]]:
        """Load main topic keywords for precise tag generation - Comprehensive academic topics"""
        return {
            # Technology & Computing
            'AI': ['artificial intelligence', 'machine learning', 'deep learning', 'neural network', 'ai', 'ml', 'nlp', 'natural language processing', 'computer vision', 'robotics', 'automation', 'intelligent system', 'chatbot', 'expert system'],
            'Technology': ['technology', 'software', 'hardware', 'computer', 'information technology', 'digital', 'tech', 'computing', 'system development', 'application', 'platform'],
            'Data Science': ['data science', 'data analysis', 'data mining', 'big data', 'analytics', 'data visualization', 'statistical analysis', 'predictive modeling', 'data processing'],
            'Cybersecurity': ['cybersecurity', 'cyber security', 'information security', 'network security', 'encryption', 'hacking', 'malware', 'vulnerability', 'firewall', 'security system'],
            'Information Systems': ['information system', 'management information system', 'database', 'information management', 'system analysis', 'enterprise system'],
            
            # Engineering
            'Engineering': ['engineering', 'mechanical', 'electrical', 'civil', 'chemical', 'aerospace', 'biomedical', 'structural', 'manufacturing', 'design', 'construction'],
            'Computer Engineering': ['computer engineering', 'embedded system', 'microcontroller', 'circuit', 'electronics', 'digital system', 'computer architecture'],
            'Software Engineering': ['software engineering', 'software development', 'programming', 'code', 'algorithm', 'software design', 'software architecture', 'application development'],
            
            # Sciences
            'Science': ['science', 'research', 'scientific', 'experiment', 'laboratory', 'discovery', 'analysis', 'scientific method', 'research study', 'empirical'],
            'Mathematics': ['mathematics', 'math', 'mathematical', 'statistics', 'calculus', 'algebra', 'geometry', 'probability', 'numerical analysis', 'mathematical modeling'],
            'Physics': ['physics', 'physical', 'quantum', 'mechanics', 'thermodynamics', 'electromagnetism', 'optics', 'particle', 'energy'],
            'Chemistry': ['chemistry', 'chemical', 'molecular', 'organic chemistry', 'inorganic chemistry', 'biochemistry', 'reaction', 'compound', 'synthesis'],
            'Biology': ['biology', 'biological', 'organism', 'genetics', 'molecular biology', 'cell', 'evolution', 'ecology', 'biotechnology'],
            
            # Health & Medicine
            'Healthcare': ['health', 'medical', 'healthcare', 'patient', 'treatment', 'diagnosis', 'therapy', 'clinical', 'medicine', 'nursing', 'pharmacy', 'public health', 'wellness'],
            'Medicine': ['medicine', 'medical', 'physician', 'surgery', 'diagnosis', 'treatment', 'clinical trial', 'medical research', 'healthcare delivery'],
            'Nutrition': ['nutrition', 'diet', 'food', 'nutritional', 'dietary', 'food science', 'nutrient', 'malnutrition', 'food security'],
            'Mental Health': ['mental health', 'psychology', 'psychiatric', 'counseling', 'therapy', 'mental illness', 'depression', 'anxiety', 'wellbeing'],
            
            # Social Sciences
            'Psychology': ['psychology', 'psychological', 'behavior', 'cognitive', 'mental', 'personality', 'social psychology', 'developmental psychology', 'clinical psychology'],
            'Sociology': ['sociology', 'social', 'society', 'community', 'social structure', 'social behavior', 'social change', 'social issue'],
            'Economics': ['economics', 'economic', 'economy', 'market', 'financial', 'monetary', 'economic policy', 'macroeconomics', 'microeconomics'],
            'Political Science': ['political science', 'politics', 'government', 'policy', 'governance', 'democracy', 'political system', 'public administration'],
            'Anthropology': ['anthropology', 'anthropological', 'culture', 'cultural', 'ethnography', 'human society', 'cultural studies'],
            
            # Business & Management
            'Business': ['business', 'management', 'marketing', 'finance', 'economics', 'entrepreneurship', 'commerce', 'trade', 'business management', 'corporate'],
            'Marketing': ['marketing', 'advertising', 'brand', 'consumer', 'market research', 'promotion', 'sales', 'customer', 'marketing strategy'],
            'Finance': ['finance', 'financial', 'banking', 'investment', 'accounting', 'financial management', 'portfolio', 'financial analysis'],
            'Management': ['management', 'leadership', 'organizational', 'strategic management', 'operations', 'project management', 'human resource'],
            'Entrepreneurship': ['entrepreneurship', 'entrepreneur', 'startup', 'business venture', 'innovation', 'business model', 'venture capital'],
            
            # Education
            'Education': ['education', 'learning', 'teaching', 'pedagogy', 'curriculum', 'student', 'academic', 'educational', 'instruction', 'training', 'knowledge', 'learning system'],
            'Educational Technology': ['educational technology', 'e-learning', 'online learning', 'digital learning', 'learning management system', 'educational software'],
            
            # Arts & Humanities
            'Arts': ['arts', 'art', 'artistic', 'creative', 'visual arts', 'fine arts', 'artistic expression', 'aesthetics'],
            'Literature': ['literature', 'literary', 'writing', 'novel', 'poetry', 'prose', 'literary analysis', 'creative writing'],
            'History': ['history', 'historical', 'past', 'historical analysis', 'historiography', 'historical research', 'chronology'],
            'Philosophy': ['philosophy', 'philosophical', 'ethics', 'moral', 'metaphysics', 'epistemology', 'logic', 'philosophical inquiry'],
            'Language': ['language', 'linguistics', 'linguistic', 'language learning', 'translation', 'communication', 'language acquisition'],
            
            # Communication & Media
            'Communication': ['communication', 'media', 'journalism', 'mass communication', 'public relations', 'broadcasting', 'media studies'],
            'Media Studies': ['media studies', 'social media', 'digital media', 'multimedia', 'media production', 'media analysis'],
            
            # Architecture & Design
            'Architecture': ['architecture', 'architectural', 'building design', 'construction', 'urban planning', 'architectural design', 'built environment'],
            'Design': ['design', 'graphic design', 'industrial design', 'product design', 'user interface', 'user experience', 'design thinking'],
            
            # Agriculture & Environment
            'Agriculture': ['agriculture', 'farming', 'crop', 'livestock', 'agricultural', 'farming system', 'agronomy', 'soil', 'irrigation', 'harvest', 'agricultural technology'],
            'Environment': ['environment', 'environmental', 'sustainability', 'climate', 'ecology', 'conservation', 'green', 'renewable', 'pollution', 'ecosystem'],
            'Climate Change': ['climate change', 'global warming', 'carbon', 'greenhouse', 'emission', 'climate action', 'environmental impact'],
            
            # Law & Legal
            'Law': ['law', 'legal', 'legal system', 'jurisprudence', 'legal research', 'constitutional', 'criminal law', 'civil law'],
            'Criminology': ['criminology', 'criminal', 'crime', 'criminal justice', 'law enforcement', 'forensic', 'criminal behavior'],
            
            # Tourism & Hospitality
            'Tourism': ['tourism', 'travel', 'hospitality', 'tourism management', 'tourist', 'destination', 'tourism industry', 'hospitality management'],
            'Hospitality': ['hospitality', 'hotel', 'restaurant', 'service industry', 'customer service', 'hospitality management'],
            
            # Sports & Recreation
            'Sports': ['sports', 'athletic', 'fitness', 'exercise', 'training', 'performance', 'coaching', 'sport', 'athlete', 'physical activity', 'sports science'],
            'Physical Education': ['physical education', 'physical fitness', 'exercise science', 'kinesiology', 'sports medicine', 'athletic training'],
            
            # Food & Culinary
            'Food Science': ['food science', 'food technology', 'food processing', 'food safety', 'food quality', 'culinary', 'food industry'],
            
            # Library & Information Science
            'Library Science': ['library science', 'information science', 'librarianship', 'information retrieval', 'cataloging', 'digital library'],
            
            # Accounting
            'Accounting': ['accounting', 'accountant', 'financial accounting', 'audit', 'bookkeeping', 'financial reporting', 'accounting system'],
            
            # Social Work
            'Social Work': ['social work', 'social worker', 'social service', 'community service', 'social welfare', 'human services'],
            
            # Public Administration
            'Public Administration': ['public administration', 'public service', 'government service', 'public policy', 'administrative', 'bureaucracy'],
            
            # Gender Studies
            'Gender Studies': ['gender', 'gender studies', 'feminism', 'gender equality', 'gender role', 'women studies', 'gender identity'],
            
            # Development Studies
            'Development Studies': ['development', 'development studies', 'rural development', 'community development', 'sustainable development', 'economic development'],
            
            # Maritime
            'Maritime': ['maritime', 'marine', 'shipping', 'nautical', 'ocean', 'maritime transport', 'marine engineering'],
            
            # Energy
            'Energy': ['energy', 'power', 'renewable energy', 'solar', 'wind energy', 'energy efficiency', 'energy management', 'power system'],
            
            # Transportation
            'Transportation': ['transportation', 'transport', 'logistics', 'supply chain', 'traffic', 'transportation system', 'mobility'],
            
            # Disaster Management
            'Disaster Management': ['disaster', 'disaster management', 'emergency', 'risk management', 'crisis', 'disaster preparedness', 'emergency response'],
            
            # Quality Management
            'Quality Management': ['quality', 'quality management', 'quality control', 'quality assurance', 'total quality management', 'quality improvement'],
            
            # Human Resources
            'Human Resources': ['human resources', 'hr', 'personnel', 'workforce', 'employee', 'talent management', 'organizational behavior'],
            
            # Operations Research
            'Operations Research': ['operations research', 'optimization', 'decision making', 'operations management', 'supply chain management'],
            
            # Innovation
            'Innovation': ['innovation', 'innovative', 'technological innovation', 'product innovation', 'service innovation', 'innovation management']
        }
    
    def generate_advanced_tags(self, title: str, abstract: str, keywords: str = '', pdf_text: str = '') -> AITagResult:
        """Generate advanced AI-powered tags with confidence scores.
        
        Args:
            title: Thesis title
            abstract: Thesis abstract
            keywords: Thesis keywords
            pdf_text: Full text extracted from PDF (optional, significantly improves accuracy)
        """
        import time
        start_time = time.time()
        
        # Combine all text - prioritize PDF text if available (most comprehensive)
        if pdf_text and pdf_text.strip():
            # Use PDF text as primary source, supplement with title/abstract/keywords
            # This ensures we analyze the full paper content
            full_text = f"{title} {abstract} {keywords} {pdf_text}".strip()
        else:
            # Fallback to title/abstract/keywords only
            full_text = f"{title} {abstract} {keywords}".strip()
        
        if not full_text:
            return AITagResult([], [], [], {}, 0.0)
        
        # Clean and normalize text
        text_norm = re.sub(r"[^A-Za-z0-9\-\s]", " ", full_text).lower()
        tokens = [t for t in text_norm.split() if len(t) > 2 and t not in self.stopwords]
        
        # Generate precise topic-focused tags (limit to 3 main topics)
        # Pass PDF text separately for better analysis
        tags = self._extract_precise_topics(text_norm, title, abstract, keywords, pdf_text)
        
        # Generate other content for backward compatibility
        key_phrases = self._extract_key_phrases(text_norm, tokens)
        entities = self._extract_entities(title, abstract)
        categories = self._classify_categories(text_norm)
        confidence_scores = self._calculate_confidence_scores(tags, entities, categories, text_norm)
        
        processing_time = time.time() - start_time
        
        return AITagResult(
            tags=tags[:3],  # Limit to top 3 precise topic tags
            entities=entities[:8],  # Limit to top 8 entities
            categories=categories[:5],  # Limit to top 5 categories
            confidence_scores=confidence_scores,
            processing_time=processing_time
        )
    
    def _extract_precise_topics(self, text_norm: str, title: str, abstract: str, keywords: str, pdf_text: str = '') -> List[str]:
        """Extract precise main topic tags (AI, Education, Healthcare, etc.)
        
        Uses full PDF text when available for much more accurate analysis.
        """
        text_lower = text_norm.lower()
        
        # If PDF text is available, use it as primary source (more comprehensive)
        # Otherwise use title/abstract/keywords
        if pdf_text and pdf_text.strip():
            analysis_text = pdf_text.lower()
            # Still include title/abstract/keywords for context
            context_text = f"{title} {abstract} {keywords}".lower()
        else:
            analysis_text = f"{title} {abstract} {keywords}".lower()
            context_text = analysis_text
        
        topic_scores = {}
        
        # Score each main topic based on keyword matches
        for topic, keywords_list in self.main_topics.items():
            score = 0
            matches = 0
            
            # Check for exact keyword matches in PDF text (if available) or metadata
            for keyword in keywords_list:
                keyword_lower = keyword.lower()
                
                # Count occurrences in analysis text (PDF or metadata)
                count = analysis_text.count(keyword_lower)
                if count > 0:
                    matches += count
                    # Weight longer keywords more
                    weight = len(keyword.split()) * 2
                    score += count * weight
                
                # Also check context text (title/abstract/keywords) with lower weight
                context_count = context_text.count(keyword_lower)
                if context_count > 0:
                    matches += context_count
                    # Lower weight for context matches
                    weight = len(keyword.split())
                    score += context_count * weight * 0.5
            
            # Bonus for topic name itself appearing
            if topic.lower() in text_lower:
                score += 5
                matches += 1
            
            # Higher weight if found in PDF text (indicates deeper content analysis)
            if pdf_text and topic.lower() in pdf_text.lower():
                score += 10  # Significant bonus for PDF content match
            
            # Only include topics with meaningful matches
            if matches > 0:
                # Normalize score by topic keyword count
                normalized_score = score / max(len(keywords_list), 1)
                topic_scores[topic] = {
                    'score': normalized_score,
                    'matches': matches
                }
        
        # Sort by score and return top topics
        sorted_topics = sorted(
            topic_scores.items(),
            key=lambda x: (x[1]['score'], x[1]['matches']),
            reverse=True
        )
        
        # Return top 3 topics, but only if they have sufficient relevance
        # Lower threshold if PDF text is available (more reliable)
        result = []
        threshold = 0.3 if pdf_text else 0.5  # Lower threshold with PDF analysis
        
        for topic, data in sorted_topics[:5]:  # Check top 5, filter to top 3
            if data['score'] >= threshold or data['matches'] >= 2:
                result.append(topic)
                if len(result) >= 3:
                    break
        
        # If we don't have 3 good matches, try to infer from academic keywords
        if len(result) < 3:
            for domain, domain_keywords in self.academic_keywords.items():
                domain_name = domain.replace('_', ' ').title()
                if domain_name not in result:
                    matches = sum(1 for kw in domain_keywords if kw.lower() in text_lower)
                    if matches >= 2:
                        result.append(domain_name)
                        if len(result) >= 3:
                            break
        
        return result
    
    def _extract_key_phrases(self, text: str, tokens: List[str]) -> List[str]:
        """Extract key phrases using n-gram analysis and TF-IDF"""
        # Single word frequency
        word_freq = Counter(tokens)
        
        # Bigram analysis
        words = text.split()
        bigrams = [f"{words[i]} {words[i+1]}" for i in range(len(words)-1)]
        bigrams = [b for b in bigrams if all(w not in self.stopwords for w in b.split())]
        bigram_freq = Counter(bigrams)
        
        # Trigram analysis
        trigrams = [f"{words[i]} {words[i+1]} {words[i+2]}" for i in range(len(words)-2)]
        trigrams = [t for t in trigrams if all(w not in self.stopwords for w in t.split())]
        trigram_freq = Counter(trigrams)
        
        # Combine and score
        candidates = []
        for word, freq in word_freq.items():
            candidates.append((word, freq, 1))  # Single word weight
        
        for bigram, freq in bigram_freq.items():
            candidates.append((bigram, freq, 2))  # Bigram weight
        
        for trigram, freq in trigram_freq.items():
            candidates.append((trigram, freq, 3))  # Trigram weight
        
        # Sort by weighted frequency
        candidates.sort(key=lambda x: (-x[1] * x[2], len(x[0])))
        
        # Filter and return
        result = []
        seen = set()
        for phrase, freq, weight in candidates:
            if phrase not in seen and len(phrase) <= 30:
                result.append(phrase)
                seen.add(phrase)
                if len(result) >= 15:  # Get more candidates for better selection
                    break
        
        return result
    
    def _extract_entities(self, title: str, abstract: str) -> List[str]:
        """Extract named entities using pattern matching and academic keywords"""
        text = f"{title} {abstract}"
        entities = []
        
        # Extract capitalized phrases (potential proper nouns)
        capitalized_pattern = r'\b([A-Z][a-zA-Z]{2,}(?:\s+[A-Z][a-zA-Z]{2,})*)\b'
        for match in re.finditer(capitalized_pattern, text):
            entity = match.group(1).strip()
            if len(entity) <= 40 and entity not in entities:
                entities.append(entity)
        
        # Extract academic terms
        for domain, keywords in self.academic_keywords.items():
            for keyword in keywords:
                if keyword.lower() in text.lower() and keyword not in entities:
                    entities.append(keyword)
        
        return entities[:10]  # Limit results
    
    def _classify_categories(self, text: str) -> List[str]:
        """Classify content into topic categories"""
        text_lower = text.lower()
        category_scores = {}
        
        for category, keywords in self.topic_categories.items():
            score = sum(1 for keyword in keywords if keyword.lower() in text_lower)
            if score > 0:
                category_scores[category] = score
        
        # Sort by score and return top categories
        sorted_categories = sorted(category_scores.items(), key=lambda x: x[1], reverse=True)
        return [cat for cat, score in sorted_categories[:5]]
    
    def _calculate_confidence_scores(self, tags: List[str], entities: List[str], 
                                   categories: List[str], text: str) -> Dict[str, float]:
        """Calculate confidence scores for generated content"""
        text_length = len(text.split())
        
        # Tag confidence based on frequency and length
        tag_scores = {}
        for tag in tags:
            freq = text.lower().count(tag.lower())
            length_factor = min(len(tag.split()) / 3, 1.0)  # Prefer longer phrases
            confidence = min(freq / max(text_length / 100, 1), 1.0) * length_factor
            tag_scores[tag] = round(confidence, 3)
        
        # Entity confidence (higher for academic terms)
        entity_scores = {}
        for entity in entities:
            freq = text.lower().count(entity.lower())
            is_academic = any(entity.lower() in keywords for keywords in self.academic_keywords.values())
            academic_bonus = 0.3 if is_academic else 0.0
            confidence = min(freq / max(text_length / 200, 1), 1.0) + academic_bonus
            entity_scores[entity] = round(min(confidence, 1.0), 3)
        
        # Category confidence
        category_scores = {}
        for category in categories:
            keywords = self.topic_categories.get(category, [])
            matches = sum(1 for keyword in keywords if keyword.lower() in text.lower())
            confidence = min(matches / max(len(keywords) / 2, 1), 1.0)
            category_scores[category] = round(confidence, 3)
        
        return {
            'tags': tag_scores,
            'entities': entity_scores,
            'categories': category_scores
        }
    
    def generate_abstract_summary(self, abstract: str, max_sentences: int = 3) -> str:
        """Generate a concise summary of the abstract"""
        if not abstract or len(abstract.split()) < 10:
            return abstract
        
        # Simple extractive summarization
        sentences = re.split(r'[.!?]+', abstract)
        sentences = [s.strip() for s in sentences if s.strip()]
        
        if len(sentences) <= max_sentences:
            return abstract
        
        # Score sentences by word frequency and position
        word_freq = Counter()
        for sentence in sentences:
            words = re.findall(r'\b\w+\b', sentence.lower())
            word_freq.update(words)
        
        sentence_scores = []
        for i, sentence in enumerate(sentences):
            words = re.findall(r'\b\w+\b', sentence.lower())
            score = sum(word_freq[word] for word in words)
            # Boost first and last sentences
            if i == 0 or i == len(sentences) - 1:
                score *= 1.5
            sentence_scores.append((score, i, sentence))
        
        # Select top sentences
        sentence_scores.sort(key=lambda x: x[0], reverse=True)
        selected_indices = sorted([s[1] for s in sentence_scores[:max_sentences]])
        
        summary_sentences = [sentences[i] for i in selected_indices]
        return '. '.join(summary_sentences) + '.'
    
    def find_similar_theses(self, thesis_id: int, title: str, abstract: str, 
                          keywords: str = '', limit: int = 5,
                          department_name: Optional[str] = None,
                          submitted_year: Optional[int] = None) -> RecommendationResult:
        """Find similar theses based on comprehensive content similarity analysis.
        
        Args:
            thesis_id: ID of the primary thesis
            title/abstract/keywords: metadata used for building weighted text
            limit: number of related theses to return
            department_name: optional department of the primary thesis
            submitted_year: optional submission year of the primary thesis
        """
        try:
            from apps.models import Thesis
            from apps.pdf_extractor import get_thesis_pdf_text
            
            # Get all other theses - optimize to avoid N+1 queries
            other_theses = (
                Thesis.objects
                .exclude(id=thesis_id)
                .filter(status='approved')
                .select_related('department')
                .prefetch_related('authors')
            )
            if not other_theses.exists():
                return RecommendationResult([], [], [])
            
            def build_weighted_text(source: str, weight: float) -> str:
                """Return text repeated according to weight, handling fractional values safely."""
                text = (source or '').strip()
                if not text or weight <= 0:
                    return ''
                whole = int(weight)
                fractional = weight - whole
                parts = []
                if whole > 0:
                    parts.extend([text] * whole)
                if fractional > 0:
                    slice_len = max(1, int(len(text) * fractional))
                    parts.append(text[:slice_len])
                return ' '.join(parts).strip()

            def ensure_text(text: str, fallback_token: str) -> str:
                cleaned = (text or '').strip()
                return cleaned if cleaned else fallback_token

            # Get AI tags for current thesis
            current_tags_result = self.generate_advanced_tags(title, abstract, keywords)
            current_tags = current_tags_result.tags if current_tags_result else []
            current_tags_text = ' '.join(current_tags) if current_tags else ''
            current_tag_set = set(current_tags)
            current_keyword_set = {
                k.strip().lower() for k in (keywords or '').split(',') if k.strip()
            }
            
            # Get PDF text for current thesis (first 3 pages for efficiency)
            current_pdf_text = get_thesis_pdf_text(thesis_id, use_cache=True)
            # Use first 2000 characters of PDF for similarity (intro/methodology sections)
            current_pdf_snippet = current_pdf_text[:2000] if current_pdf_text else ''
            
            # Prepare comprehensive text for current thesis (weighted components)
            # Title gets highest weight (3x), abstract (2x), keywords (2x), tags (1.5x), PDF snippet (1x)
            current_title_weighted = ' '.join([title] * 3)
            current_abstract_weighted = ' '.join([abstract] * 2) if abstract else ''
            current_keywords_weighted = ' '.join([keywords] * 2) if keywords else ''
            current_tags_weighted = build_weighted_text(current_tags_text, 1.5)
            current_text = f"{current_title_weighted} {current_abstract_weighted} {current_keywords_weighted} {current_tags_weighted} {current_pdf_snippet}".strip()
            
            other_texts = []
            thesis_data = []
            other_tag_sets: List[set] = []
            other_keyword_sets: List[set] = []
            
            for thesis in other_theses:
                # Get AI tags for other thesis
                other_tags_result = self.generate_advanced_tags(
                    thesis.title, 
                    thesis.abstract or '', 
                    thesis.keywords or ''
                )
                other_tags = other_tags_result.tags if other_tags_result else []
                other_tags_text = ' '.join(other_tags) if other_tags else ''
                other_tag_sets.append(set(other_tags))
                
                # Get PDF text snippet for other thesis
                other_pdf_text = get_thesis_pdf_text(thesis.id, use_cache=True)
                other_pdf_snippet = other_pdf_text[:2000] if other_pdf_text else ''
                
                other_keywords_raw = thesis.keywords or ''
                other_keywords_set = {
                    k.strip().lower() for k in other_keywords_raw.split(',') if k.strip()
                }
                other_keyword_sets.append(other_keywords_set)
                
                # Prepare weighted text for comparison
                other_title_weighted = ' '.join([thesis.title] * 3)
                other_abstract_weighted = ' '.join([thesis.abstract or ''] * 2)
                other_keywords_weighted = ' '.join([thesis.keywords or ''] * 2)
                other_tags_weighted = build_weighted_text(other_tags_text, 1.5)
                other_text = f"{other_title_weighted} {other_abstract_weighted} {other_keywords_weighted} {other_tags_weighted} {other_pdf_snippet}".strip()
                
                other_texts.append(other_text)
                thesis_data.append({
                    'id': thesis.id,
                    'title': thesis.title,
                    'authors': [author.name for author in thesis.authors.all()],
                    'department': thesis.department.name if thesis.department else 'Unknown',
                    'year': thesis.submitted_at.year if thesis.submitted_at else None,
                    'view_count': thesis.view_count,
                    'tags': other_tags,
                    'keywords': other_keywords_raw
                })
            
            def build_metadata_fallback() -> RecommendationResult:
                """Fallback recommendation scoring using metadata overlap."""
                entries: List[Tuple[float, Dict, List[str]]] = []
                
                for idx, thesis_info in enumerate(thesis_data):
                    score = 0.0
                    reasons: List[str] = []
                    
                    tag_set = other_tag_sets[idx]
                    if current_tag_set and tag_set:
                        overlap = current_tag_set & tag_set
                        if overlap:
                            ratio = len(overlap) / max(len(current_tag_set), 1)
                            score += min(ratio * 0.7, 0.7)
                            reasons.append(f"Shared topics: {', '.join(list(overlap)[:2])}")
                    
                    keyword_set = other_keyword_sets[idx]
                    if current_keyword_set and keyword_set:
                        overlap = current_keyword_set & keyword_set
                        if overlap:
                            ratio = len(overlap) / max(len(current_keyword_set), 1)
                            score += min(ratio * 0.3, 0.3)
                            reasons.append(f"Common keywords: {', '.join(list(overlap)[:2])}")
                    
                    if department_name and thesis_info.get('department') == department_name:
                        score += 0.1
                        reasons.append("Same department")
                    
                    year = thesis_info.get('year')
                    if submitted_year and year:
                        diff = abs(year - submitted_year)
                        if diff == 0:
                            score += 0.05
                            reasons.append("Same submission year")
                        elif diff == 1:
                            score += 0.03
                            reasons.append("Published within 1 year")
                    
                    entries.append((score, thesis_info, reasons))
                
                if not entries:
                    return RecommendationResult([], [], [])
                
                entries.sort(key=lambda x: x[0], reverse=True)
                top_entries = entries[:limit]
                
                return RecommendationResult(
                    similar_theses=[info for _, info, _ in top_entries],
                    similarity_scores=[round(score, 3) for score, _, _ in top_entries],
                    recommendation_reasons=[
                        reasons[0] if reasons else 'Related content'
                        for _, _, reasons in top_entries
                    ]
                )
            
            # Calculate similarity using TF-IDF with improved preprocessing
            safe_current_text = ensure_text(
                current_text,
                (title or keywords or abstract or '__thesis_content__')
            )
            safe_other_texts = []
            for idx, text in enumerate(other_texts):
                fallback_seed = (
                    thesis_data[idx]['title'] or
                    thesis_data[idx]['keywords'] or
                    thesis_data[idx]['department'] or
                    f'__related_{idx}__'
                )
                safe_other_texts.append(ensure_text(text, fallback_seed))
            
            all_texts = [safe_current_text] + safe_other_texts
            try:
                tfidf_matrix = self.vectorizer.fit_transform(all_texts)
            except ValueError as exc:
                logger.warning(
                    f"TF-IDF vectorization failed for thesis {thesis_id}: {exc}. "
                    "Falling back to metadata-based similarity."
                )
                return build_metadata_fallback()
            
            similarity_scores = cosine_similarity(tfidf_matrix[0:1], tfidf_matrix[1:]).flatten()
            
            # Additional similarity boost based on tag overlap
            enhanced_scores = []
            for i, base_score in enumerate(similarity_scores):
                score = float(base_score)
                
                # Boost score based on tag overlap
                other_tags_set = other_tag_sets[i]
                if current_tag_set and other_tags_set:
                    tag_overlap = len(current_tag_set & other_tags_set)
                    tag_boost = min(tag_overlap * 0.1, 0.2)  # Max 0.2 boost
                    score += tag_boost
                
                # Boost score based on keyword overlap
                other_keywords_set = other_keyword_sets[i]
                if current_keyword_set and other_keywords_set:
                    keyword_overlap = len(current_keyword_set & other_keywords_set)
                    keyword_boost = min(keyword_overlap * 0.05, 0.15)  # Max 0.15 boost
                    score += keyword_boost
                
                # Normalize score to max 1.0
                score = min(score, 1.0)
                enhanced_scores.append(score)
            
            # Get top similar theses
            enhanced_scores_array = np.array(enhanced_scores)
            if enhanced_scores_array.size == 0:
                return RecommendationResult([], [], [])
            similar_indices = np.argsort(enhanced_scores_array)[::-1][:limit]
            similar_theses = [thesis_data[i] for i in similar_indices]
            scores = [float(enhanced_scores_array[i]) for i in similar_indices]
            
            # Generate detailed recommendation reasons
            reasons = []
            for i, score in enumerate(scores):
                thesis = similar_theses[i]
                reason_parts = []
                
                # Check tag overlap
                other_tags_set = other_tag_sets[similar_indices[i]]
                if current_tag_set and other_tags_set:
                    tag_overlap = current_tag_set & other_tags_set
                    if tag_overlap:
                        reason_parts.append(f"Shared topics: {', '.join(list(tag_overlap)[:2])}")
                
                # Check keyword overlap
                other_keywords_set = other_keyword_sets[similar_indices[i]]
                if current_keyword_set and other_keywords_set:
                    keyword_overlap = current_keyword_set & other_keywords_set
                    if keyword_overlap and not reason_parts:
                        reason_parts.append(f"Common keywords: {', '.join(list(keyword_overlap)[:2])}")
                
                # Score-based reasons
                if score >= 0.7:
                    if not reason_parts:
                        reason_parts.append("Very similar content and research focus")
                    else:
                        reason_parts.append("Highly similar research themes")
                elif score >= 0.5:
                    if not reason_parts:
                        reason_parts.append("Similar research themes and methodology")
                    else:
                        reason_parts.append("Related research approach")
                elif score >= 0.3:
                    if not reason_parts:
                        reason_parts.append("Related academic domain and concepts")
                    else:
                        reason_parts.append("Some shared research concepts")
                else:
                    if not reason_parts:
                        reason_parts.append("Some shared concepts and terminology")
                
                reasons.append('. '.join(reason_parts) if reason_parts else 'Related content')
            
            return RecommendationResult(
                similar_theses=similar_theses,
                similarity_scores=scores,
                recommendation_reasons=reasons
            )
            
        except Exception as e:
            logger.error(f"Error finding similar theses: {e}")
            import traceback
            logger.error(traceback.format_exc())
            return RecommendationResult([], [], [])
    
    def get_content_insights(self, title: str, abstract: str, keywords: str = '') -> Dict:
        """Get comprehensive content insights and analysis"""
        text = f"{title} {abstract} {keywords}".strip()
        
        # Basic statistics
        word_count = len(text.split())
        sentence_count = len(re.split(r'[.!?]+', text))
        avg_sentence_length = word_count / max(sentence_count, 1)
        
        # Readability indicators
        complex_words = len([word for word in text.split() if len(word) > 6])
        complexity_ratio = complex_words / max(word_count, 1)
        
        # Academic indicators
        academic_indicators = [
            'research', 'study', 'analysis', 'methodology', 'findings', 'conclusion',
            'literature', 'framework', 'model', 'approach', 'evaluation', 'assessment'
        ]
        academic_score = sum(1 for indicator in academic_indicators if indicator in text.lower())
        
        return {
            'word_count': word_count,
            'sentence_count': sentence_count,
            'avg_sentence_length': round(avg_sentence_length, 2),
            'complexity_ratio': round(complexity_ratio, 3),
            'academic_score': academic_score,
            'readability_level': self._assess_readability(avg_sentence_length, complexity_ratio),
            'content_quality': self._assess_content_quality(academic_score, word_count)
        }
    
    def _assess_readability(self, avg_sentence_length: float, complexity_ratio: float) -> str:
        """Assess content readability level"""
        if avg_sentence_length < 15 and complexity_ratio < 0.2:
            return "Easy"
        elif avg_sentence_length < 20 and complexity_ratio < 0.3:
            return "Moderate"
        elif avg_sentence_length < 25 and complexity_ratio < 0.4:
            return "Advanced"
        else:
            return "Expert"
    
    def _assess_content_quality(self, academic_score: int, word_count: int) -> str:
        """Assess overall content quality"""
        if academic_score >= 8 and word_count >= 200:
            return "High"
        elif academic_score >= 5 and word_count >= 100:
            return "Medium"
        else:
            return "Basic"

# Global AI service instance
ai_service = AIService()
