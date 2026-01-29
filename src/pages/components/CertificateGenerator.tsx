import React, { useState, useEffect } from 'react';
import CertificateRequestForm from './CertificateRequestForm';
import { buildApiUrl } from '../../utils/api';
import { sanitizeFilenamePart, triggerBlobDownload } from '../../utils/download';

interface CertificateGeneratorProps {
  thesis: any;
  onClose: () => void;
  onGenerated?: () => void;
  logoUrl?: string;
  autoGenerate?: boolean;
}

const CertificateGenerator: React.FC<CertificateGeneratorProps> = ({ 
  thesis, 
  onClose, 
  onGenerated,
  logoUrl = '/university-logo.jpg',
  autoGenerate = false,
}) => {
  const initialAuthors: string[] = thesis?.authors || [];

  const [formData, setFormData] = useState({
    studentNames: [initialAuthors[0] || '', initialAuthors[1] || '', initialAuthors[2] || ''],
    thesisTitle: thesis?.title || '',
    department: thesis?.department || '',
    year: thesis?.yearSubmitted?.toString() || new Date().getFullYear().toString(),
    date: new Date().toISOString().split('T')[0],
    certificateType: 'completion'
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [showRequestForm, setShowRequestForm] = useState(true);
  const [requestorData, setRequestorData] = useState<any>(null);

  // Update form data when thesis prop changes
  useEffect(() => {
    if (thesis) {
      const authorsArr: string[] = thesis.authors || [];

      setFormData({
        studentNames: [authorsArr[0] || '', authorsArr[1] || '', authorsArr[2] || ''],
        thesisTitle: thesis.title || '',
        department: thesis.department || '',
        year: thesis.yearSubmitted?.toString() || new Date().getFullYear().toString(),
        date: new Date().toISOString().split('T')[0],
        certificateType: 'completion'
      });
    }
  }, [thesis]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleStudentNameChange = (index: number, value: string) => {
    setFormData(prev => ({
      ...prev,
      studentNames: prev.studentNames.map((name, i) => i === index ? value : name)
    }));
  };

  const handleRequestFormSuccess = (data: any) => {
    setRequestorData(data);
    setShowRequestForm(false);
    // Librarian will review fields and click Generate manually
  };

  const generateCertificate = async (requestorInfo?: any) => {
    setIsGenerating(true);

    try {
      console.log('Certificate generation - Current formData:', formData);
      
      const validStudentNames = formData.studentNames.filter(name => name.trim() !== "");
      if (validStudentNames.length === 0) {
        alert("Please enter at least one student name.");
        setIsGenerating(false);
        return;
      }

      if (!thesis?.id) {
        alert('No thesis ID provided.');
        setIsGenerating(false);
        return;
      }

      // Build URL with requestor info and form data as query params
      const params = new URLSearchParams({
        thesis: thesis.id.toString(),
        type: 'certificate'
      });
      
      // Add custom form data (authors, department, title, date)
      // validStudentNames already declared above, reuse it
      if (validStudentNames.length > 0) {
        params.append('authors', validStudentNames.join(','));
      }
      if (formData.department) {
        params.append('department', formData.department);
      }
      if (formData.thesisTitle) {
        params.append('title', formData.thesisTitle);
      }
      if (formData.date) {
        params.append('date', formData.date);
      }
      
      if (requestorInfo || requestorData) {
        const info = requestorInfo || requestorData;
        if (info.requestor_name) params.append('requestor_name', info.requestor_name);
        if (info.gender) params.append('gender', info.gender);
        if (info.category) params.append('category', info.category);
        if (info.course) params.append('course', info.course);
      }

      const url = buildApiUrl(`/generate-document-from-library?${params.toString()}`);
      const response = await fetch(url, { method: 'GET' });
      
      if (!response.ok) {
        const text = await response.text();
        console.error('Backend PDF fetch error:', text);
        throw new Error('Failed to generate certificate on backend');
      }

      const blob = await response.blob();

      const tracking = sanitizeFilenamePart(thesis?.trackingCode || thesis?.tracking_code || thesis?.id?.toString() || 'UNKNOWN')
      const filename = `Certificate_${tracking}.pdf`
      triggerBlobDownload(blob, filename)

      if (onGenerated) onGenerated()
      alert('Certificate generated and downloaded successfully!')
      onClose()
    } catch (err) {
      console.error("Error:", err);
      alert("Failed to generate certificate.");
    } finally {
      setIsGenerating(false);
    }
  };

  // Show request form first
  if (showRequestForm) {
    return (
      <CertificateRequestForm
        thesis={thesis}
        docType="certificate"
        onClose={onClose}
        onSuccess={handleRequestFormSuccess}
      />
    );
  }

  return (
    <div className="fixed inset-0 bg-gray-400 bg-opacity-20 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center p-6 border-b border-gray-200">
          <h3 className="text-lg font-semibold">Generate Thesis Certificate</h3>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
          >
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          <form onSubmit={(e) => { e.preventDefault(); generateCertificate(); }} className="space-y-6">

            {/* Student Names */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Student Names <span className="text-green-600 text-xs">(Pre-filled from thesis data)</span>
              </label>
              <div className="space-y-2">
                {formData.studentNames.map((name, index) => (
                  <input
                    key={index}
                    type="text"
                    value={name}
                    onChange={(e) => handleStudentNameChange(index, e.target.value)}
                    placeholder={`Student ${index + 1} Name`}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                ))}
              </div>
              <p className="text-xs text-gray-600 mt-1">Enter up to 3 student names (editable if needed)</p>
            </div>

            {/* Thesis Title */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Thesis Title <span className="text-green-600 text-xs">(Pre-filled from thesis data)</span>
              </label>
              <textarea
                name="thesisTitle"
                value={formData.thesisTitle}
                onChange={handleInputChange}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Enter the thesis title"
              />
            </div>

            {/* Department */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Department <span className="text-green-600 text-xs">(Pre-filled from thesis data)</span>
              </label>
              <input
                type="text"
                name="department"
                value={formData.department}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g., College of Arts and Sciences"
              />
            </div>

            {/* Year and Date */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Year <span className="text-green-600 text-xs">(Pre-filled from thesis data)</span>
                </label>
                <input
                  type="text"
                  name="year"
                  value={formData.year}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Certificate Date <span className="text-blue-600 text-xs">(Current date)</span>
                </label>
                <input
                  type="date"
                  name="date"
                  value={formData.date}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Generate Button */}
            <div className="flex justify-end space-x-3 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-700 bg-gray-200 rounded-md hover:bg-gray-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isGenerating}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                {isGenerating ? 'Generating...' : 'Generate Certificate'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default CertificateGenerator;
