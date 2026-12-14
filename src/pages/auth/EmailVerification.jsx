
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import "./EmailVerification.css";

function EmailVerification({ onNavigate }) {
  const [status, setStatus] = useState("verifying");
  const [message, setMessage] = useState("Please wait while we verify your email address.");

  useEffect(() => {
    let active = true;

    const verifyEmail = async () => {
      try {
        // Handles Supabase's default email confirmation redirect.
        const { data, error } = await supabase.auth.getSession();

        if (error) throw error;

        // The default client-side implicit flow returns a session
        // in the URL fragment after successful verification.
        if (data.session?.user?.email_confirmed_at) {
          if (active) {
            setStatus("success");
            setMessage("Your email address has been successfully verified.");
          }
          return;
        }

        // Support token-hash verification if the email template
        // is configured to use token_hash and type parameters.
        const params = new URLSearchParams(window.location.search);
        const tokenHash = params.get("token_hash");
        const type = params.get("type");

        if (tokenHash && type === "email") {
          const { data: verified, error: verifyError } =
            await supabase.auth.verifyOtp({
              token_hash: tokenHash,
              type: "email",
            });

          if (verifyError) throw verifyError;

          if (active) {
            setStatus("success");
            setMessage("Your email address has been successfully verified.");
          }
          return;
        }

        // Supabase can also use a PKCE code redirect.
        const code = params.get("code");

        if (code) {
          const { data: exchanged, error: exchangeError } =
            await supabase.auth.exchangeCodeForSession(code);

          if (exchangeError) throw exchangeError;

          if (exchanged.session?.user) {
            if (active) {
              setStatus("success");
              setMessage("Your email address has been successfully verified.");
            }
            return;
          }
        }

        const authError =
          params.get("error_description") ||
          params.get("error");

        if (authError) {
          throw new Error(authError);
        }

        throw new Error(
          "We couldn't find a valid verification link. Please request a new confirmation email."
        );
      } catch (error) {
        if (active) {
          setStatus("error");
          setMessage(error.message || "Email verification failed.");
        }
      }
    };

    verifyEmail();

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="verification-page">
      <div className="verification-card">

        <div className={`verification-icon ${status}`}>
          {status === "verifying" && <span className="verification-spinner" />}
          {status === "success" && "✓"}
          {status === "error" && "!"}
        </div>

        <h1>
          {status === "verifying" && "Verifying Your Email"}
          {status === "success" && "Email Verified!"}
          {status === "error" && "Verification Failed"}
        </h1>

        <p>{message}</p>

        {status === "success" && (
          <>
            <div className="verification-success-note">
              Your MedQR patient account is ready. You can now sign in
              using your registered email and password.
            </div>

            <button
              className="verification-button"
              onClick={() => onNavigate("login")}
            >
              Continue to Sign In →
            </button>
          </>
        )}

        {status === "error" && (
          <button
            className="verification-button"
            onClick={() => onNavigate("login")}
          >
            Back to Sign In
          </button>
        )}

        {status === "verifying" && (
          <span className="verification-wait">
            Please do not close this page.
          </span>
        )}

        <div className="verification-brand">
          <strong>MedQR</strong>
          <span>Digital Healthcare, Made Simpler.</span>
        </div>

      </div>
    </div>
  );
}

export default EmailVerification;
