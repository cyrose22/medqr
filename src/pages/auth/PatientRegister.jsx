

import { useState } from "react";

import { supabase } from "../../lib/supabase";

import "./PatientRegister.css";

function PatientRegister({ onNavigate }) {

  const [formData, setFormData] = useState({

    fullName: "",

    email: "",

    phone: "",

    dateOfBirth: "",

    gender: "",

    password: "",

    confirmPassword: "",

  });

  const [errors, setErrors] = useState({});

  const [loading, setLoading] = useState(false);

  const [success, setSuccess] = useState(false);

  const [activeModal, setActiveModal] = useState(null);

  const [termsAccepted, setTermsAccepted] = useState(false);

  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);

  const handleChange = (e) => {

    const { name, value } = e.target;

    setFormData((previous) => ({

      ...previous,

      [name]: value,

    }));

    setErrors((previous) => ({

      ...previous,

      [name]: "",

      general: "",

    }));

  };

  const validateForm = () => {

    const newErrors = {};

    if (!formData.fullName.trim()) {

      newErrors.fullName = "Please enter your full name.";

    }

    if (!formData.email.trim()) {

      newErrors.email = "Please enter your email address.";

    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {

      newErrors.email = "Please enter a valid email address.";

    }

    if (!formData.phone.trim()) {

      newErrors.phone = "Please enter your mobile number.";

    }

    if (!formData.dateOfBirth) {

      newErrors.dateOfBirth = "Please enter your date of birth.";

    } else if (new Date(formData.dateOfBirth) >= new Date()) {

      newErrors.dateOfBirth = "Date of birth must be in the past.";

    }

    if (!formData.gender) {

      newErrors.gender = "Please select your gender.";

    }

    if (!formData.password) {

      newErrors.password = "Please enter a password.";

    } else if (formData.password.length < 8) {

      newErrors.password = "Password must contain at least 8 characters.";

    }

    if (!formData.confirmPassword) {

      newErrors.confirmPassword = "Please confirm your password.";

    } else if (formData.password !== formData.confirmPassword) {

      newErrors.confirmPassword = "Passwords do not match.";

    }

    if (!termsAccepted) {

      newErrors.terms = "Please read and accept the Terms of Service.";

    }

    if (!privacyAcknowledged) {

      newErrors.privacy = "Please acknowledge the Privacy Notice.";

    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;

  };

  const handleSubmit = async (e) => {

    e.preventDefault();

    if (!validateForm()) {

      return;

    }

    setLoading(true);

    setErrors({});

    try {

      const { data, error } = await supabase.auth.signUp({

        email: formData.email.trim(),

        password: formData.password,

        options: {

          emailRedirectTo: `${window.location.origin}/verify-email`,

          data: {

            full_name: formData.fullName.trim(),

            phone: formData.phone.trim(),

            date_of_birth: formData.dateOfBirth,

            gender: formData.gender,

          },

        },

      });

      if (error) {

        throw error;

      }

      if (data?.user) {

        setSuccess(true);

        setTermsAccepted(false);

        setPrivacyAcknowledged(false);

      }

    } catch (error) {

      setErrors({

        general: error.message || "Registration failed. Please try again.",

      });

    } finally {

      setLoading(false);

    }

  };

  const closeModal = () => {

    setActiveModal(null);

  };

  const acceptTerms = () => {

    setTermsAccepted(true);

    setErrors((previous) => ({ ...previous, terms: "" }));

    closeModal();

  };

  const acknowledgePrivacy = () => {

    setPrivacyAcknowledged(true);

    setErrors((previous) => ({ ...previous, privacy: "" }));

    closeModal();

  };

  const handleBackToLogin = () => {

    if (onNavigate) {

      onNavigate("login");

    }

  };

  return (

    <div className="patient-register-page">
      <header className="register-topbar">
        <div className="register-brand">
          <div className="register-brand-icon" aria-hidden="true">+</div>
          <span className="register-brand-name">MedQR</span>
          <span className="register-brand-tag">HEALTHCARE NETWORK</span>
        </div>
        <span className="register-page-label">PATIENT REGISTRATION</span>
      </header>

      <div className="patient-register-card">

        <div className="register-heading">

          <h2>Personal Information</h2>

          <p>Enter your details to get started.</p>

        </div>

        <form onSubmit={handleSubmit} noValidate>

          <div className="register-field">

            <label htmlFor="fullName">Full Name</label>

            <input

              id="fullName"

              type="text"

              name="fullName"

              placeholder="Enter your full name"

              value={formData.fullName}

              onChange={handleChange}

              disabled={success}

            />

            {errors.fullName && (

              <span className="field-error">{errors.fullName}</span>

            )}

          </div>

          <div className="register-field">

            <label htmlFor="email">Email Address</label>

            <input

              id="email"

              type="email"

              name="email"

              placeholder="example@email.com"

              value={formData.email}

              onChange={handleChange}

              disabled={success}

            />

            {errors.email && (

              <span className="field-error">{errors.email}</span>

            )}

          </div>

          <div className="register-field">

            <label htmlFor="phone">Mobile Number</label>

            <input

              id="phone"

              type="tel"

              name="phone"

              placeholder="09XXXXXXXXX"

              value={formData.phone}

              onChange={handleChange}

              disabled={success}

            />

            {errors.phone && (

              <span className="field-error">{errors.phone}</span>

            )}

          </div>

          <div className="register-form-row">

            <div className="register-field">

              <label htmlFor="dateOfBirth">Date of Birth</label>

              <input

                id="dateOfBirth"

                type="date"

                name="dateOfBirth"

                value={formData.dateOfBirth}

                onChange={handleChange}

                disabled={success}

              />

              {errors.dateOfBirth && (

                <span className="field-error">{errors.dateOfBirth}</span>

              )}

            </div>

            <div className="register-field">

              <label htmlFor="gender">Gender</label>

              <select

                id="gender"

                name="gender"

                value={formData.gender}

                onChange={handleChange}

                disabled={success}

              >

                <option value="">Select gender</option>

                <option value="male">Male</option>

                <option value="female">Female</option>

                <option value="other">Other</option>

                <option value="prefer_not_to_say">

                  Prefer not to say

                </option>

              </select>

              {errors.gender && (

                <span className="field-error">{errors.gender}</span>

              )}

            </div>

          </div>

          <div className="register-form-row">

            <div className="register-field">

              <label htmlFor="password">Password</label>

              <input

                id="password"

                type="password"

                name="password"

                placeholder="At least 8 characters"

                value={formData.password}

                onChange={handleChange}

                disabled={success}

              />

              {errors.password && (

                <span className="field-error">{errors.password}</span>

              )}

            </div>

            <div className="register-field">

              <label htmlFor="confirmPassword">Confirm Password</label>

              <input

                id="confirmPassword"

                type="password"

                name="confirmPassword"

                placeholder="Confirm password"

                value={formData.confirmPassword}

                onChange={handleChange}

                disabled={success}

              />

              {errors.confirmPassword && (

                <span className="field-error">

                  {errors.confirmPassword}

                </span>

              )}

            </div>

          </div>

          {!success && (

            <div className="consent-section">

              <div className={`consent-card ${termsAccepted ? "consent-complete" : ""}`}>

                <div className="consent-icon">

                  {termsAccepted ? "✓" : "!"}

                </div>

                <div className="consent-details">

                  <strong>Terms of Service</strong>

                  <span>Read the agreement governing your use of MedQR.</span>

                  {errors.terms && (

                    <span className="field-error">{errors.terms}</span>

                  )}

                </div>

                <button

                  type="button"

                  className="consent-action"

                  onClick={() => setActiveModal("terms")}

                >

                  {termsAccepted ? "Accepted" : "Read terms"}

                </button>

              </div>

              <div className={`consent-card ${privacyAcknowledged ? "consent-complete" : ""}`}>

                <div className="consent-icon">

                  {privacyAcknowledged ? "✓" : "!"}

                </div>

                <div className="consent-details">

                  <strong>Privacy Notice</strong>

                  <span>Understand how MedQR handles your personal information.</span>

                  {errors.privacy && (

                    <span className="field-error">{errors.privacy}</span>

                  )}

                </div>

                <button

                  type="button"

                  className="consent-action"

                  onClick={() => setActiveModal("privacy")}

                >

                  {privacyAcknowledged ? "Acknowledged" : "Read notice"}

                </button>

              </div>

            </div>

          )}

          {errors.general && (

            <div className="registration-error">

              {errors.general}

            </div>

          )}

          {success && (

            <div className="registration-success" role="status">

              <div className="success-icon">

                <svg

                  viewBox="0 0 24 24"

                  width="26"

                  height="26"

                  fill="none"

                  stroke="currentColor"

                  strokeWidth="1.8"

                  strokeLinecap="round"

                  strokeLinejoin="round"

                  aria-hidden="true"

                >

                  <rect x="3" y="5" width="18" height="14" rx="2" />

                  <path d="m3 7 9 6 9-6" />

                  <path d="m15.5 16 2 2 3.5-4" />

                </svg>

              </div>

              <div className="success-content">

                <h3>You're almost there!</h3>

                <p>

                  Your patient account has been successfully submitted.

                  We've sent a verification link to your email address.

                </p>

                <p>

                  Please check your inbox and verify your email before signing in.

                </p>

                <span className="success-badge">

                  Registration successful

                </span>

              </div>

            </div>

          )}

          <div className="register-submit-area">

            {success ? (

              <button

                type="button"

                className="register-submit-button"

                onClick={handleBackToLogin}

              >

                Back to Sign In

                <span>→</span>

              </button>

            ) : (

              <button

                type="submit"

                className="register-submit-button"

                disabled={loading}

              >

                {loading ? "Creating Account..." : "Create Patient Account"}

                {!loading && <span>→</span>}

              </button>

            )}

          </div>

        </form>

        <div className="register-footer">

          {!success && (

            <p>

              Already have an account?{" "}

              <button type="button" onClick={handleBackToLogin}>

                Sign in

              </button>

            </p>

          )}

        </div>

      </div>

      <div className="register-security-note">

        <span>✓</span>

        Your personal information must be protected.

      </div>

      {activeModal && (

        <div

          className="legal-modal-overlay"

          onMouseDown={(e) => {

            if (e.target === e.currentTarget) closeModal();

          }}

        >

          <div

            className="legal-modal"

            role="dialog"

            aria-modal="true"

            aria-labelledby="legal-modal-title"

          >

            <div className="legal-modal-header">

              <div>

                <span className="legal-modal-label">MEDQR LEGAL DOCUMENT</span>

                <h2 id="legal-modal-title">

                  {activeModal === "terms"

                    ? "Terms of Service"

                    : "Privacy Notice"}

                </h2>

              </div>

              <button

                type="button"

                className="legal-modal-close"

                onClick={closeModal}

                aria-label="Close dialog"

              >

                ×

              </button>

            </div>

            <div className="legal-modal-body">

              {activeModal === "terms" ? (

                <div className="legal-document">

                  <p className="legal-updated">Working draft for the MedQR prototype</p>

                  <h3>1. About MedQR</h3>

                  <p>

                    MedQR is a digital platform designed to help patients,

                    healthcare professionals, and participating pharmacies

                    manage and verify digital prescriptions. Features may

                    include prescription creation, QR-based verification,

                    and pharmacy inventory services.

                  </p>

                  <h3>2. Patient Accounts</h3>

                  <p>

                    You must provide accurate and current information when

                    creating your account. You are responsible for keeping

                    your login credentials secure and for activities carried

                    out through your account. Please notify MedQR if you

                    believe your account has been accessed without permission.

                  </p>

                  <h3>3. Prescriptions and Medical Decisions</h3>

                  <p>

                    MedQR is a technology platform and is not a substitute

                    for professional medical advice, diagnosis, or treatment.

                    Prescription decisions must be made by appropriately

                    licensed healthcare professionals. Never disregard

                    professional medical advice because of information

                    displayed on the platform.

                  </p>

                  <h3>4. QR Codes and Pharmacy Services</h3>

                  <p>

                    Prescription QR codes are intended for authorized

                    verification by participating pharmacies. You should

                    protect your prescription QR codes and only present

                    them to authorized personnel. A QR code does not itself

                    guarantee that a prescription can be dispensed.

                  </p>

                  <h3>5. Acceptable Use</h3>

                  <p>

                    You must not misuse the platform, submit false

                    information, impersonate another person, attempt

                    unauthorized access, or interfere with the security

                    and operation of MedQR.

                  </p>

                  <h3>6. Personal Information</h3>

                  <p>

                    MedQR handles personal information according to its

                    Privacy Notice and applicable data protection laws.

                    Health-related information may be sensitive personal

                    information and requires appropriate safeguards.

                  </p>

                  <h3>7. Availability of the Service</h3>

                  <p>

                    MedQR may be updated, modified, temporarily unavailable,

                    or discontinued for maintenance, security, or operational

                    reasons. We will make reasonable efforts to maintain

                    service availability.

                  </p>

                  <h3>8. Account Suspension or Closure</h3>

                  <p>

                    Access may be restricted or an account may be suspended

                    when necessary to protect users, maintain platform

                    security, or address suspected misuse, subject to

                    applicable law.

                  </p>

                  <h3>9. Changes to These Terms</h3>

                  <p>

                    These terms may be updated as MedQR develops. Material

                    changes should be communicated to users, and any

                    required renewed consent will be obtained.

                  </p>

                  <h3>10. Governing Law</h3>

                  <p>

                    These terms are intended to operate subject to the

                    applicable laws of the Republic of the Philippines.

                  </p>

                  <h3>11. Contact</h3>

                  <p>

                    Official MedQR operator details and contact information

                    must be provided here before public launch.

                  </p>

                  <div className="legal-draft-notice">

                    <strong>Important: Working draft</strong>

                    <p>

                      This document is a prototype draft, not a legally

                      reviewed agreement. The MedQR operator identity,

                      contact details, final service terms, and other

                      required disclosures must be confirmed and reviewed

                      by a qualified legal professional before production.

                    </p>

                  </div>

                </div>

              ) : (

                <div className="legal-document">

                  <p className="legal-updated">Working draft for the MedQR prototype</p>

                  <h3>1. Information We Collect</h3>

                  <p>

                    MedQR may collect information such as your name,

                    email address, mobile number, date of birth, account

                    details, and information associated with digital

                    prescriptions and pharmacy transactions.

                  </p>

                  <h3>2. Sensitive Personal Information</h3>

                  <p>

                    Prescription and health-related information may be

                    considered sensitive personal information. MedQR

                    should process this information only for specified

                    and legitimate purposes and with appropriate safeguards

                    under applicable data protection laws.

                  </p>

                  <h3>3. Why We Use Your Information</h3>

                  <p>

                    Information may be used to create and manage accounts,

                    support prescription workflows, verify prescriptions,

                    facilitate pharmacy services, maintain platform security,

                    and provide customer support.

                  </p>

                  <h3>4. How Information Is Shared</h3>

                  <p>

                    Information may be shared with authorized healthcare

                    professionals, participating pharmacies, and service

                    providers when necessary for the platform's stated

                    purposes and subject to appropriate safeguards.

                  </p>

                  <h3>5. Storage and Security</h3>

                  <p>

                    MedQR is intended to use appropriate technical and

                    organizational measures to protect personal information

                    against unauthorized access, disclosure, alteration,

                    or loss.

                  </p>

                  <h3>6. Data Retention</h3>

                  <p>

                    Personal information should be retained only for as

                    long as necessary for the declared purposes or as

                    required by applicable laws and regulations. Specific

                    retention periods must be established before launch.

                  </p>

                  <h3>7. Your Privacy Rights</h3>

                  <p>

                    Subject to applicable law, you may have rights to be

                    informed, access your personal information, request

                    correction, object to certain processing, request

                    erasure or blocking where applicable, and raise

                    concerns with the appropriate authority.

                  </p>

                  <h3>8. Contact and Privacy Inquiries</h3>

                  <p>

                    The official MedQR operator identity, privacy contact,

                    and contact details for privacy-related requests must

                    be provided here before public launch.

                  </p>

                  <div className="legal-draft-notice">

                    <strong>Important: Working draft</strong>

                    <p>

                      This notice is not a final or legally reviewed

                      privacy policy. Before production, MedQR must confirm

                      its personal information controller, lawful bases

                      for processing, purposes, recipients, hosting and

                      service providers, retention periods, data subject

                      request process, and privacy contact details.

                    </p>

                  </div>

                </div>

              )}

            </div>

            <div className="legal-modal-footer">

              <button

                type="button"

                className="legal-secondary-button"

                onClick={closeModal}

              >

                Close

              </button>

              {activeModal === "terms" ? (

                <button

                  type="button"

                  className="legal-accept-button"

                  onClick={acceptTerms}

                >

                  I Agree to the Terms

                </button>

              ) : (

                <button

                  type="button"

                  className="legal-accept-button"

                  onClick={acknowledgePrivacy}

                >

                  I Acknowledge the Notice

                </button>

              )}

            </div>

          </div>

        </div>

      )}

    </div>

  );

}

export default PatientRegister;