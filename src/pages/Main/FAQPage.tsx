import { useState, useMemo } from 'react'

type FAQCategory = 'all' | 'access' | 'upload' | 'tracking' | 'certification' | 'browsing' | 'privacy' | 'troubleshooting'

// Helper component to render FAQ answers with bold step numbers
function FAQAnswer({ text }: { text: string }) {
  const lines = text.split('\n')
  
  return (
    <>
      {lines.map((line, index) => {
        // Check if line starts with "Step X:" and make it bold
        const stepMatch = line.match(/^(Step \d+:)/)
        if (stepMatch) {
          return (
            <div key={index} className={index > 0 ? 'mt-2' : ''}>
              <span className="font-bold text-chocolate">{stepMatch[1]}</span>
              {line.substring(stepMatch[1].length)}
            </div>
          )
        }
        // Check for checklist items with ✓
        const checkMatch = line.match(/^(✓\s+)/)
        if (checkMatch) {
          return (
            <div key={index} className={index > 0 ? 'mt-1.5' : ''}>
              <span className="font-bold text-chocolate">{checkMatch[1]}</span>
              {line.substring(checkMatch[1].length)}
            </div>
          )
        }
        // Empty line
        if (line.trim() === '') {
          return <div key={index} className="h-2" />
        }
        return (
          <div key={index} className={index > 0 ? 'mt-1' : ''}>
            {line}
          </div>
        )
      })}
    </>
  )
}

interface FAQ {
  q: string
  a: string
  category: FAQCategory
}

