# Library-Based Digital Thesis Repository with Secure In-House Access and Usage Monitoring

## Project Overview

The **Library-Based Digital Thesis Repository** is a centralized, secure, and automated system designed to manage the scholarly works of Batangas State University TNEU-Lipa. It addresses the challenges of traditional manual archiving by providing an efficient platform for the submission, preservation, and discovery of digital theses while ensuring strict intellectual property protection.

The system operates on a localhost-based intranet environment, maintaining data sovereignty and preventing unauthorized external access. By integrating AI-driven content analysis and proactive security measures, it streamlines the research process for both students and library administrators.

## Key Features

* **AI-Powered Metadata Generation**: Utilizes the TF-IDF (Term Frequency-Inverse Document Frequency) algorithm to automatically extract keywords and tags from uploaded documents, enhancing searchability and organization.
* **Intelligent Recommendations**: Features a "Similar Thesis" engine that analyzes document abstracts and titles to suggest relevant studies to researchers.
* **Advanced Security Protocols**:
* **Anti-Screen Capture**: Proactively detects and intercepts screenshot attempts (via Print Screen or keyboard shortcuts) to protect sensitive research data.
* **Access Code System**: Employs unique, one-time alphanumeric codes for secure thesis submission and tracking.
* **Role-Based Access Control (RBAC)**: Distinct interfaces and permissions for Students, Librarians, and System Administrators.


* **Automated Documentation**: Generates essential administrative forms, including "Certificates of Utilization" and "Publicity Consent Forms," upon document approval.
* **Usage Analytics Dashboard**: Provides real-time visual insights into repository activity, popular research topics, and frequency of access.
* **Public Access Management**: Allows walk-in researchers to browse the repository by providing basic demographic information without requiring a permanent user account.

## Technical Architecture

The repository is built on a robust three-layer architecture to ensure scalability and security:

* **Frontend**: React.js with Tailwind CSS for a responsive and intuitive user interface.
* **Backend**: Django and Django REST Framework for secure business logic and API management.
* **Database**: PostgreSQL for structured data storage and Elasticsearch for high-speed, full-text search capabilities.
* **Caching & Optimization**: Redis for improving document retrieval performance and handling analytical queries.

## System Requirements

To ensure optimal performance, the server hosting the repository should meet the following minimum specifications:

* **Processor**: Intel Core i5 or AMD Ryzen 5 (or higher)
* **Memory**: 8GB RAM (16GB recommended for AI processing tasks)
* **Storage**: 500GB SSD (for document storage and database indexing)
* **Network**: Local Area Network (LAN) connectivity for campus-wide access.

---

*Developed by the College of Informatics and Computing Sciences at Batangas State University TNEU-Lipa.*
