
import { useState } from "react";
import "./PharmacyRegister.css";

function PharmacyRegister({ onNavigate }) {
  const [formData, setFormData] = useState({
    pharmacyName: "",
    email: "",
    phone: "",
    licenseNumber: "",
    pharmacistName: "",
    branchName: "",
    address: "",
    city: "",
    password: "",
    confirmPassword: "",
    agreeToTerms: false,
  });

  const [error, setError] = useState("");

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setFormData({
      ...formData,
      [name]: type === "checkbox" ? checked : value,
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");

    if (formData.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (!formData.agreeToTerms) {
      setError("Please accept the terms and privacy notice.");
      return;
    }

    console.log("Pharmacy registration form validated:", {
      ...formData,
      password: "[hidden]",
      confirmPassword: "[hidden]",
    });

    alert(
      "Pharmacy registration form validated! Account verification will be implemented later."
    );
  };

  return (
    <div className="pharmacy-register-page">

      <header className="pharmacy-register-header">
        <button
          type="button"
          className="pharmacy-brand"
          onClick={() => onNavigate("welcome")}
        >
          <span className="pharmacy-brand-icon">✚</span>
          MedQR
        </button>

        <span>
          Already registered?{" "}
          <button
            type="button"
            onClick={() => onNavigate("login")}
          >
            Sign in
          </button>
        </span>
      </header>

      <main className="pharmacy-register-main">

        <div className="pharmacy-register-heading">
          <span className="pharmacy-register-tag">
            PHARMACY ACCOUNT
          </span>

          <h1>Register your Pharmacy</h1>

          <p>
            Join MedQR to manage your pharmacy inventory
            and connect with patients and doctors.
          </p>
        </div>

        <form
          className="pharmacy-register-card"
          onSubmit={handleSubmit}
        >
          <h2>Pharmacy Information</h2>
          <p>Enter your pharmacy and business details.</p>

          <div className="pharmacy-form-group">
            <label>Pharmacy Name</label>
            <input
              type="text"
              name="pharmacyName"
              placeholder="Enter registered pharmacy name"
              value={formData.pharmacyName}
              onChange={handleChange}
              required
            />
          </div>

          <div className="pharmacy-form-row">
            <div className="pharmacy-form-group">
              <label>Branch Name</label>
              <input
                type="text"
                name="branchName"
                placeholder="e.g. Main Branch"
                value={formData.branchName}
                onChange={handleChange}
                required
              />
            </div>

            <div className="pharmacy-form-group">
              <label>Business Email</label>
              <input
                type="email"
                name="email"
                placeholder="pharmacy@email.com"
                value={formData.email}
                onChange={handleChange}
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div className="pharmacy-form-row">
            <div className="pharmacy-form-group">
              <label>Mobile Number</label>
              <input
                type="tel"
                name="phone"
                placeholder="09XXXXXXXXX"
                value={formData.phone}
                onChange={handleChange}
                autoComplete="tel"
                required
              />
            </div>

            <div className="pharmacy-form-group">
              <label>Pharmacy License Number</label>
              <input
                type="text"
                name="licenseNumber"
                placeholder="Enter license number"
                value={formData.licenseNumber}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="pharmacy-form-group">
            <label>Pharmacist-in-Charge</label>
            <input
              type="text"
              name="pharmacistName"
              placeholder="Enter pharmacist's full name"
              value={formData.pharmacistName}
              onChange={handleChange}
              required
            />
          </div>

          <h2 className="pharmacy-section-title">
            Pharmacy Location
          </h2>

          <div className="pharmacy-form-group">
            <label>Complete Address</label>
            <textarea
              name="address"
              placeholder="Building, street, barangay"
              value={formData.address}
              onChange={handleChange}
              rows="3"
              required
            />
          </div>

          <div className="pharmacy-form-group">
            <label>City / Municipality</label>
            <input
              type="text"
              name="city"
              placeholder="Enter city or municipality"
              value={formData.city}
              onChange={handleChange}
              required
            />
          </div>

          <h2 className="pharmacy-section-title">
            Account Security
          </h2>

          <div className="pharmacy-form-row">
            <div className="pharmacy-form-group">
              <label>Password</label>
              <input
                type="password"
                name="password"
                placeholder="At least 8 characters"
                value={formData.password}
                onChange={handleChange}
                autoComplete="new-password"
                required
              />
            </div>

            <div className="pharmacy-form-group">
              <label>Confirm Password</label>
              <input
                type="password"
                name="confirmPassword"
                placeholder="Confirm password"
                value={formData.confirmPassword}
                onChange={handleChange}
                autoComplete="new-password"
                required
              />
            </div>
          </div>

          {error && (
            <div className="pharmacy-form-error">
              {error}
            </div>
          )}

          <label className="pharmacy-terms">
            <input
              type="checkbox"
              name="agreeToTerms"
              checked={formData.agreeToTerms}
              onChange={handleChange}
            />

            <span>
              I agree to the MedQR Terms of Service and
              acknowledge the Privacy Notice.
            </span>
          </label>

          <button
            type="submit"
            className="pharmacy-submit-button"
          >
            Register Pharmacy
            <span>→</span>
          </button>

          <div className="pharmacy-register-bottom">
            Already have an account?{" "}
            <button
              type="button"
              onClick={() => onNavigate("login")}
            >
              Sign in
            </button>
          </div>
        </form>

        <div className="pharmacy-security-note">
          <span>✓</span>
          Pharmacy credentials will require verification.
        </div>

      </main>
    </div>
  );
}

export default PharmacyRegister;
