
import { useState } from "react";
import "./DoctorRegister.css";

function DoctorRegister({ onNavigate }) {
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
    prcNumber: "",
    specialization: "",
    clinicName: "",
    clinicAddress: "",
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

    console.log("Doctor registration form validated:", {
      ...formData,
      password: "[hidden]",
      confirmPassword: "[hidden]",
    });

    alert(
      "Doctor registration form validated! Account verification will be implemented next."
    );
  };

  return (
    <div className="doctor-register-page">

      <header className="doctor-register-header">
        <button
          className="doctor-brand"
          onClick={() => onNavigate("welcome")}
        >
          <span className="doctor-brand-icon">✚</span>
          MedQR
        </button>

        <span>
          Already registered?{" "}
          <button onClick={() => onNavigate("login")}>
            Sign in
          </button>
        </span>
      </header>

      <main className="doctor-register-main">

        <div className="doctor-register-heading">
          <span className="doctor-register-tag">
            DOCTOR ACCOUNT
          </span>

          <h1>Join MedQR as a Doctor</h1>

          <p>
            Register your professional account to create
            digital prescriptions and connect with pharmacies.
          </p>
        </div>

        <form
          className="doctor-register-card"
          onSubmit={handleSubmit}
        >
          <h2>Professional Information</h2>
          <p>Provide your professional and contact details.</p>

          <div className="doctor-form-group">
            <label>Full Name</label>
            <input
              type="text"
              name="fullName"
              placeholder="Dr. Juan Dela Cruz"
              value={formData.fullName}
              onChange={handleChange}
              autoComplete="name"
              required
            />
          </div>

          <div className="doctor-form-row">
            <div className="doctor-form-group">
              <label>Email Address</label>
              <input
                type="email"
                name="email"
                placeholder="doctor@email.com"
                value={formData.email}
                onChange={handleChange}
                autoComplete="email"
                required
              />
            </div>

            <div className="doctor-form-group">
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
          </div>

          <div className="doctor-form-row">
            <div className="doctor-form-group">
              <label>PRC License Number</label>
              <input
                type="text"
                name="prcNumber"
                placeholder="Enter PRC license number"
                value={formData.prcNumber}
                onChange={handleChange}
                required
              />
            </div>

            <div className="doctor-form-group">
              <label>Medical Specialization</label>
              <select
                name="specialization"
                value={formData.specialization}
                onChange={handleChange}
                required
              >
                <option value="">Select specialization</option>
                <option value="general-practice">
                  General Practice
                </option>
                <option value="internal-medicine">
                  Internal Medicine
                </option>
                <option value="pediatrics">Pediatrics</option>
                <option value="family-medicine">
                  Family Medicine
                </option>
                <option value="cardiology">Cardiology</option>
                <option value="dermatology">Dermatology</option>
                <option value="surgery">Surgery</option>
                <option value="obstetrics-gynecology">
                  Obstetrics and Gynecology
                </option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <h2 className="doctor-section-title">
            Clinic Information
          </h2>

          <div className="doctor-form-group">
            <label>Clinic / Hospital Name</label>
            <input
              type="text"
              name="clinicName"
              placeholder="Enter clinic or hospital name"
              value={formData.clinicName}
              onChange={handleChange}
            />
          </div>

          <div className="doctor-form-group">
            <label>Clinic Address</label>
            <textarea
              name="clinicAddress"
              placeholder="Enter clinic or hospital address"
              value={formData.clinicAddress}
              onChange={handleChange}
              rows="3"
            />
          </div>

          <h2 className="doctor-section-title">
            Account Security
          </h2>

          <div className="doctor-form-row">
            <div className="doctor-form-group">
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

            <div className="doctor-form-group">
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
            <div className="doctor-form-error">
              {error}
            </div>
          )}

          <label className="doctor-terms">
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
            className="doctor-submit-button"
          >
            Submit Doctor Registration
            <span>→</span>
          </button>

          <div className="doctor-register-bottom">
            Already have an account?{" "}
            <button
              type="button"
              onClick={() => onNavigate("login")}
            >
              Sign in
            </button>
          </div>
        </form>

        <div className="doctor-security-note">
          <span>✓</span>
          Professional credentials will require verification.
        </div>

      </main>
    </div>
  );
}

export default DoctorRegister;