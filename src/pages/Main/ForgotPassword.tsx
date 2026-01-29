const guidanceItems = [
  {
    title: '1. Contact the Admin',
    description:
      'Visit the Library Help Desk or reach out to the system administrator assigned to your program to request a password reset.',
  },
  {
    title: '2. Wait for Manual Reset',
    description:
      'An authorized staff member will update your password and provide the new credentials or a temporary password in person.',
  },
]

export default function ForgotPassword() {
  return (
    <main className="bg-white">
      <div className="container-page max-w-full lg:max-w-[1440px] mx-auto px-4 py-10">
        <div className="max-w-xl mx-auto section-card p-6 sm:p-8">
          <h1 className="text-2xl font-semibold text-chocolate">Password Assistance</h1>

          <p className="mt-6 text-sm text-chocolate/80 leading-relaxed">
            Automated password-reset emails are disabled for security. If you cannot access your account,
            please follow the steps below so a campus librarian or administrator can reset it for you.
          </p>

          <div className="mt-6 space-y-4">
            {guidanceItems.map((item) => (
              <div key={item.title} className="rounded-lg border border-chocolate/10 bg-accent-soft p-4">
                <p className="text-sm font-semibold text-chocolate">{item.title}</p>
                <p className="mt-1 text-sm text-chocolate/80">{item.description}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">Need help now?</p>
            <p className="mt-1">
              Visit the Library Help Desk during office hours or coordinate with your program’s assigned librarian. They
              can reset your password after verifying your identity.
            </p>
          </div>

          <div className="mt-8">
            <a
              href="#/login"
              className="block rounded-md bg-primary px-5 py-3 text-center text-sm font-semibold text-white shadow-soft hover:bg-primary-dark"
            >
              Return to Login
            </a>
          </div>
        </div>
      </div>
    </main>
  )
}


