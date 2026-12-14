
import { useEffect, useState } from "react";

import Welcome from "./pages/onboarding/Welcome";
import Login from "./pages/auth/Login";
import PatientRegister from "./pages/auth/PatientRegister";
import DoctorRegister from "./pages/auth/DoctorRegister";
import PharmacyRegister from "./pages/auth/PharmacyRegister";
import EmailVerification from "./pages/auth/EmailVerification";
import PatientDashboard from "./pages/patients_dashboard/PatientDashboard";
import PharmacyDashboard from "./pages/pharmacy_dashboard/PharmacyDashboard";
import PharmacyQRScanner from "./pages/pharmacy_dashboard/PharmacyQRScanner";

const routes = {
  "/": "welcome",
  "/login": "login",
  "/register-patient": "register-patient",
  "/register-doctor": "register-doctor",
  "/register-pharmacy": "register-pharmacy",
  "/verify-email": "verify-email",
  "/patient-dashboard": "patient-dashboard",
  "/pharmacy-dashboard": "pharmacy-dashboard",
  "/pharmacy-qr-scanner": "pharmacy-qr-scanner",
};

function getPageFromPath() {
  return routes[window.location.pathname] || "welcome";
}

function App() {
  const [currentPage, setCurrentPage] = useState(getPageFromPath);

  const handleNavigation = (page) => {
    const route = Object.entries(routes).find(
      ([, pageName]) => pageName === page
    )?.[0];

    if (!route) return;

    setCurrentPage(page);
    window.history.pushState({}, "", route);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPage(getPageFromPath());
      window.scrollTo(0, 0);
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  return (
    <>
      {currentPage === "welcome" && (
        <Welcome onNavigate={handleNavigation} />
      )}

      {currentPage === "login" && (
        <Login onNavigate={handleNavigation} />
      )}

      {currentPage === "register-patient" && (
        <PatientRegister onNavigate={handleNavigation} />
      )}

      {currentPage === "register-doctor" && (
        <DoctorRegister onNavigate={handleNavigation} />
      )}

      {currentPage === "register-pharmacy" && (
        <PharmacyRegister onNavigate={handleNavigation} />
      )}

      {currentPage === "verify-email" && (
        <EmailVerification onNavigate={handleNavigation} />
      )}

      {currentPage === "patient-dashboard" && (
        <PatientDashboard onNavigate={handleNavigation} />
      )}

      {currentPage === "pharmacy-dashboard" && (
        <PharmacyDashboard onNavigate={handleNavigation} />
      )}

      {currentPage === "pharmacy-qr-scanner" && (
        <PharmacyQRScanner onNavigate={handleNavigation} />
      )}
    </>
  );
}

export default App;
