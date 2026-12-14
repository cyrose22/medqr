
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

const TOKEN_VALIDITY_HOURS = 24;

function generateSecureToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);

  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hashToken(token: string): Promise<string> {
  const encoded = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", encoded);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") {
      return Response.json(
        { error: "Method not allowed." },
        { status: 405 }
      );
    }

    try {
      const userId = ctx.userClaims?.id;

      if (!userId) {
        return Response.json(
          { error: "Authentication required." },
          { status: 401 }
        );
      }

      const body = await req.json();
      const prescriptionId = body.prescriptionId;

      if (
        typeof prescriptionId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          prescriptionId
        )
      ) {
        return Response.json(
          { error: "A valid prescription ID is required." },
          { status: 400 }
        );
      }

      // Verify that the authenticated user is a patient.
      const { data: profile, error: profileError } =
        await ctx.supabase
          .from("profiles")
          .select("role")
          .eq("id", userId)
          .maybeSingle();

      if (profileError) {
        console.error("Profile lookup failed:", profileError.message);

        return Response.json(
          { error: "Unable to verify user account." },
          { status: 500 }
        );
      }

      if (profile?.role !== "patient") {
        return Response.json(
          { error: "Only patients can generate prescription QR codes." },
          { status: 403 }
        );
      }

      // Verify prescription ownership and eligibility.
      const { data: prescription, error: prescriptionError } =
        await ctx.supabase
          .from("prescriptions")
          .select("id, patient_id, status, expires_at")
          .eq("id", prescriptionId)
          .eq("patient_id", userId)
          .maybeSingle();

      if (prescriptionError) {
        console.error(
          "Prescription lookup failed:",
          prescriptionError.message
        );

        return Response.json(
          { error: "Unable to verify prescription." },
          { status: 500 }
        );
      }

      if (!prescription) {
        return Response.json(
          { error: "Prescription not found or access denied." },
          { status: 404 }
        );
      }

      if (
        !["active", "partially_dispensed"].includes(prescription.status)
      ) {
        return Response.json(
          { error: "This prescription is not available for QR verification." },
          { status: 409 }
        );
      }

      const now = new Date();

      if (
        prescription.expires_at &&
        new Date(prescription.expires_at).getTime() <= now.getTime()
      ) {
        return Response.json(
          { error: "This prescription has expired." },
          { status: 409 }
        );
      }

      // QR token expires after 24 hours or when the prescription expires.
      const tokenExpiry = new Date(
        now.getTime() + TOKEN_VALIDITY_HOURS * 60 * 60 * 1000
      );

      if (prescription.expires_at) {
        const prescriptionExpiry = new Date(prescription.expires_at);

        if (prescriptionExpiry < tokenExpiry) {
          tokenExpiry.setTime(prescriptionExpiry.getTime());
        }
      }

      const token = generateSecureToken();
      const tokenHash = await hashToken(token);

      // Atomically revoke previous tokens and insert the replacement.
      const { data: savedToken, error: rotationError } =
        await ctx.supabaseAdmin.rpc("rotate_prescription_qr_token", {
          p_prescription_id: prescription.id,
          p_patient_id: userId,
          p_token_hash: tokenHash,
          p_expires_at: tokenExpiry.toISOString(),
        });

      if (rotationError || !savedToken?.length) {
        console.error(
          "QR token rotation failed:",
          rotationError?.message ?? "No token record returned"
        );

        return Response.json(
          { error: "Unable to generate QR code." },
          { status: 500 }
        );
      }

      return Response.json({
        success: true,
        token,
        expiresAt: savedToken[0].expires_at,
        message: "QR token generated successfully.",
      });
    } catch (error) {
      console.error(
        "QR generation error:",
        error instanceof Error ? error.message : "Unknown error"
      );

      return Response.json(
        { error: "An unexpected error occurred." },
        { status: 500 }
      );
    }
  }),
};
