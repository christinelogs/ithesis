#!/usr/bin/env python
"""
Test runner script for iThesis API tests
"""
import os
import sys
import subprocess
import django
from pathlib import Path

# Add the project root to Python path
project_root = Path(__file__).parent
sys.path.insert(0, str(project_root))

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'ithesis_backend.settings')
django.setup()

def run_tests():
    """Run all API tests with coverage"""
    print("Running iThesis API Tests...")
    print("=" * 50)
    
    # Test commands
    test_commands = [
        {
            'name': 'Unit Tests',
            'command': ['python', '-m', 'pytest', 'tests/test_error_dashboard_api.py', '-v', '--tb=short']
        },
        {
            'name': 'Health API Tests',
            'command': ['python', '-m', 'pytest', 'tests/test_health_api.py', '-v', '--tb=short']
        },
        {
            'name': 'Cache API Tests',
            'command': ['python', '-m', 'pytest', 'tests/test_cache_api.py', '-v', '--tb=short']
        },
        {
            'name': 'Integration Tests',
            'command': ['python', '-m', 'pytest', 'tests/test_api_integration.py', '-v', '--tb=short']
        },
        {
            'name': 'All Tests with Coverage',
            'command': ['python', '-m', 'pytest', 'tests/', '--cov=apps', '--cov-report=html:htmlcov', '--cov-report=term-missing', '-v']
        }
    ]
    
    results = []
    
    for test in test_commands:
        print(f"\nRunning {test['name']}...")
        print("-" * 30)
        
        try:
            result = subprocess.run(
                test['command'],
                cwd=project_root,
                capture_output=True,
                text=True,
                timeout=300  # 5 minute timeout
            )
            
            if result.returncode == 0:
                print(f"PASSED: {test['name']}")
                results.append((test['name'], True, result.stdout))
            else:
                print(f"FAILED: {test['name']}")
                print("STDOUT:", result.stdout)
                print("STDERR:", result.stderr)
                results.append((test['name'], False, result.stderr))
                
        except subprocess.TimeoutExpired:
            print(f"TIMEOUT: {test['name']}")
            results.append((test['name'], False, "Test timed out"))
        except Exception as e:
            print(f"ERROR: {test['name']} - {e}")
            results.append((test['name'], False, str(e)))
    
    # Summary
    print("\n" + "=" * 50)
    print("TEST SUMMARY")
    print("=" * 50)
    
    passed = sum(1 for _, success, _ in results if success)
    total = len(results)
    
    for name, success, output in results:
        status = "PASSED" if success else "FAILED"
        print(f"{name}: {status}")
    
    print(f"\nOverall: {passed}/{total} test suites passed")
    
    if passed == total:
        print("SUCCESS: All tests passed! API is ready for production.")
        return 0
    else:
        print("WARNING: Some tests failed. Please review the output above.")
        return 1

def run_specific_test(test_file):
    """Run a specific test file"""
    print(f"Running {test_file}...")
    
    try:
        result = subprocess.run([
            'python', '-m', 'pytest', f'tests/{test_file}', '-v', '--tb=short'
        ], cwd=project_root, timeout=300)
        
        if result.returncode == 0:
            print(f"PASSED: {test_file}")
        else:
            print(f"FAILED: {test_file}")
            
        return result.returncode
        
    except subprocess.TimeoutExpired:
        print(f"TIMEOUT: {test_file}")
        return 1
    except Exception as e:
        print(f"ERROR: {test_file} - {e}")
        return 1

if __name__ == '__main__':
    if len(sys.argv) > 1:
        # Run specific test
        test_file = sys.argv[1]
        exit_code = run_specific_test(test_file)
    else:
        # Run all tests
        exit_code = run_tests()
    
    sys.exit(exit_code)