const faqs: FAQ[] = [
  // Upload Process
  {
    q: 'How do I upload my thesis? (Step-by-step guide)',
    a: 'Follow these steps:\n\nStep 1: Visit the library office and request an upload access code.\n\nStep 2: Click "Upload Theses" in the navigation menu.\n\nStep 3: Enter your information:\n   • Full Name\n   • SR-Code (format: XX-XXXXX)\n   • Email address\n   • Access code provided by the library\n\nStep 4: Fill in all thesis details:\n   • Author/s (in UPPERCASE format)\n   • Department (select from dropdown)\n   • Thesis Title (CAPITALIZED)\n   • Adviser name\n   • Abstract (maximum 300 words)\n   • Submission Type (New or Resubmission)\n\nStep 5: Upload your files:\n   • Full Manuscript PDF (with signed approval sheets)\n   • Executive Summary PDF (10-page format, if required)\n\nStep 6: Review all information, then click "Submit".\n\nStep 7: Save your tracking code (displayed after successful submission) for future reference and certification requests.',
    category: 'upload'
  },

  // Access & Repository
  {
    q: 'How do I access the thesis repository?',
    a: 'Click "Theses" in the navigation menu. You\'ll be prompted to fill out a brief form with your first name, last name, gender, and category (Student/Faculty/Outside Researcher). If you\'re a student, select your course. After submitting, you\'ll gain access to browse available theses.',
    category: 'access'
  },
  {
    q: 'What information do I need to provide to access the repository?',
    a: 'For basic repository access, you need: First Name, Last Name, Gender, and Category (Student/Faculty/Outside Researcher). Students must also select their course. This information is collected for access analytics and is handled in compliance with the Data Privacy Act of 2012 (RA 10173).',
    category: 'access'
  },
  {
    q: 'Do I need an access code to browse theses?',
    a: 'No. An access code is only required for uploading a thesis. To browse the repository, simply fill out the access form with your basic details.',
    category: 'access'
  },
  {
    q: 'Can I access the repository without creating an account?',
    a: 'Yes! The system uses a guest access system. You just need to provide your details once per session to browse theses. No account registration is required.',
    category: 'access'
  },

  // Upload Process
  {
    q: 'How do I get an access code for uploading?',
    a: 'Visit the library office at Batangas State University TNEU Lipa Campus and request a one-time upload access code from a librarian. Each code is valid for a single upload only and cannot be reused.',
    category: 'upload'
  },
  {
    q: 'What file formats are accepted for thesis uploads?',
    a: 'The system accepts PDF files only. Both your full thesis document and executive summary (if required) must be in PDF format. Ensure your PDF is the final version with signed approval sheets.',
    category: 'upload'
  },
  {
    q: 'What is the maximum file size for uploads?',
    a: 'The executive summary has a maximum size limit of 100 MB. Ensure your PDF files are properly formatted and optimized before uploading.',
    category: 'upload'
  },
  {
    q: 'What information is required when uploading a thesis?',
    a: 'Required information includes: Author/s (in UPPERCASE format with proper naming), Department, Thesis Title (CAPITALIZED), Adviser name, Abstract (maximum 300 words), Submission Type (New or Resubmission), Full Manuscript PDF, and Executive Summary PDF (10-page format).',
    category: 'upload'
  },
  {
    q: 'How should I format author names?',
    a: 'Use UPPERCASE LETTERS with proper format: Ms./Mr. FIRST NAME * MIDDLE INITIAL. LAST NAME, NAME SUFFIX. Examples: "Mr. JUAN C. DELA CRUZ, JR." or "Ms. GREGORIA A. DE JESUS". Separate multiple authors with commas. Ensure accuracy as this appears on your certificate.',
    category: 'upload'
  },
  {
    q: 'What is the abstract word limit?',
    a: 'The abstract must be between 1 and 300 words. The system will show a word count as you type. Abstracts exceeding 300 words will be highlighted in red and cannot be submitted.',
    category: 'upload'
  },
  {
    q: 'What is the difference between "New Thesis" and "Resubmission"?',
    a: '"New Thesis" is for first-time submissions. "Resubmission" is for theses that were previously rejected or required revisions and are being resubmitted with corrections.',
    category: 'upload'
  },
  {
    q: 'Can I edit my submission after uploading?',
    a: 'No. Once submitted, you cannot edit or delete your thesis. Make sure all information is accurate and the files are final before submitting. If revisions are needed, the librarian will request them, and you can resubmit using the same tracking code.',
    category: 'upload'
  },
  {
    q: 'What happens if I upload the wrong file?',
    a: 'Contact the library immediately if you uploaded an incorrect file. The librarian may reject your submission, and you\'ll need to request a new access code to resubmit with the correct file.',
    category: 'upload'
  },
  {
    q: 'Do I need to upload both the full manuscript and executive summary?',
    a: 'Yes, both are required. The full manuscript must include signed approval sheets. The executive summary must follow the 10-page prescribed format available at https://bit.ly/batstateuresearchformat.',
    category: 'upload'
  },

  // Tracking & Status
  {
    q: 'What is a tracking code and why do I need it?',
    a: 'A tracking code (format: THS-YYYY-XXXXX) is automatically generated when you submit your thesis. Save this code! You\'ll use it to track your submission status, request certifications, and communicate with the library about your thesis.',
    category: 'tracking'
  },
  {
    q: 'How do I track my thesis submission status?',
    a: 'Go to the "Theses" page and click "Track Thesis Submission". Enter your tracking code to view the current status (Pending, Approved, or Rejected) and any rejection reasons if applicable.',
    category: 'tracking'
  },
  {
    q: 'What are the possible thesis statuses?',
    a: 'Pending: Your thesis is awaiting librarian review. Approved: Your thesis has been reviewed and approved, and is now searchable in the repository. Rejected: Your thesis was rejected with a reason provided; you may resubmit after addressing the issues.',
    category: 'tracking'
  },
  {
    q: 'How long does it take for my thesis to be approved?',
    a: 'Approval times vary depending on the library\'s current workload. Typically, reviews are completed within a few business days. You can check your status anytime using your tracking code.',
    category: 'tracking'
  },
  {
    q: 'What happens after I upload my thesis?',
    a: 'Your submission enters the review queue. A librarian will validate your metadata, check the document, and make a decision (Approve/Reject/Request Revision). You\'ll receive a tracking code immediately. If approved, your thesis becomes searchable. If revisions are needed, you\'ll see the reason and can resubmit.',
    category: 'tracking'
  },
  {
    q: 'What should I do if my thesis is rejected?',
    a: 'Review the rejection reason provided in your tracking status. Address all issues mentioned, make necessary corrections, obtain a new access code from the library, and resubmit your thesis with the updated information or files.',
    category: 'tracking'
  },
  {
    q: 'Can I resubmit a rejected thesis?',
    a: 'Yes. After addressing the rejection reasons, request a new access code from the library and resubmit. Select "Resubmission" as your submission type and ensure all corrections are made.',
    category: 'tracking'
  },

  // Certification
  {
    q: 'How do I request a Thesis Certification?',
    a: 'Follow these steps:\n\nStep 1: Wait for your thesis status to become "Approved".\n\nStep 2: Prepare your tracking code.\n\nStep 3: Go to the library counter and request a certification.\n\nStep 4: Provide your tracking code and basic identification details.\n\nStep 5: The librarian will verify your thesis and generate the certificate.\n\nStep 6: Processing time is typically within 10 minutes during office hours.',
    category: 'certification'
  },
  {
    q: 'When can I request a certification?',
    a: 'You can only request a certification after your thesis has been approved. The system will verify your tracking code and thesis status before generating the certificate.',
    category: 'certification'
  },
  {
    q: 'How long does it take to get a certification?',
    a: 'Normal processing time is within 10 minutes during office hours. Requests made near closing time or during peak periods may be released the next business day.',
    category: 'certification'
  },
  {
    q: 'What information do I need to request a certification?',
    a: 'You\'ll need your tracking code and basic identification details. The system will verify your thesis status and generate the certificate automatically.',
    category: 'certification'
  },

  // Browsing & Searching
  {
    q: 'How do I search for specific theses?',
    a: 'Use the search bar in the "Theses" section. You can search by title, author name, department, keywords, or any text content. The system searches across all metadata fields for comprehensive results.',
    category: 'browsing'
  },
  {
    q: 'What does the "New" label mean on a thesis?',
    a: 'The "New" label appears only for theses uploaded within the last 7 days. If a thesis is older than 7 days, the label will not appear.',
    category: 'browsing'
  },
  {
    q: 'Can I filter theses by department or year?',
    a: 'Yes! Use the filter options on the "Theses" page to narrow results by College Department, year, or other criteria. Multiple filters can be combined for precise searches.',
    category: 'browsing'
  },
  {
    q: 'Can I download theses for offline reading?',
    a: 'The system provides secure viewing through the web interface. For specific download permissions or offline access, please contact the library staff to discuss your needs and any applicable policies.',
    category: 'browsing'
  },
  {
    q: 'Can I view thesis abstracts without opening the full document?',
    a: 'Yes. When browsing theses, abstracts are displayed in the thesis cards. You can read abstracts, view metadata, and see author information before deciding to open the full document.',
    category: 'browsing'
  },
  {
    q: 'How do I view a thesis document?',
    a: 'Click on any thesis from the search results or browse page. This opens the thesis detail view where you can read the abstract, view metadata, and access the full PDF document through the integrated viewer.',
    category: 'browsing'
  },

  // Privacy & Security
  {
    q: 'Is my personal information secure?',
    a: 'Yes. We follow the Philippine Data Privacy Act of 2012 (RA 10173) and align with GDPR best practices. Your data is used solely for repository access, submission processing, and auditing. Personal information is not shared with third parties.',
    category: 'privacy'
  },
  {
    q: 'What data is collected and how is it used?',
    a: 'We collect: Name, SR-Code, Email, Gender, Category, and Course (for students). This data is used for access analytics, thesis submission processing, and library operations only. You may request access or deletion of your personal data subject to legal retention policies.',
    category: 'privacy'
  },
  {
    q: 'Who can see my personal information?',
    a: 'Only authorized library staff and administrators can access your personal information. It is not visible to other users browsing the repository. Thesis documents are public, but your personal submission data remains confidential.',
    category: 'privacy'
  },

  // Troubleshooting
  {
    q: 'What if I forget my tracking code?',
    a: 'Contact the library staff with your name, SR-Code, and email address. They can help you locate your thesis and provide your tracking code for future reference.',
    category: 'troubleshooting'
  },
  {
    q: 'What if my access code doesn\'t work?',
    a: 'Access codes are single-use only. If you\'ve already used a code, you\'ll need a new one. If the code is invalid, expired, or already used, contact the library to verify and obtain a new access code.',
    category: 'troubleshooting'
  },
  {
    q: 'Why can\'t I submit my thesis form?',
    a: 'Check that all required fields are filled: authors, department, title, abstract (1-300 words), adviser, both PDF files uploaded, and submission type selected. The submit button will be disabled until all requirements are met.',
    category: 'troubleshooting'
  },
  {
    q: 'How do I contact the library for help?',
    a: 'You can reach the library at: Email: library.lipa@g.batstate-u.edu.ph | Phone: +63 (43) 3110, 3136 | Location: Batangas State University TNEU Lipa Campus. Visit the library office during office hours for in-person assistance.',
    category: 'troubleshooting'
  }
]

