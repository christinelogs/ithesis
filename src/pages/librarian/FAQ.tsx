import { useState, useMemo } from 'react'
import LibrarianLayout from './LibrarianLayout'

type FAQCategory = 'all' | 'review' | 'access-codes' | 'certification' | 'browsing' | 'analytics' | 'privacy' | 'troubleshooting'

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
  // Review Process
  {
    q: 'How do I review a new thesis submission?',
    a: 'Follow these steps:\n\nStep 1: Navigate to "Review Submissions" in the sidebar.\n\nStep 2: Browse the list of pending theses and click on the thesis you want to review.\n\nStep 3: Review the thesis information:\n   • Check the metadata (title, authors, department, adviser)\n   • Read the abstract\n   • Verify all required fields are complete\n\nStep 4: Examine the document:\n   • Use the PDF viewer to review the full manuscript\n   • Check for signed approval sheets\n   • Verify the document quality and formatting\n   • View executive summary if available\n\nStep 5: Make your decision:\n   • Click "Approve" if everything is correct\n   • Click "Reject" and provide a clear reason if there are issues\n   • Click "Request Revision" and provide specific feedback for corrections needed\n\nStep 6: Confirm your decision. The system will log your action and notify the student.',
    category: 'review'
  },
  {
    q: 'What is the 10-minute review timer in the viewer?',
    a: 'When you open a document from Review Submissions, a timer appears in the top-right corner and counts up. At 10:00, it turns red and shows a reminder modal to keep reviews efficient. You can continue reviewing or close the viewer. Your place in Review Submissions is preserved, and you can return to complete the review later.',
    category: 'review'
  },
  {
    q: 'What should I check when reviewing a thesis?',
    a: 'Verify the following checklist:\n\n✓ Author Names: Properly formatted in UPPERCASE (e.g., "Mr. JUAN C. DELA CRUZ, JR.")\n\n✓ Title: Capitalized correctly and matches the document\n\n✓ Abstract: Within 300-word limit and properly written\n\n✓ Department: Matches the thesis content and academic program\n\n✓ PDF Document: Includes signed approval sheets and is the final version\n\n✓ Executive Summary: Follows the prescribed 10-page format (if required)\n\n✓ Required Fields: All mandatory fields are complete and accurate\n\n✓ File Quality: PDF is readable, not corrupted, and properly formatted',
    category: 'review'
  },
  {
    q: 'How do I approve a thesis?',
    a: 'After reviewing the thesis and confirming all information is correct, click the "Approve" button in the thesis detail view. The thesis will immediately change status to "Approved" and become searchable in the repository. The student will be able to see this status when tracking their submission.',
    category: 'review'
  },
  {
    q: 'How do I reject a thesis?',
    a: 'Click "Reject" and provide a clear reason for rejection. The reason is mandatory and will be visible to the student when they track their submission. Common reasons include: incorrect formatting, missing documents, incomplete information, or content issues. The student can address the issues and resubmit with a new access code.',
    category: 'review'
  },
  {
    q: 'How do I request revisions?',
    a: 'Click "Request Revision" and provide specific feedback on what needs to be corrected. The student will see this feedback when tracking their submission. They can then make corrections, obtain a new access code, and resubmit. The original submission remains in the system for reference.',
    category: 'review'
  },
  {
    q: 'Can I view executive summaries during review?',
    a: 'Yes. In the thesis detail view, if an executive summary was uploaded, you\'ll see a "View Executive Summary" button. Click it to open the executive summary PDF in a separate viewer. This helps verify compliance with the 10-page format requirement.',
    category: 'review'
  },
  {
    q: 'What happens after I approve a thesis?',
    a: 'The thesis status changes to "Approved", it becomes searchable in the repository, and the student can request a certification. The approval is logged with your name and timestamp. The student will see the approved status when tracking their submission.',
    category: 'review'
  },
  {
    q: 'Can I undo an approval or rejection?',
    a: 'Contact the system administrator if you need to reverse a decision. Regular librarians cannot undo approvals or rejections once submitted. Always double-check before confirming your decision.',
    category: 'review'
  },
  {
    q: 'How do I handle duplicate thesis submissions?',
    a: 'The system automatically detects duplicates by title. If a duplicate is detected during submission, a modal will show the existing thesis details. Review both submissions carefully. If it\'s a legitimate duplicate, you may reject the new submission with a reason. If it\'s a resubmission with corrections, approve it and mark the old one accordingly.',
    category: 'review'
  },

  // Access Codes
  {
    q: 'How do I generate access codes for students?',
    a: 'Follow these steps:\n\nStep 1: Navigate to "Access Code Management" in the sidebar.\n\nStep 2: Select the batch size from the dropdown:\n   • 5 codes\n   • 10 codes\n   • 20 codes\n   • 50 codes\n\nStep 3: Click the "Generate New Codes" button.\n\nStep 4: The system will create unique, single-use access codes.\n\nStep 5: A modal will display all generated codes:\n   • Copy individual codes by clicking "Copy" next to each code\n   • Copy all codes at once using the "Copy All" button\n\nStep 6: Provide these codes to students who need to upload theses.\n\nNote: Each code can only be used once. Track code usage in the Access Code Management table.',
    category: 'access-codes'
  },
  {
    q: 'How do access codes work?',
    a: 'Access codes are unique, single-use codes required for thesis uploads. Each code can only be used once. When a student uses a code, it\'s marked as "Used" and cannot be reused. Codes can expire if not used within a certain period. Students must visit the library to obtain an access code.',
    category: 'access-codes'
  },
  {
    q: 'How do I track which codes have been used?',
    a: 'In "Access Code Management", you can filter codes by status: All, Unused, Used, or Expired. The table shows each code\'s status, who used it (if used), and the date. Use the status filter to quickly see which codes are still available.',
    category: 'access-codes'
  },
  {
    q: 'What should I do if a student says their code doesn\'t work?',
    a: 'Check the code status in Access Code Management. If it\'s marked as "Used", the code was already consumed. If it\'s "Expired", generate a new code. If it\'s "Invalid", verify the code was entered correctly. Always generate a new code if there\'s any doubt, as codes are single-use only.',
    category: 'access-codes'
  },
  {
    q: 'Can I clear all access codes?',
    a: 'Yes. In Access Code Management, click "Clear All Codes". This will permanently delete all unused codes. Used codes remain in the system for record-keeping. Use this feature carefully, as it cannot be undone.',
    category: 'access-codes'
  },
  {
    q: 'How many codes should I generate at once?',
    a: 'Generate codes based on current demand. For regular operations, batches of 10-20 codes are manageable. During peak submission periods, you may need larger batches. Remember that codes are single-use, so generate enough to meet student needs.',
    category: 'access-codes'
  },

  // Certification
  {
    q: 'How do I generate a Thesis Certification for a student?',
    a: 'Follow these steps:\n\nStep 1: Navigate to "Certifications & Forms" in the sidebar.\n\nStep 2: Locate the thesis in the list (by student name/title; tracking code may be shown depending on the view).\n\nStep 3: Verify it is approved:\n   • Certificates are only generated for "Approved" theses\n\nStep 4: Verify the student\'s identity if needed (check ID or other verification).\n\nStep 5: Click "Generate Certificate".\n\nStep 6: Fill out the request details if prompted, then click "Generate Certificate" again to confirm.\n\nStep 7: The PDF will automatically download to your device.\n   • Filename format: Certificate_<trackingCode>.pdf\n\nStep 8: Open the downloaded PDF to review, print, and release it to the student.\n\nNote: If your browser blocks downloads, allow downloads for the site and try again.',
    category: 'certification'
  },
  {
    q: 'What information is required to generate a certificate?',
    a: 'You need the student\'s tracking code. The system will automatically pull: thesis title, author names, department, submission date, and approval date. Verify the student\'s identity if needed before generating the certificate.',
    category: 'certification'
  },
  {
    q: 'Can I generate certificates for pending or rejected theses?',
    a: 'No. Certificates can only be generated for approved theses. The system will verify the thesis status before allowing certificate generation. If a thesis is pending or rejected, the student must wait for approval first.',
    category: 'certification'
  },
  {
    q: 'How long should certificate processing take?',
    a: 'Normal processing time is within 10 minutes during office hours. The system generates certificates instantly once the tracking code is verified. Delays may occur during peak periods or near closing time, in which case certificates may be released the next business day.',
    category: 'certification'
  },
  {
    q: 'What forms are available in Certifications & Forms?',
    a: 'The section provides:\n\n✓ Thesis Certificate generation (for approved theses)\n\n✓ Consent Form generation (for approved theses)\n\nBoth documents are generated and then automatically downloaded as PDF files.',
    category: 'certification'
  },
  {
    q: 'How do I generate a consent form and select chapters?',
    a: 'Follow these steps:\n\nStep 1: Navigate to "Certifications & Forms".\n\nStep 2: Locate the approved thesis.\n\nStep 3: Click "Generate Form".\n\nStep 4: Fill out the request details if prompted.\n\nStep 5: Choose chapters:\n   • Select exactly ONE chapter to be delivered\n   • Full copies will not be provided\n\nStep 6: Click "Generate Form" to confirm.\n\nStep 7: The PDF will automatically download.\n   • Filename format: Form_<trackingCode>_ChapterX.pdf',
    category: 'certification'
  },
  {
    q: 'How long do deleted theses stay in the Deleted Theses page?',
    a: 'Deleted theses are retained for 30 days.\n\nStep 1: If you need to restore a thesis, go to "Deleted Theses" in the sidebar.\n\nStep 2: Find the thesis and click "Recover".\n\nImportant: After 30 days, deleted theses are permanently removed and can no longer be recovered.',
    category: 'browsing'
  },
  {
    q: 'What does the "New" label mean in the repository?',
    a: 'The "New" label appears only for theses uploaded within the last 7 days. If a thesis is older than 7 days, the label will not appear.',
    category: 'browsing'
  },

  // Browsing & Repository
  {
    q: 'How do I find a thesis quickly in the repository?',
    a: 'Use "Browse Repository" and utilize the search bar to search by title, author, department, keywords, or any text content. You can also filter by department, year, status, and other criteria. The detail drawer provides quick access to metadata and actions without leaving the browse page.',
    category: 'browsing'
  },
  {
    q: 'How do I view thesis details?',
    a: 'In Browse Repository, click on any thesis card to open the detail drawer. This shows: title, authors, department, abstract, keywords, submission date, status, and action buttons. You can also click "View Full Details" to open the complete thesis page with the PDF viewer.',
    category: 'browsing'
  },
  {
    q: 'Can I edit thesis information after approval?',
    a: 'Contact the system administrator for post-approval edits. Regular librarians typically cannot edit thesis metadata after approval. If corrections are needed, document the issue and coordinate with the administrator.',
    category: 'browsing'
  },
  {
    q: 'How do I view executive summaries?',
    a: 'In Review Submissions or Browse Repository, open a thesis detail view. If an executive summary was uploaded, you\'ll see a "View Executive Summary" button. Click it to open the executive summary PDF in a separate viewer.',
    category: 'browsing'
  },
  {
    q: 'Why is a thumbnail missing for a thesis?',
    a: 'Thumbnails may be missing if Poppler (PDF processing tool) is not available on the server, or if the source PDF is invalid/corrupted. A fallback thumbnail will appear. Ensure Poppler is installed and the PDF is accessible. Contact the administrator if thumbnails consistently fail to generate.',
    category: 'browsing'
  },
  {
    q: 'Can I download thesis documents?',
    a: 'Yes, librarians have download access. In the thesis detail view, you\'ll see download options for both the full manuscript and executive summary (if available). Downloads are logged for audit purposes.',
    category: 'browsing'
  },

  // Analytics
  {
    q: 'How do I view usage analytics?',
    a: 'Go to "Analytics" in the sidebar (if available). This section provides insights into: thesis views, downloads, popular departments, submission trends, and user access patterns. Analytics help track repository usage and identify popular content.',
    category: 'analytics'
  },
  {
    q: 'What analytics are available?',
    a: 'Available analytics include: total theses, submissions by department, view counts, download counts, submission trends over time, popular keywords, and access patterns. Some advanced analytics may require administrator access.',
    category: 'analytics'
  },
  {
    q: 'How do I track submission activity?',
    a: 'The Activity Log (if available) records all system activities including submissions, approvals, rejections, and access code usage. Review the log to track submission patterns, identify issues, and monitor system usage.',
    category: 'analytics'
  },

  // Privacy & Security
  {
    q: 'What are our data privacy obligations?',
    a: 'Always protect student information. Follow the Philippine Data Privacy Act (RA 10173): collect only necessary data, use HTTPS for secure connections, restrict access to authorized staff only, never export or share theses or personal data outside approved processes, and maintain confidentiality of all student records.',
    category: 'privacy'
  },
  {
    q: 'Who can access student personal information?',
    a: 'Only authorized librarians and administrators can access student personal information. This includes names, SR-Codes, emails, and submission data. Never share this information with unauthorized parties. All access is logged for audit purposes.',
    category: 'privacy'
  },
  {
    q: 'How should I handle data requests from students?',
    a: 'Students may request access to their personal data or request deletion (subject to legal retention policies). Coordinate with the administrator to handle such requests in compliance with the Data Privacy Act. Document all data access and deletion requests.',
    category: 'privacy'
  },
  {
    q: 'What security practices should I follow?',
    a: 'Always log out when finished, never share your login credentials, use strong passwords, report suspicious activity immediately, keep user data confidential, and follow all library security protocols. Report any security concerns to the administrator.',
    category: 'privacy'
  },

  // Troubleshooting
  {
    q: 'What if I can\'t find a student\'s thesis?',
    a: 'Use the search function in Browse Repository with the tracking code, student name, or title. Check all status filters (Pending, Approved, Rejected). If still not found, verify the tracking code with the student and check if it was submitted correctly.',
    category: 'troubleshooting'
  },
  {
    q: 'How do I handle system errors or bugs?',
    a: 'Document the error: what you were doing, what happened, error messages (if any), and when it occurred. Report this to the system administrator immediately. Do not attempt to fix system issues yourself. Continue with manual processes if needed while the issue is resolved.',
    category: 'troubleshooting'
  },
  {
    q: 'What if a student\'s submission is stuck in pending?',
    a: 'Check if the thesis is actually in the Review Submissions queue. If it\'s not visible, there may be a system issue. Verify the submission was completed successfully. If confirmed submitted but not visible, contact the administrator to investigate.',
    category: 'troubleshooting'
  },
  {
    q: 'How do I contact the administrator?',
    a: 'Use the system\'s contact feature (if available) or reach out via email/phone. Provide detailed information about your issue, including screenshots if possible. For urgent matters, contact directly through the library\'s administrative channels.',
    category: 'troubleshooting'
  },
  {
    q: 'What if I accidentally approve or reject the wrong thesis?',
    a: 'Contact the administrator immediately. Document what happened and which thesis was affected. The administrator can reverse the decision if necessary. Always double-check thesis details before confirming decisions.',
    category: 'troubleshooting'
  }
]

