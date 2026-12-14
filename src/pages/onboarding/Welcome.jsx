
import "./Welcome.css";

function Welcome({ onNavigate }) {
  const accountTypes = [
    {
      icon: "♙",
      title: "Patient",
      description:
        "Manage your prescriptions, access QR codes, and find pharmacies with available medicines.",
      action: "Create Patient Account",
      type: "patient",
    },
    {
      icon: "⚕",
      title: "Doctor",
      description:
        "Create digital prescriptions and provide patients with secure prescription QR codes.",
      action: "Register as Doctor",
      type: "doctor",
    },
    {
      icon: "✚",
      title: "Pharmacy",
      description:
        "Manage medicine inventory, verify prescriptions, and serve patients through MedQR.",
      action: "Register Pharmacy",
      type: "pharmacy",
    },
  ];

  return (
    <div className="welcome-container">

      {/* Header */}
      <header className="welcome-header">
        <div className="welcome-logo">
          <div className="welcome-logo-icon">✚</div>
          <span>MedQR</span>
        </div>

        <div className="header-actions">
          <span>Already have an account?</span>
          <button
            className="header-login-button"
            onClick={() => onNavigate("login")}
          >
            Sign In
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <main className="welcome-main">

        <section className="welcome-hero">
          <span className="welcome-tag">
            DIGITAL PRESCRIPTION & PHARMACY NETWORK
          </span>

          <h1>
            Healthcare,
            <span> connected.</span>
          </h1>

          <p>
            A smarter way to manage prescriptions, discover
            available medicines, and connect with participating
            pharmacies.
          </p>
        </section>

        {/* Account Selection */}
        <section className="account-section">

          <div className="account-heading">
            <h2>How would you like to use MedQR?</h2>
            <p>
              Choose your account type to get started.
            </p>
          </div>

          <div className="account-grid">

            {accountTypes.map((account) => (
              <div className="account-card" key={account.type}>

                <div className="account-icon">
                  {account.icon}
                </div>

                <h3>{account.title}</h3>

                <p>{account.description}</p>

                <button
                  className="account-button"
                  onClick={() =>
                    onNavigate(`register-${account.type}`)
                  }
                >
                  {account.action}
                  <span>→</span>
                </button>

              </div>
            ))}

          </div>
        </section>

        {/* Information Section */}
        <section className="welcome-information">
          <div>
            <span className="information-icon">✓</span>
            <div>
              <strong>Secure Access</strong>
              <p>Protected account access</p>
            </div>
          </div>

          <div>
            <span className="information-icon">✚</span>
            <div>
              <strong>Connected Healthcare</strong>
              <p>Doctors, patients, and pharmacies</p>
            </div>
          </div>

          <div>
            <span className="information-icon">⌕</span>
            <div>
              <strong>Medicine Discovery</strong>
              <p>Find participating pharmacies</p>
            </div>
          </div>
        </section>

      </main>

      {/* Footer */}
      <footer className="welcome-footer">
        <span>© 2026 MedQR. All rights reserved.</span>
        <span>Digital Prescription & Pharmacy Network</span>
      </footer>

    </div>
  );
}

export default Welcome;