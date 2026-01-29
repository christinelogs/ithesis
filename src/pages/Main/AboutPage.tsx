import { useState, useEffect } from 'react'

interface AboutSection {
  id: string
  title: string
  content: React.ReactNode
}

export default function AboutPage() {
  const [activeSection, setActiveSection] = useState('what-is-ithesis')

  useEffect(() => {
    // Handle hash navigation
    const handleHashChange = () => {
      const hash = window.location.hash
      if (hash.includes('#/about#')) {
        const sectionId = hash.split('#/about#')[1]
        if (sectionId && sections.some(section => section.id === sectionId)) {
          setActiveSection(sectionId)
        }
      }
    }

    // Check initial hash
    handleHashChange()

    // Listen for hash changes
    window.addEventListener('hashchange', handleHashChange)
    
    return () => {
      window.removeEventListener('hashchange', handleHashChange)
    }
  }, [])

  const sections: AboutSection[] = [
    {
      id: 'what-is-ithesis',
      title: 'What is iThesis?',
      content: (
        <div className="space-y-4">
          <p className="text-chocolate/80 leading-relaxed">
            iThesis is a comprehensive digital thesis repository developed specifically for Batangas State University — 
            The National Engineering University, Lipa Campus. This innovative platform serves as a centralized hub 
            for academic research, providing secure, in-house access to past undergraduate and graduate theses across 
            all departments and disciplines.
          </p>
          <p className="text-chocolate/80 leading-relaxed">
            The system is designed to streamline research processes by offering organized archives, powerful search 
            capabilities, and an intuitive user interface that supports academic exploration while maintaining the 
            integrity and security of student research works.
          </p>
          <div className="bg-accent/20 p-4 rounded-lg">
            <h4 className="font-semibold text-chocolate mb-2">Key Features:</h4>
            <ul className="list-disc list-inside space-y-1 text-sm text-chocolate/80">
              <li>Secure in-house access with restricted copy-paste and screenshot protection</li>
              <li>Smart search and filtering by keywords, department, and abstract content</li>
              <li>Organized categorization by departments (CICS, CABE, CAS, and more)</li>
              <li>Usage analytics to track research trends and popular topics</li>
              <li>Accessible interface designed for all users including screen-reader compatibility</li>
            </ul>
          </div>
        </div>
      )
    },
    {
      id: 'mission-vision',
      title: 'Mission & Vision',
      content: (
        <div className="space-y-6">
          <div className="bg-primary/5 p-6 rounded-lg border-l-4 border-primary">
            <h3 className="text-lg font-semibold text-primary mb-3">Library Vision</h3>
            <p className="text-chocolate/80 leading-relaxed">
              The University Library envisions to obtain a world class collection of books necessary in the development of efficient leaders and professionals in the field of engineering, architecture, science, arts, education, information technology, and other disciplines.
            </p>
          </div>

          <div className="bg-accent/20 p-6 rounded-lg border-l-4 border-accent">
            <h3 className="text-lg font-semibold text-chocolate mb-3">Library Mission</h3>
            <p className="text-chocolate/80 leading-relaxed">
              In line with its vision, the University Library is committed to continuously maintain adequate, well-chosen and well selected print and non-print materials in support to the different curricula and programs of the University.
            </p>
          </div>

          <div className="bg-blue-50 p-6 rounded-lg border-l-4 border-blue-300">
            <h3 className="text-lg font-semibold text-chocolate mb-3">Library Goals & Objectives</h3>
            <div className="text-chocolate/80 leading-relaxed space-y-3">
              <p>
                The Batangas State University Library aims to provide adequate, well-chosen print and non-print materials which are supportive of the institution.
              </p>
              <p>
                It also aims to aid the BSU community in their educational, informational, and recreational research endeavors.
              </p>
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'contact-us',
      title: 'Contact Us',
      content: (
        <div className="space-y-6">
          <div className="bg-primary/5 p-6 rounded-lg">
            <h3 className="text-lg font-semibold text-primary mb-4">Library Services Contact Information</h3>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <h4 className="font-semibold text-chocolate mb-2">📧 Email</h4>
                <p className="text-chocolate/80">library.lipa@g.batstate-u.edu.ph</p>
              </div>
              <div>
                <h4 className="font-semibold text-chocolate mb-2">📞 Phone</h4>
                <p className="text-chocolate/80">+63 (43) 3110, 3136</p>
              </div>
              <div>
                <h4 className="font-semibold text-chocolate mb-2">🕒 Library Open Hours</h4>
                <p className="text-chocolate/80">
                  Monday to Friday: 7:00 AM - 6:00 PM<br />
                  Saturday: 8:00 AM - 5:00 PM
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-chocolate mb-2">📍 Library Website and Location</h4>
                <p className="text-chocolate/80">5th Floor ABB (Andres Bonifacio Building)</p>
              </div>
            </div>
          </div>

          <div className="bg-accent/20 p-6 rounded-lg">
            <h3 className="text-lg font-semibold text-chocolate mb-4">Technical Support</h3>
            <div className="space-y-3">
              <div>
                <h4 className="font-semibold text-chocolate">For Technical Issues</h4>
                <p className="text-chocolate/80">Contact the CICS Department for system-related problems</p>
              </div>
              <div>
                <h4 className="font-semibold text-chocolate">For Access Problems</h4>
                <p className="text-chocolate/80">Contact Library Services for account and access issues</p>
              </div>
            </div>
          </div>

          <div className="bg-section-wash p-6 rounded-lg">
            <h3 className="text-lg font-semibold text-chocolate mb-4">University Information</h3>
            <div className="grid md:grid-cols-2 gap-4 text-sm">
              <div>
                <h4 className="font-semibold text-chocolate">Main Website</h4>
                <p className="text-chocolate/80">www.batstate-u.edu.ph</p>
              </div>
              <div>
                <h4 className="font-semibold text-chocolate">Lipa Campus</h4>
                <p className="text-chocolate/80">www.lipa.batstate-u.edu.ph</p>
              </div>
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'feedback',
      title: 'Feedback',
      content: (
        <div className="space-y-6">
          <div className="text-center mb-6">
            <h3 className="text-xl font-semibold text-chocolate mb-2">We Value Your Feedback</h3>
            <p className="text-chocolate/70">Help us improve iThesis by sharing your thoughts and suggestions</p>
          </div>

          <div className="bg-primary/5 p-6 rounded-lg">
            <h4 className="font-semibold text-chocolate mb-4">How to Submit Feedback</h4>
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <span className="text-primary font-bold">1.</span>
                <div>
                  <p className="font-semibold text-chocolate">Email Us</p>
                  <p className="text-chocolate/80">Send your feedback to library.lipa@g.batstate-u.edu.ph</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="text-primary font-bold">2.</span>
                <div>
                  <p className="font-semibold text-chocolate">Visit the Library</p>
                  <p className="text-chocolate/80">Speak directly with library staff during office hours</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="text-primary font-bold">3.</span>
                <div>
                  <p className="font-semibold text-chocolate">Contact CICS Department</p>
                  <p className="text-chocolate/80">For technical feedback and system improvements</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-accent/20 p-6 rounded-lg">
            <h4 className="font-semibold text-chocolate mb-4">What We're Looking For</h4>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <h5 className="font-semibold text-chocolate mb-2">User Experience</h5>
                <ul className="text-sm text-chocolate/80 space-y-1">
                  <li>• Interface improvements</li>
                  <li>• Navigation suggestions</li>
                  <li>• Accessibility concerns</li>
                </ul>
              </div>
              <div>
                <h5 className="font-semibold text-chocolate mb-2">System Features</h5>
                <ul className="text-sm text-chocolate/80 space-y-1">
                  <li>• New feature requests</li>
                  <li>• Search functionality</li>
                  <li>• Performance issues</li>
                </ul>
              </div>
            </div>
          </div>

        </div>
      )
    }
  ]

  const currentSection = sections.find(section => section.id === activeSection)

  return (
    <div className="min-h-screen bg-white">
      <div className="container-page max-w-full lg:max-w-[1440px] mx-auto px-4 py-8">
        <div className="grid lg:grid-cols-4 gap-8">
          {/* Sidebar Navigation */}
          <div className="lg:col-span-1">
            <div className="sticky top-8">
              <h2 className="text-xl font-bold text-chocolate mb-6">About iThesis</h2>
              <nav className="space-y-2">
                {sections.map((section) => (
                  <button
                    key={section.id}
                    onClick={() => setActiveSection(section.id)}
                    className={`w-full text-left px-4 py-3 rounded-lg transition-colors ${
                      activeSection === section.id
                        ? 'bg-primary text-white'
                        : 'text-chocolate/80 hover:bg-accent/50 hover:text-chocolate'
                    }`}
                  >
                    {section.title}
                  </button>
                ))}
              </nav>
            </div>
          </div>

          {/* Main Content */}
          <div className="lg:col-span-3">
            <div className="bg-white rounded-lg shadow-soft border border-primary/10 p-8">
              {currentSection && (
                <>
                  <h1 className="text-2xl font-bold text-chocolate mb-6">{currentSection.title}</h1>
                  <div className="prose prose-chocolate max-w-none">
                    {currentSection.content}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