const categories: { id: FAQCategory; label: string; icon: string }[] = [
  { id: 'all', label: 'All Questions', icon: '📋' },
  { id: 'access', label: 'Access & Repository', icon: '🔐' },
  { id: 'upload', label: 'Upload Process', icon: '📤' },
  { id: 'tracking', label: 'Tracking & Status', icon: '📍' },
  { id: 'certification', label: 'Certification', icon: '📜' },
  { id: 'browsing', label: 'Browsing & Search', icon: '🔍' },
  { id: 'privacy', label: 'Privacy & Security', icon: '🔒' },
  { id: 'troubleshooting', label: 'Troubleshooting', icon: '🛠️' }
]

export default function FAQPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<FAQCategory>('all')
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  const filteredFAQs = useMemo(() => {
    return faqs.filter(faq => {
      const matchesCategory = selectedCategory === 'all' || faq.category === selectedCategory
      const matchesSearch = searchQuery.trim() === '' || 
        faq.q.toLowerCase().includes(searchQuery.toLowerCase()) ||
        faq.a.toLowerCase().includes(searchQuery.toLowerCase())
      return matchesCategory && matchesSearch
    })
  }, [searchQuery, selectedCategory])

  const toggleFAQ = (index: number) => {
    setOpenIndex(openIndex === index ? null : index)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-accent/20 to-primary/5">
      <div className="container-page max-w-full lg:max-w-[1440px] mx-auto px-4 py-8 sm:py-12">
        <div className="max-w-5xl mx-auto">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl sm:text-4xl font-bold text-chocolate mb-3">Frequently Asked Questions</h1>
            <p className="text-base sm:text-lg text-chocolate/70">Find answers to common questions about our thesis management system</p>
          </div>

          {/* Search Bar */}
          <div className="mb-6">
            <div className="relative">
              <svg className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-chocolate/40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Search for questions..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-3 rounded-lg border border-primary/20 bg-white text-chocolate placeholder:text-chocolate/40 focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-4 top-1/2 transform -translate-y-1/2 text-chocolate/40 hover:text-chocolate"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Category Filters */}
          <div className="mb-6 flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => {
                  setSelectedCategory(cat.id)
                  setOpenIndex(null)
                }}
                className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                  selectedCategory === cat.id
                    ? 'bg-primary text-white shadow-md'
                    : 'bg-white text-chocolate border border-primary/20 hover:bg-accent/50'
                }`}
              >
                <span className="mr-2">{cat.icon}</span>
                {cat.label}
              </button>
            ))}
          </div>

          {/* Results Count */}
          <div className="mb-4 text-sm text-chocolate/60">
            {filteredFAQs.length === 0 ? (
              <span>No questions found. Try a different search or category.</span>
            ) : (
              <span>Showing {filteredFAQs.length} {filteredFAQs.length === 1 ? 'question' : 'questions'}</span>
            )}
          </div>

          {/* FAQ List */}
          <div className="space-y-3">
            {filteredFAQs.map((faq, index) => {
              const isOpen = openIndex === index
              return (
                <div
                  key={index}
                  className="bg-white rounded-lg shadow-sm border border-primary/10 overflow-hidden transition-all hover:shadow-md"
                >
                  <button
                    onClick={() => toggleFAQ(index)}
                    className="w-full px-6 py-4 flex items-center justify-between text-left focus:outline-none focus:ring-2 focus:ring-primary/30 rounded-lg"
                  >
                    <span className="flex-1 font-semibold text-chocolate pr-4">{faq.q}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs px-2 py-1 rounded-full bg-accent/50 text-chocolate/60">
                        {categories.find(c => c.id === faq.category)?.icon}
                      </span>
                      <svg
                        className={`w-5 h-5 text-primary transition-transform flex-shrink-0 ${isOpen ? 'transform rotate-180' : ''}`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </button>
                  <div
                    className={`overflow-hidden transition-all duration-300 ${
                      isOpen ? 'max-h-[1000px] opacity-100' : 'max-h-0 opacity-0'
                    }`}
                  >
                    <div className="px-6 pb-4 pt-0">
                      <div className="pt-2 text-sm text-chocolate/80 leading-relaxed">
                        <FAQAnswer text={faq.a} />
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* No Results Message */}
          {filteredFAQs.length === 0 && (
            <div className="text-center py-12 bg-white rounded-lg border border-primary/10">
              <svg className="w-16 h-16 mx-auto text-chocolate/30 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-chocolate/60 mb-2">No questions match your search</p>
              <p className="text-sm text-chocolate/50">Try different keywords or browse all categories</p>
            </div>
          )}

          {/* Contact Section */}
          <div className="mt-12 bg-gradient-to-r from-primary/10 to-accent/20 rounded-xl p-6 sm:p-8 border border-primary/20">
            <div className="text-center">
              <h3 className="text-xl sm:text-2xl font-semibold text-chocolate mb-3">Still have questions?</h3>
              <p className="text-chocolate/80 mb-6 max-w-2xl mx-auto">
                If you can't find the answer to your question here, please don't hesitate to contact the library staff. We're here to help!
              </p>
              <div className="grid sm:grid-cols-3 gap-4 text-sm text-chocolate/70">
                <div className="flex flex-col items-center">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-2">
                    <span className="text-2xl">📧</span>
                  </div>
                  <p className="font-semibold text-chocolate mb-1">Email</p>
                  <a href="mailto:library.lipa@g.batstate-u.edu.ph" className="text-primary hover:underline">
                    library.lipa@g.batstate-u.edu.ph
                  </a>
                </div>
                <div className="flex flex-col items-center">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-2">
                    <span className="text-2xl">📞</span>
                  </div>
                  <p className="font-semibold text-chocolate mb-1">Phone</p>
                  <a href="tel:+634331103136" className="text-primary hover:underline">
                    +63 (43) 3110, 3136
                  </a>
                </div>
                <div className="flex flex-col items-center">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-2">
                    <span className="text-2xl">📍</span>
                  </div>
                  <p className="font-semibold text-chocolate mb-1">Location</p>
                  <p className="text-center">5th Floor ABB (Andres Bonifacio Building)<br />Batangas State University<br />TNEU Lipa Campus</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
