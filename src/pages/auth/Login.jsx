
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import "./login.css";

function Login({ onNavigate }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [forgotMode, setForgotMode] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [accountRole, setAccountRole] = useState("");

  // Redirect an already authenticated user to the correct portal.
  useEffect(() => {
    let active = true;

    const checkExistingSession = async () => {
      try {
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;
        if (!session?.user || !active) return;

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", session.user.id)
          .maybeSingle();

        if (profileError) throw profileError;
        if (!active) return;

        if (profile?.role === "patient") {
          onNavigate?.("patient-dashboard");
        } else if (profile?.role === "pharmacy") {
          onNavigate?.("pharmacy-dashboard");
        }
      } catch (err) {
        console.error("Session check failed:", err);
      }
    };

    checkExistingSession();

    return () => {
      active = false;
    };
  }, [onNavigate]);

  // LOGIN
  const handleLogin = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!email.trim() || !password) {
      setError("Please enter your email address and password.");
      return;
    }

    setLoading(true);

    try {
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) throw loginError;

      if (!data.user) {
        throw new Error("Unable to retrieve your account.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileError) {
        throw new Error("Unable to retrieve your account role.");
      }

      if (!profile?.role) {
        throw new Error("Your account role has not been configured.");
      }

      const allowedRoles = ["patient", "pharmacy", "doctor", "admin"];

      if (!allowedRoles.includes(profile.role)) {
        throw new Error("Your account has an invalid role.");
      }

      setAccountRole(profile.role);
      setIsLoggedIn(true);
    } catch (err) {
      await supabase.auth.signOut();

      setError(
        err.message ||
          "The email address or password you entered is incorrect. Please check your details and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // CONTINUE TO THE CORRECT PORTAL
  const handleContinue = async () => {
    if (accountRole === "patient") {
      onNavigate?.("patient-dashboard");
      return;
    }

    if (accountRole === "pharmacy") {
      onNavigate?.("pharmacy-dashboard");
      return;
    }

    if (accountRole === "doctor") {
      setError(
        "The Doctor Portal is not available yet. Please try again later."
      );
      setIsLoggedIn(false);
      await supabase.auth.signOut();
      return;
    }

    if (accountRole === "admin") {
      setError("The Admin Portal is not available yet.");
      setIsLoggedIn(false);
      await supabase.auth.signOut();
      return;
    }

    setError("Unable to determine your account role.");
    setIsLoggedIn(false);
    await supabase.auth.signOut();
  };

  // FORGOT PASSWORD
  const handleForgotPassword = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!email.trim()) {
      setError("Please enter your email address first.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: window.location.origin,
        }
      );

      if (error) throw error;

      setSuccess(
        "If an account exists for this email, a password reset link will be sent."
      );
    } catch (err) {
      setError(err.message || "Unable to request a password reset.");
    } finally {
      setLoading(false);
    }
  };

  // SUCCESSFUL LOGIN SCREEN
  if (isLoggedIn) {
    return (
      <div className="login-container login-success-page">
        <section className="login-form-section">
          <div className="login-form-wrapper login-complete">
            <div className="login-complete-icon">✓</div>

            <span className="login-eyebrow">LOGIN SUCCESSFUL</span>

            <h1>Welcome to MedQR!</h1>

            <p>
              You have successfully signed in using your registered
              email address.
            </p>

            <div className="login-success-note">
              <span>✓</span>
              Your account is now authenticated.
            </div>

            <button
              type="button"
              className="login-button"
              onClick={handleContinue}
            >
              Continue
              <span className="login-button-arrow">→</span>
            </button>

            <div className="login-security-footer">
              <span>🔒</span>
              MedQR · Digital Healthcare Network
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="login-container">
      {/* LEFT BRAND SECTION */}
      <section className="login-brand-section">
        <div className="login-brand">
          <div className="login-brand-icon">
            <span>+</span>
          </div>

          <h2>MedQR</h2>
          <span className="brand-tag">HEALTHCARE NETWORK</span>
        </div>

        <div className="login-brand-content">
          <div className="brand-eyebrow">
            <span className="brand-eyebrow-dot"></span>
            YOUR HEALTHCARE, CONNECTED
          </div>

          <h1>
            Healthcare made
            <br />
            <span>more accessible.</span>
          </h1>

          <p>
            Connecting doctors, patients, and pharmacies through
            a smarter digital prescription network.
          </p>

          <div className="brand-feature-list">
            <div className="brand-feature">
              <span className="feature-check">✓</span>
              <span>Smarter digital prescriptions</span>
            </div>

            <div className="brand-feature">
              <span className="feature-check">✓</span>
              <span>Convenient QR prescription verification</span>
            </div>

            <div className="brand-feature">
              <span className="feature-check">✓</span>
              <span>Connected healthcare services</span>
            </div>
          </div>
        </div>

        <div className="login-brand-bottom">
          <div className="brand-bottom-line"></div>
          <p>MedQR © 2026 · Digital Healthcare Network</p>
        </div>

        <div className="brand-decoration brand-decoration-one"></div>
        <div className="brand-decoration brand-decoration-two"></div>
      </section>

      {/* RIGHT LOGIN SECTION */}
      <section className="login-form-section">
        <div className="login-form-wrapper">
          <div className="mobile-brand">
            <div className="login-brand-icon">
              <span>+</span>
            </div>
            <strong>MedQR</strong>
          </div>

          <div className="login-heading">
            <span className="login-eyebrow">
              {forgotMode ? "ACCOUNT RECOVERY" : "WELCOME BACK"}
            </span>

            <h1>
              {forgotMode
                ? "Reset your password"
                : "Sign in to MedQR"}
            </h1>

            <p>
              {forgotMode
                ? "Enter your email address and we'll send you a password reset link."
                : "Welcome back! Enter your details to access your account."}
            </p>
          </div>

          <form
            onSubmit={forgotMode ? handleForgotPassword : handleLogin}
            noValidate
          >
            {/* EMAIL FIELD */}
            <div className="login-input-group">
              <label htmlFor="login-email">Email Address</label>

              <div className="login-input-wrapper">
                <span className="login-input-icon">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m3 7 9 6 9-6" />
                  </svg>
                </span>

                <input
                  id="login-email"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                    setSuccess("");
                  }}
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            {/* PASSWORD FIELD */}
            {!forgotMode && (
              <div className="login-input-group">
                <label htmlFor="login-password">Password</label>

                <div className="login-input-wrapper">
                  <span className="login-input-icon">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <rect x="4" y="10" width="16" height="11" rx="2" />
                      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                    </svg>
                  </span>

                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError("");
                      setSuccess("");
                    }}
                    autoComplete="current-password"
                    required
                  />

                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                        <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 8.3 4.5 9 7-.3 1.1-1.1 2.4-2.3 3.6M6.2 6.2C3.9 7.6 2.4 10 2 12c.7 2.5 4 7 10 7 1.4 0 2.7-.3 3.8-.8" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* FORGOT PASSWORD LINK */}
            {!forgotMode && (
              <div className="login-options">
                <button
                  type="button"
                  className="forgot-password-link"
                  onClick={() => {
                    setForgotMode(true);
                    setError("");
                    setSuccess("");
                  }}
                >
                  Forgot password?
                </button>
              </div>
            )}

            {/* ERROR ALERT */}
            {error && (
              <div className="login-alert login-alert-error" role="alert">
                <div className="login-alert-icon">!</div>

                <div className="login-alert-content">
                  <strong>
                    {forgotMode
                      ? "Request unsuccessful"
                      : "Sign-in unsuccessful"}
                  </strong>
                  <p>{error}</p>
                </div>
              </div>
            )}

            {/* SUCCESS ALERT */}
            {success && (
              <div className="login-alert login-alert-success" role="status">
                <div className="login-alert-icon">✓</div>

                <div className="login-alert-content">
                  <strong>Request submitted</strong>
                  <p>{success}</p>
                </div>
              </div>
            )}

            {/* SUBMIT BUTTON */}
            <button
              type="submit"
              className="login-button"
              disabled={loading}
            >
              {loading
                ? "Please wait..."
                : forgotMode
                  ? "Send Reset Link"
                  : "Sign In"}

              {!loading && (
                <span className="login-button-arrow">→</span>
              )}
            </button>
          </form>

          {/* BOTTOM NAVIGATION */}
          {forgotMode ? (
            <div className="login-register">
              Remember your password?{" "}
              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setError("");
                  setSuccess("");
                }}
              >
                Back to Sign In
              </button>
            </div>
          ) : (
            <div className="login-register">
              Don't have an account?{" "}
              <button
                type="button"
                onClick={() => onNavigate?.("register-patient")}
              >
                Create an account
              </button>
            </div>
          )}

          {/* SECURITY FOOTER */}
          <div className="login-security-footer">
            <span>🔒</span>
            Your healthcare information deserves protection.
          </div>
        </div>
      </section>
    </div>
  );
}

export default Login;
