import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import PharmacyQRScanner from "./PharmacyQRScanner";
import MedicineInventory from "./MedicineInventory";
import PharmacyDispensingHistory from "./PharmacyDispensingHistory";
import PharmacyReports from "./PharmacyReports";
import "./PharmacyDashboard.css";
import "./PharmacyInsights.css";
import "../patients_dashboard/PatientDashboard.css";

function PharmacyDashboard({ onNavigate }) {
  const [activePage, setActivePage] = useState("dashboard");
  const [profile, setProfile] = useState(null);
  const [pharmacy, setPharmacy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState({
    stats: {
      prescriptionsDispensed: 0,
      medicineUnitsDispensed: 0,
      medicinesInInventory: 0,
    },
    activities: [],
  });

  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState("");
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0);

  // Load the logged-in pharmacy account and its branch.
  useEffect(() => {
    let cancelled = false;

    const loadPharmacy = async () => {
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

        const { data: profileData, error: profileError } =
          await supabase
            .from("profiles")
            .select("id, full_name, email, phone, role")
            .eq("id", user.id)
            .maybeSingle();

        if (profileError) throw profileError;

        if (!profileData || profileData.role !== "pharmacy") {
          throw new Error(
            "This page is only available to pharmacy accounts."
          );
        }

        const { data: pharmacyData, error: pharmacyError } =
          await supabase
            .from("pharmacies")
            .select(
              "id, pharmacy_name, branch_name, address, city, verification_status"
            )
            .eq("owner_id", user.id)
            .limit(1)
            .maybeSingle();

        if (pharmacyError) throw pharmacyError;

        if (!pharmacyData) {
          throw new Error(
            "No pharmacy branch was found for this account."
          );
        }

        if (!cancelled) {
          setProfile({
            ...profileData,
            email: profileData.email || user.email,
          });

          setPharmacy(pharmacyData);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.message || "Unable to load the pharmacy dashboard."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadPharmacy();

    return () => {
      cancelled = true;
    };
  }, [onNavigate]);

  // Load live dashboard statistics from the secure Edge Function.
  useEffect(() => {
    if (!pharmacy?.id) return;

    let cancelled = false;

    const loadDashboardData = async () => {
      setDashboardLoading(true);
      setDashboardError("");

      try {
        const { data, error: functionError } =
          await supabase.functions.invoke(
            "get-pharmacy-dashboard",
            {
              body: {
                pharmacyId: pharmacy.id,
              },
            }
          );

        if (functionError) throw functionError;

        if (!data?.success) {
          throw new Error(
            data?.message ||
              "Unable to load pharmacy dashboard data."
          );
        }

        if (!cancelled) {
          setDashboardData({
            stats: {
              prescriptionsDispensed:
                data.stats?.prescriptionsDispensed ?? 0,
              medicineUnitsDispensed:
                data.stats?.medicineUnitsDispensed ?? 0,
              medicinesInInventory:
                data.stats?.medicinesInInventory ?? 0,
            },
            activities: data.activities || [],
          });
        }
      } catch (err) {
        console.error("Pharmacy dashboard data error:", err);

        if (!cancelled) {
          setDashboardError(
            err.message || "Unable to load dashboard statistics."
          );
        }
      } finally {
        if (!cancelled) {
          setDashboardLoading(false);
        }
      }
    };

    loadDashboardData();

    return () => {
      cancelled = true;
    };
  }, [pharmacy?.id, dashboardRefreshKey]);

  // Refresh dashboard statistics after inventory or dispensing changes.
  const refreshDashboard = () => {
    setDashboardRefreshKey((current) => current + 1);
  };

  const changePage = (page) => {
    setActivePage(page);
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleLogout = async () => {
    setLoggingOut(true);

    const { error: logoutError } =
      await supabase.auth.signOut();

    if (logoutError) {
      setError(logoutError.message);
      setLoggingOut(false);
      return;
    }

    onNavigate?.("login");
  };

  const userInitial = (profile?.full_name || "P")
    .trim()
    .charAt(0)
    .toUpperCase();

  const navigation = [
    { id: "dashboard", label: "Dashboard", icon: "⌂" },
    { id: "scanner", label: "Scan Prescription", icon: "▦" },
    { id: "inventory", label: "Medicine Inventory", icon: "▤" },
    { id: "history", label: "Dispensing History", icon: "◷" },
    { id: "reports", label: "Reports & Analytics", icon: "▥" },
  ];

  const pageTitles = {
    dashboard: "Pharmacy Dashboard",
    scanner: "Scan Prescription",
    inventory: "Medicine Inventory",
    history: "Dispensing History",
    reports: "Reports & Analytics",
    profile: "Pharmacy Profile",
  };

  const renderDashboard = () => (
    <>
      <section className="pd-welcome">
        <div>
          <span className="pd-eyebrow">PHARMACY OVERVIEW</span>

          <h1>
            Welcome,{" "}
            {pharmacy?.pharmacy_name ||
              profile?.full_name ||
              "Pharmacy"}!
          </h1>

          <p>
            Manage prescriptions, medicine stocks, and dispensing
            activity.
          </p>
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

      {dashboardError && (
        <div
          className="pd-error pharmacy-dashboard-error"
          role="alert"
        >
          <strong>Unable to load dashboard statistics</strong>
          <p>{dashboardError}</p>
          <button onClick={refreshDashboard}>Try again</button>
        </div>
      )}

      <section className="pd-stats pharmacy-stats">
        {[
          {
            label: "PRESCRIPTIONS DISPENSED",
            value: dashboardData.stats.prescriptionsDispensed,
            description: "Distinct prescriptions dispensed",
            icon: "▤",
            color: "green",
          },
          {
            label: "MEDICINE UNITS DISPENSED",
            value: dashboardData.stats.medicineUnitsDispensed,
            description: "Total units dispensed",
            icon: "＋",
            color: "blue",
          },
          {
            label: "MEDICINES IN INVENTORY",
            value: dashboardData.stats.medicinesInInventory,
            description: "Medicines with available stock",
            icon: "▦",
            color: "purple",
          },
        ].map((stat) => (
          <article className="pd-stat-card" key={stat.label}>
            <div className="pd-stat-heading">
              <span className={`pd-stat-icon ${stat.color}`}>
                {stat.icon}
              </span>
              <span>{stat.label}</span>
            </div>

            <strong className="pd-stat-number">
              {dashboardLoading
                ? "..."
                : Number(stat.value).toLocaleString("en-PH")}
            </strong>

            <p>{stat.description}</p>
          </article>
        ))}
      </section>

      <section className="pd-panel">
        <div className="pd-panel-heading">
          <div>
            <h2>Pharmacy Activity</h2>
            <p>Latest prescription dispensing transactions.</p>
          </div>

          <button
            className="pd-text-button"
            onClick={() => changePage("history")}
          >
            View history <span>→</span>
          </button>
        </div>

        {dashboardLoading ? (
          <div className="pd-empty-state">
            <div className="pd-spinner" />
            <h3>Loading pharmacy activity...</h3>
            <p>
              Please wait while we retrieve your latest transactions.
            </p>
          </div>
        ) : dashboardData.activities.length === 0 ? (
          <div className="pd-empty-state">
            <div className="pd-empty-icon">◷</div>
            <h3>No dispensing activity yet</h3>
            <p>
              Completed prescription transactions will appear here.
            </p>
          </div>
        ) : (
          <div className="pharmacy-activity-list">
            {dashboardData.activities.map((activity) => (
              <div
                className="pharmacy-activity-item"
                key={activity.id}
              >
                <div className="pharmacy-activity-icon">▤</div>

                <div className="pharmacy-activity-details">
                  <strong>{activity.medicineName}</strong>
                  <span>
                    {activity.patientName} ·{" "}
                    {activity.prescriptionNumber}
                  </span>
                </div>

                <div className="pharmacy-activity-meta">
                  <strong>Qty: {activity.quantity}</strong>
                  <span>
                    {new Date(activity.date).toLocaleString("en-PH", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="pd-quick-access">
        <div>
          <span className="pd-quick-label">QUICK ACCESS</span>
          <h2>Ready to serve your next patient?</h2>
          <p>
            Scan a MedQR prescription to verify and dispense medicines.
          </p>
        </div>

        <div className="pd-quick-actions">
          <button onClick={() => changePage("scanner")}>
            Scan prescription <span>→</span>
          </button>

          <button
            className="pd-quick-secondary"
            onClick={() => changePage("inventory")}
          >
            Manage inventory
          </button>
        </div>
      </section>
    </>
  );

  const renderProfile = () => (
    <section className="pd-panel pd-page-panel">
      <span className="pd-eyebrow">PHARMACY INFORMATION</span>
      <h2>Pharmacy Profile</h2>

      <p className="pd-page-description">
        Your registered pharmacy account information.
      </p>

      <div className="pd-profile-heading">
        <div className="pd-profile-avatar">{userInitial}</div>

        <div>
          <h3>
            {pharmacy?.pharmacy_name ||
              profile?.full_name ||
              "Pharmacy"}
          </h3>
          <span>Pharmacy Account</span>
        </div>
      </div>

      <div className="pd-profile-grid">
        <div className="pd-profile-field">
          <span>Pharmacy Name</span>
          <strong>
            {pharmacy?.pharmacy_name || "Not available"}
          </strong>
        </div>

        <div className="pd-profile-field">
          <span>Branch</span>
          <strong>
            {pharmacy?.branch_name || "Not specified"}
          </strong>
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
          <span>Address</span>
          <strong>
            {[pharmacy?.address, pharmacy?.city]
              .filter(Boolean)
              .join(", ") || "Not provided"}
          </strong>
        </div>

        <div className="pd-profile-field">
          <span>Verification Status</span>
          <strong>
            {pharmacy?.verification_status || "Not available"}
          </strong>
        </div>
      </div>
    </section>
  );

  if (loading) {
    return (
      <div className="pd-loading">
        <div className="pd-spinner" />
        <strong>Preparing your pharmacy dashboard</strong>
        <p>Please wait while we securely load your information.</p>
      </div>
    );
  }

  return (
    <div
      className={`pd-app ${
        sidebarCollapsed ? "pd-collapsed" : ""
      } ${mobileMenuOpen ? "pd-mobile-open" : ""}`}
    >
      <aside
        className={`pd-navigation ${
          sidebarCollapsed ? "is-collapsed" : ""
        }`}
      >
        {sidebarCollapsed ? (
          <>
            <div className="pd-collapsed-brand">
              <button
                className="pd-rail-logo"
                onClick={() => changePage("dashboard")}
                title="MedQR dashboard"
              >
                +
              </button>

              <button
                className="pd-workspace-toggle pd-collapsed-toggle"
                onClick={() => setSidebarCollapsed(false)}
                title="Expand navigation"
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
                title="Pharmacy Profile"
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
                <span>PHARMACY NETWORK</span>
              </div>

              <button
                className="pd-workspace-toggle"
                onClick={() => setSidebarCollapsed(true)}
                title="Collapse navigation"
              >
                ←
              </button>
            </div>

            <div className="pd-navigation-content">
              <div className="pd-nav-section">
                <span className="pd-nav-label">PHARMACY MENU</span>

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
                    <span className="pd-nav-link-icon">
                      {item.icon}
                    </span>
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
                  <span>Pharmacy Profile</span>
                </button>
              </div>
            </div>

            <div className="pd-sidebar-user">
              <div className="pd-user-avatar">{userInitial}</div>

              <div className="pd-user-info">
                <strong>
                  {pharmacy?.pharmacy_name ||
                    profile?.full_name ||
                    "Pharmacy"}
                </strong>
                <span>Pharmacy Account</span>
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
              onClick={() =>
                setMobileMenuOpen((value) => !value)
              }
              aria-label="Open navigation"
            >
              ☰
            </button>

            <div className="pd-page-heading">
              <strong>{pageTitles[activePage]}</strong>
              <span>Your pharmacy workspace</span>
            </div>
          </div>

          <div className="pd-account-area">
            <button
              className="pd-topbar-avatar"
              onClick={() =>
                setAccountMenuOpen((value) => !value)
              }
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
                    <div className="pd-dropdown-avatar">
                      {userInitial}
                    </div>

                    <div>
                      <strong>
                        {pharmacy?.pharmacy_name ||
                          profile?.full_name ||
                          "Pharmacy"}
                      </strong>
                      <span>{profile?.email}</span>
                    </div>
                  </div>

                  <div className="pd-dropdown-divider" />

                  <button
                    className="pd-dropdown-item"
                    onClick={() => changePage("profile")}
                  >
                    <span>◎</span> Pharmacy Profile
                  </button>

                  <button
                    className="pd-dropdown-item pd-logout-item"
                    onClick={handleLogout}
                    disabled={loggingOut}
                  >
                    <span>↪</span>{" "}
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
              <strong>Unable to load pharmacy information</strong>
              <p>{error}</p>
              <button onClick={() => window.location.reload()}>
                Try again
              </button>
            </div>
          )}

          {!error &&
            activePage === "dashboard" &&
            renderDashboard()}

          {!error && activePage === "scanner" && (
            <PharmacyQRScanner />
          )}

          {!error && activePage === "inventory" && pharmacy?.id && (
            <MedicineInventory
              pharmacyId={pharmacy.id}
              onInventoryChange={refreshDashboard}
            />
          )}

          {!error && activePage === "history" && pharmacy?.id && (
            <PharmacyDispensingHistory
              pharmacyId={pharmacy.id}
            />
          )}

          {!error && activePage === "reports" && pharmacy?.id && (
            <PharmacyReports
              pharmacyId={pharmacy.id}
            />
          )}

          {!error && activePage === "profile" && renderProfile()}
        </div>

        <footer className="pd-footer">
          MedQR © 2026 <span>·</span> Digital Healthcare Network
        </footer>
      </main>
    </div>
  );
}

export default PharmacyDashboard;
