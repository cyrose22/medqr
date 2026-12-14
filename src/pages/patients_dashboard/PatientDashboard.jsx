import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import MyPrescriptions from "../prescription_dashboard/MyPrescriptions";
import PatientQRCodes from "../qr_dashboard/PatientQRCodes";
import "./PatientDashboard.css";

function PatientDashboard({ onNavigate }) {
  const [activePage, setActivePage] = useState("dashboard");
  const [profile, setProfile] = useState(null);
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      if (!user) {
        onNavigate?.("login");
        return;
      }

      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone, role")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      if (!profileData || profileData.role !== "patient") {
        throw new Error("This page is only available to patient accounts.");
      }

      const { data: prescriptionData, error: prescriptionError } =
        await supabase
          .from("prescriptions")
          .select("*")
          .order("created_at", { ascending: false });

      if (prescriptionError) throw prescriptionError;

      setProfile({
        ...profileData,
        email: profileData.email || user.email,
      });

      setPrescriptions(prescriptionData || []);
    } catch (err) {
      setError(err.message || "Unable to load your dashboard.");
    } finally {
      setLoading(false);
    }
  }, [onNavigate]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setAccountMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  const sortedPrescriptions = useMemo(() => {
    return [...prescriptions].sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime()
    );
  }, [prescriptions]);

  const getStatus = (prescription) =>
    String(
      prescription.status ||
        prescription.prescription_status ||
        "Pending"
    );

  const getReference = (prescription) =>
    prescription.prescription_number ||
    prescription.reference_number ||
    `RX-${String(prescription.id || "").slice(0, 8)}`;

  const formatDate = (value) => {
    if (!value) return "—";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("en-PH", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const activeCount = prescriptions.filter((prescription) =>
    ["active", "issued", "approved", "pending"].includes(
      getStatus(prescription).toLowerCase()
    )
  ).length;

  const userInitial = (profile?.full_name || "P")
    .trim()
    .charAt(0)
    .toUpperCase();

  const changePage = (page) => {
    setActivePage(page);
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    setError("");

    try {
      const { error: logoutError } = await supabase.auth.signOut();
      if (logoutError) throw logoutError;
      onNavigate?.("login");
    } catch (err) {
      setError(err.message || "Unable to sign out. Please try again.");
      setLoggingOut(false);
    }
  };

  const navigation = [
    { id: "dashboard", label: "Dashboard", icon: "⌂" },
    { id: "prescriptions", label: "My Prescriptions", icon: "▤" },
    { id: "qr", label: "QR Codes", icon: "▦" },
  ];

  const pageTitles = {
    dashboard: "Patient Portal",
    prescriptions: "My Prescriptions",
    qr: "QR Codes",
    profile: "My Profile",
  };

  const renderEmptyState = (icon, title, description) => (
    <div className="pd-empty-state">
      <div className="pd-empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );

  const renderPrescriptionTable = (items) => (
    <div className="pd-table-wrap">
      <table className="pd-table">
        <thead>
          <tr>
            <th>Prescription ID</th>
            <th>Date issued</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((prescription) => (
            <tr key={prescription.id}>
              <td><strong>{getReference(prescription)}</strong></td>
              <td>{formatDate(prescription.created_at)}</td>
              <td>
                <span
                  className={`pd-status status-${getStatus(prescription)
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")}`}
                >
                  {getStatus(prescription)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const renderDashboard = () => (
    <>
      <section className="pd-welcome">
        <div>
          <span className="pd-eyebrow">PATIENT OVERVIEW</span>
          <h1>Good day, {profile?.full_name?.split(" ")[0] || "Patient"}!</h1>
          <p>Here's an overview of your healthcare activity.</p>
        </div>

        <div className="pd-date-card">
          <span>▦</span>
          {new Date().toLocaleDateString("en-PH", {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric",
          })}
        </div>
      </section>

      <section className="pd-stats">
        <article className="pd-stat-card">
          <div className="pd-stat-heading">
            <span className="pd-stat-icon green">▤</span>
            <span>ALL PRESCRIPTIONS</span>
          </div>
          <strong className="pd-stat-number">{prescriptions.length}</strong>
          <p>Total prescriptions issued to you</p>
        </article>

        <article className="pd-stat-card">
          <div className="pd-stat-heading">
            <span className="pd-stat-icon blue">✓</span>
            <span>ACTIVE PRESCRIPTIONS</span>
          </div>
          <strong className="pd-stat-number">{activeCount}</strong>
          <p>Prescriptions currently in progress</p>
        </article>

        <article className="pd-stat-card">
          <div className="pd-stat-heading">
            <span className="pd-stat-icon purple">◷</span>
            <span>RECENT RECORDS</span>
          </div>
          <strong className="pd-stat-number">
            {Math.min(sortedPrescriptions.length, 5)}
          </strong>
          <p>Your latest prescription records</p>
        </article>
      </section>

      <section className="pd-panel">
        <div className="pd-panel-heading">
          <div>
            <h2>Recent Prescriptions</h2>
            <p>Your latest prescription records.</p>
          </div>
          <button
            className="pd-text-button"
            onClick={() => changePage("prescriptions")}
          >
            View all <span>→</span>
          </button>
        </div>

        {sortedPrescriptions.length === 0
          ? renderEmptyState(
              "▤",
              "No prescriptions yet",
              "Prescriptions issued by your doctor will appear here."
            )
          : renderPrescriptionTable(sortedPrescriptions.slice(0, 5))}
      </section>

      <section className="pd-quick-access">
        <div>
          <span className="pd-quick-label">QUICK ACCESS</span>
          <h2>Your digital prescriptions, in one place.</h2>
          <p>
            Access your prescription records and QR codes whenever you need them.
          </p>
        </div>

        <div className="pd-quick-actions">
          <button onClick={() => changePage("prescriptions")}>
            View prescriptions <span>→</span>
          </button>
          <button
            className="pd-quick-secondary"
            onClick={() => changePage("qr")}
          >
            View QR codes
          </button>
        </div>
      </section>
    </>
  );

  const renderPrescriptions = () => (
    <MyPrescriptions
      prescriptions={sortedPrescriptions}
      loading={loading}
    />
  );

  const renderQrCodes = () => (
    <PatientQRCodes
      prescriptions={sortedPrescriptions}
      loading={loading}
    />
  );

  const renderProfile = () => (
    <section className="pd-panel pd-page-panel">
      <span className="pd-eyebrow">ACCOUNT INFORMATION</span>
      <h2>My Profile</h2>
      <p className="pd-page-description">
        Review your registered patient account information.
      </p>

      <div className="pd-profile-heading">
        <div className="pd-profile-avatar">{userInitial}</div>
        <div>
          <h3>{profile?.full_name || "Patient"}</h3>
          <span>Patient Account</span>
        </div>
      </div>

      <div className="pd-profile-grid">
        <div className="pd-profile-field">
          <span>Full Name</span>
          <strong>{profile?.full_name || "Not provided"}</strong>
        </div>
        <div className="pd-profile-field">
          <span>Email Address</span>
          <strong>{profile?.email || "Not provided"}</strong>
        </div>
        <div className="pd-profile-field">
          <span>Mobile Number</span>
          <strong>{profile?.phone || "Not provided"}</strong>
        </div>
        <div className="pd-profile-field">
          <span>Account Type</span>
          <strong>Patient</strong>
        </div>
      </div>
    </section>
  );

  if (loading) {
    return (
      <div className="pd-loading">
        <div className="pd-spinner" />
        <strong>Preparing your dashboard</strong>
        <p>Please wait while we securely load your information.</p>
      </div>
    );
  }

  return (
    <div
      className={`pd-app ${sidebarCollapsed ? "pd-collapsed" : ""} ${
        mobileMenuOpen ? "pd-mobile-open" : ""
      }`}
    >
      <aside className={`pd-navigation ${sidebarCollapsed ? "is-collapsed" : ""}`}>
        {sidebarCollapsed ? (
          <>
            <div className="pd-collapsed-brand">
              <button
                className="pd-rail-logo"
                onClick={() => changePage("dashboard")}
                title="MedQR dashboard"
                aria-label="MedQR dashboard"
              >
                +
              </button>
              <button
                className="pd-workspace-toggle pd-collapsed-toggle"
                onClick={() => setSidebarCollapsed(false)}
                title="Expand navigation"
                aria-label="Expand navigation"
              >
                →
              </button>
            </div>

            <div className="pd-rail-divider" />

            <div className="pd-rail-nav">
              {navigation.map((item) => (
                <button
                  key={item.id}
                  className={
                    activePage === item.id
                      ? "pd-rail-button active"
                      : "pd-rail-button"
                  }
                  onClick={() => changePage(item.id)}
                  title={item.label}
                  aria-label={item.label}
                >
                  {item.icon}
                </button>
              ))}
            </div>

            <div className="pd-rail-bottom">
              <button
                className={
                  activePage === "profile"
                    ? "pd-rail-button active"
                    : "pd-rail-button"
                }
                onClick={() => changePage("profile")}
                title="My Profile"
                aria-label="My Profile"
              >
                ◎
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="pd-workspace">
              <div className="pd-workspace-logo">+</div>
              <div className="pd-workspace-info">
                <strong>MedQR</strong>
                <span>HEALTHCARE NETWORK</span>
              </div>
              <button
                className="pd-workspace-toggle"
                onClick={() => setSidebarCollapsed(true)}
                title="Collapse navigation"
                aria-label="Collapse navigation"
              >
                ←
              </button>
            </div>

            <div className="pd-navigation-content">
              <div className="pd-nav-section">
                <span className="pd-nav-label">MAIN MENU</span>
                {navigation.map((item) => (
                  <button
                    key={item.id}
                    className={
                      activePage === item.id
                        ? "pd-nav-link active"
                        : "pd-nav-link"
                    }
                    onClick={() => changePage(item.id)}
                  >
                    <span className="pd-nav-link-icon">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>

              <div className="pd-nav-section pd-account-section">
                <span className="pd-nav-label">ACCOUNT</span>
                <button
                  className={
                    activePage === "profile"
                      ? "pd-nav-link active"
                      : "pd-nav-link"
                  }
                  onClick={() => changePage("profile")}
                >
                  <span className="pd-nav-link-icon">◎</span>
                  <span>My Profile</span>
                </button>
              </div>
            </div>

            <div className="pd-sidebar-user">
              <div className="pd-user-avatar">{userInitial}</div>
              <div className="pd-user-info">
                <strong>{profile?.full_name || "Patient"}</strong>
                <span>Patient Account</span>
              </div>
            </div>
          </>
        )}
      </aside>

      {mobileMenuOpen && (
        <button
          className="pd-mobile-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
        />
      )}

      <main className="pd-main">
        <header className="pd-topbar">
          <div className="pd-topbar-left">
            <button
              className="pd-mobile-menu-button"
              onClick={() => setMobileMenuOpen((value) => !value)}
              aria-label="Open navigation"
            >
              ☰
            </button>
            <div className="pd-page-heading">
              <strong>{pageTitles[activePage]}</strong>
              <span>Your personal healthcare space</span>
            </div>
          </div>

          <div className="pd-account-area">
            <button
              className="pd-topbar-avatar"
              onClick={() => setAccountMenuOpen((value) => !value)}
              aria-label="Open account menu"
              aria-expanded={accountMenuOpen}
            >
              {userInitial}
            </button>

            {accountMenuOpen && (
              <>
                <button
                  className="pd-dropdown-backdrop"
                  onClick={() => setAccountMenuOpen(false)}
                  aria-label="Close account menu"
                />
                <div className="pd-account-dropdown">
                  <div className="pd-dropdown-user">
                    <div className="pd-dropdown-avatar">{userInitial}</div>
                    <div>
                      <strong>{profile?.full_name || "Patient"}</strong>
                      <span>{profile?.email}</span>
                    </div>
                  </div>

                  <div className="pd-dropdown-divider" />

                  <button
                    className="pd-dropdown-item"
                    onClick={() => changePage("profile")}
                  >
                    <span>◎</span>
                    My Profile
                  </button>

                  <button
                    className="pd-dropdown-item pd-logout-item"
                    onClick={handleLogout}
                    disabled={loggingOut}
                  >
                    <span>↪</span>
                    {loggingOut ? "Signing out..." : "Sign Out"}
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

        <div className="pd-content">
          {error && (
            <div className="pd-error" role="alert">
              <strong>Unable to load information</strong>
              <p>{error}</p>
              <button onClick={loadDashboard}>Try again</button>
            </div>
          )}

          {!error && activePage === "dashboard" && renderDashboard()}
          {!error && activePage === "prescriptions" && renderPrescriptions()}
          {!error && activePage === "qr" && renderQrCodes()}
          {!error && activePage === "profile" && renderProfile()}
        </div>

        <footer className="pd-footer">
          MedQR © 2026 <span>·</span> Digital Healthcare Network
        </footer>
      </main>
    </div>
  );
}

export default PatientDashboard;