const categories: { id: FAQCategory; label: string; icon: string }[] = [
  { id: 'all', label: 'All Questions', icon: '📋' },
  { id: 'review', label: 'Review Process', icon: '✅' },
  { id: 'access-codes', label: 'Access Codes', icon: '🔑' },
  { id: 'certification', label: 'Certification', icon: '📜' },
  { id: 'browsing', label: 'Repository', icon: '📚' },
  { id: 'analytics', label: 'Analytics', icon: '📊' },
  { id: 'privacy', label: 'Privacy & Security', icon: '🔒' },
  { id: 'troubleshooting', label: 'Troubleshooting', icon: '🛠️' }
]

export default function FAQ({ route = '/librarian/faq' }: { route?: string }) {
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
    <LibrarianLayout route={route}>
      <div className="section-card p-6">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-chocolate mb-2">Frequently Asked Questions</h1>
          <p className="text-sm text-chocolate/70">Find answers to common questions about using the librarian interface</p>
        </div>

        {/* Search Bar */}
        <div className="mb-4">
          <div className="relative">
            <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-chocolate/40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search FAQs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-primary/20 bg-white text-sm text-chocolate placeholder:text-chocolate/40 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-chocolate/40 hover:text-chocolate text-sm"
              >
                ✕
              </button>
            )}
          </div>
            </div>

        {/* Category Filters */}
        <div className="mb-4 flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => {
                setSelectedCategory(cat.id)
                setOpenIndex(null)
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                selectedCategory === cat.id
                  ? 'bg-primary text-white shadow-md'
                  : 'bg-white text-chocolate border border-primary/20 hover:bg-accent/50'
              }`}
            >
              <span className="mr-1.5">{cat.icon}</span>
              {cat.label}
            </button>
          ))}
        </div>

        {/* Results Count */}
        <div className="mb-3 text-xs text-chocolate/60">
          {filteredFAQs.length === 0 ? (
            <span>No questions found. Try a different search or category.</span>
          ) : (
            <span>Showing {filteredFAQs.length} {filteredFAQs.length === 1 ? 'question' : 'questions'}</span>
          )}
        </div>

        {/* FAQ List */}
        <div className="space-y-2">
          {filteredFAQs.map((faq, index) => {
            const isOpen = openIndex === index
            return (
              <div
                key={index}
                className="bg-white rounded-lg border border-primary/10 overflow-hidden transition-all hover:shadow-sm"
              >
                <button
                  onClick={() => toggleFAQ(index)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left focus:outline-none focus:ring-2 focus:ring-primary/30 rounded-lg"
                >
                  <span className="flex-1 text-sm font-semibold text-chocolate pr-3">{faq.q}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-1.5 py-0.5 rounded-full bg-accent/50 text-chocolate/60">
                      {categories.find(c => c.id === faq.category)?.icon}
                    </span>
                    <svg
                      className={`w-4 h-4 text-primary transition-transform flex-shrink-0 ${isOpen ? 'transform rotate-180' : ''}`}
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
                  <div className="px-4 pb-3 pt-0">
                    <div className="pt-2 text-xs text-chocolate/80 leading-relaxed">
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
          <div className="text-center py-8 bg-accent/20 rounded-lg border border-primary/10">
            <svg className="w-12 h-12 mx-auto text-chocolate/30 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-chocolate/60 mb-1">No questions match your search</p>
            <p className="text-xs text-chocolate/50">Try different keywords or browse all categories</p>
          </div>
        )}

        {/* Tips Section */}
        <div className="mt-6 rounded-md bg-blue-50 border border-blue-200 px-4 py-3">
          <div className="flex items-start gap-2">
            <span className="text-blue-600 text-lg">💡</span>
            <div className="flex-1">
              <p className="text-xs font-semibold text-blue-900 mb-1">Important Reminders</p>
              <ul className="text-xs text-blue-800 space-y-1">
                <li>• Keep user data confidential and follow review guidelines</li>
                <li>• Report system issues to the administrator immediately</li>
                <li>• Always verify thesis information before approval</li>
                <li>• Follow the Philippine Data Privacy Act (RA 10173) in all operations</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </LibrarianLayout>
  )
}
