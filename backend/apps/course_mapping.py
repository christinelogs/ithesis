"""
Course mapping utility for department-to-course relationships.
Maps departments to their available courses based on the official course list.
"""

# Official course list from the system
ALL_COURSES = [
    "BS Information Technology",
    "BSBA Major in Human Resource Management",
    "BSBA Major in Marketing Management",
    "BSBA Major Operations Management",
    "Bachelor of Science in Management Accounting",
    "Bachelor in Public Administration",
    "BSED Major in English",
    "BSED Major in Mathematics",
    "BSED Major in Science",
    "BA Communication",
    "BS Psychology",
    "Bachelor of Computer Engineering Technology",
    "Bachelor of Electrical Engineering Technology",
    "Bachelor of Electronics Engineering Technology",
    "Bachelor of Instrumentation & Control",
]

# Department code to courses mapping
DEPARTMENT_COURSE_MAPPING = {
    'CICS': [
        "BS Information Technology",
    ],
    'CABE': [
        "BSBA Major in Human Resource Management",
        "BSBA Major in Marketing Management",
        "BSBA Major Operations Management",
        "Bachelor of Science in Management Accounting",
        "Bachelor in Public Administration",
    ],
    'CTE': [
        "BSED Major in English",
        "BSED Major in Mathematics",
        "BSED Major in Science",
    ],
    'CAS': [
        "BA Communication",
        "BS Psychology",
    ],
    'CET': [
        "Bachelor of Computer Engineering Technology",
        "Bachelor of Electrical Engineering Technology",
        "Bachelor of Electronics Engineering Technology",
        "Bachelor of Instrumentation & Control",
    ],
}

def get_department_for_course(course_name: str):
    """
    Reverse lookup: given an official course name, return its department code.

    Args:
        course_name (str): Course name (must match one of ALL_COURSES)

    Returns:
        str | None: Department code (e.g., 'CICS') or None if not found
    """
    if not course_name:
        return None
    for dept_code, courses in DEPARTMENT_COURSE_MAPPING.items():
        if course_name in courses:
            return dept_code
    return None

def get_courses_for_department(dept_code):
    """
    Get list of courses for a given department code.
    
    Args:
        dept_code (str): Department code (e.g., 'CICS', 'CABE', etc.)
    
    Returns:
        list: List of course names for the department, or empty list if not found
    """
    return DEPARTMENT_COURSE_MAPPING.get(dept_code, [])

def get_all_courses():
    """
    Get all available courses.
    
    Returns:
        list: List of all course names
    """
    return ALL_COURSES.copy()

def map_department_to_course(dept_code, course_hint=None):
    """
    Map a department code to a specific course.
    If course_hint is provided and matches a course for the department, return it.
    Otherwise, return the first course for the department or None.
    
    Args:
        dept_code (str): Department code
        course_hint (str, optional): Preferred course name to match
    
    Returns:
        str: Course name or None if no match found
    """
    courses = get_courses_for_department(dept_code)
    if not courses:
        return None
    
    # If course_hint provided, try to match it
    if course_hint:
        course_hint_lower = course_hint.lower().strip()
        for course in courses:
            if course_hint_lower in course.lower() or course.lower() in course_hint_lower:
                return course
    
    # Return first course as default
    return courses[0] if courses else None

def is_valid_course(course_name):
    """
    Check if a course name is in the official course list.
    
    Args:
        course_name (str): Course name to validate
    
    Returns:
        bool: True if course is valid, False otherwise
    """
    return course_name in ALL_COURSES

