
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return respond({ success: false, message: "Method not allowed." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      throw new Error("Supabase environment configuration is missing.");
    }

    // Authenticate the logged-in user.
    const authHeader = req.headers.get("Authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return respond({
        success: false,
        message: "Authentication is required.",
      }, 401);
    }

    const accessToken = authHeader.substring(7);

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser(accessToken);

    if (authError || !user) {
      return respond({
        success: false,
        message: "Invalid or expired login session.",
      }, 401);
    }

    // Trusted backend client. Never expose this key in frontend code.
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const body = await req.json();

    const { token, pharmacyId, items, notes } = body;

    if (
      typeof token !== "string" ||
      !/^[a-f0-9]{64}$/i.test(token)
    ) {
      return respond({
        success: false,
        message: "Invalid QR token.",
      }, 400);
    }

    if (
      typeof pharmacyId !== "string" ||
      !UUID_REGEX.test(pharmacyId)
    ) {
      return respond({
        success: false,
        message: "Invalid pharmacy ID.",
      }, 400);
    }

    if (!Array.isArray(items) || items.length === 0) {
      return respond({
        success: false,
        message: "Select at least one medicine quantity.",
      }, 400);
    }

    if (
      notes !== undefined &&
      notes !== null &&
      (typeof notes !== "string" || notes.length > 1000)
    ) {
      return respond({
        success: false,
        message: "Notes must be 1,000 characters or fewer.",
      }, 400);
    }

    const seenItems = new Set<string>();

    for (const item of items) {
      if (
        !item ||
        typeof item.prescriptionItemId !== "string" ||
        !UUID_REGEX.test(item.prescriptionItemId) ||
        !Number.isSafeInteger(item.quantity) ||
        item.quantity <= 0
      ) {
        return respond({
          success: false,
          message: "Invalid medicine item or dispensing quantity.",
        }, 400);
      }

      if (seenItems.has(item.prescriptionItemId)) {
        return respond({
          success: false,
          message: "Duplicate medicine items are not allowed.",
        }, 400);
      }

      seenItems.add(item.prescriptionItemId);
    }

    // Confirm that the logged-in user has the pharmacy role.
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;

    if (!profile || profile.role !== "pharmacy") {
      return respond({
        success: false,
        message: "Only pharmacy accounts can dispense prescriptions.",
      }, 403);
    }

    // Confirm pharmacy ownership and approval.
    const { data: pharmacy, error: pharmacyError } = await admin
      .from("pharmacies")
      .select("id, owner_id, verification_status")
      .eq("id", pharmacyId)
      .maybeSingle();

    if (pharmacyError) throw pharmacyError;

    if (
      !pharmacy ||
      pharmacy.owner_id !== user.id ||
      pharmacy.verification_status !== "approved"
    ) {
      return respond({
        success: false,
        message: "You are not authorized to dispense for this pharmacy.",
      }, 403);
    }

    // Hash the QR token before looking it up.
    const tokenBytes = new TextEncoder().encode(token);
    const tokenHashBuffer = await crypto.subtle.digest(
      "SHA-256",
      tokenBytes,
    );

    const tokenHash = Array.from(
      new Uint8Array(tokenHashBuffer),
    )
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");

    const { data: qrRecord, error: qrError } = await admin
      .from("prescription_qr_tokens")
      .select("id, prescription_id, expires_at, revoked_at")
      .eq("token_hash", tokenHash)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (qrError) throw qrError;

    if (!qrRecord) {
      return respond({
        success: false,
        message: "QR code is invalid, expired, or revoked.",
      }, 400);
    }

    // Confirm the prescription is still eligible.
    const { data: prescription, error: prescriptionError } = await admin
      .from("prescriptions")
      .select("id, status, expires_at")
      .eq("id", qrRecord.prescription_id)
      .maybeSingle();

    if (prescriptionError) throw prescriptionError;

    if (!prescription) {
      return respond({
        success: false,
        message: "Prescription not found.",
      }, 404);
    }

    if (
      !["active", "partially_dispensed"].includes(prescription.status)
    ) {
      return respond({
        success: false,
        message: "Prescription is not eligible for dispensing.",
      }, 400);
    }

    if (
      prescription.expires_at &&
      new Date(prescription.expires_at).getTime() <= Date.now()
    ) {
      return respond({
        success: false,
        message: "Prescription has expired.",
      }, 400);
    }

    // Execute the database transaction.
    const { data: transactionResult, error: transactionError } =
      await admin.rpc("dispense_prescription", {
        p_prescription_id: prescription.id,
        p_pharmacy_id: pharmacyId,
        p_user_id: user.id,
        p_items: items,
        p_notes: notes?.trim() || null,
      });

    if (transactionError) {
      console.error("Dispensing transaction failed:", transactionError);

      return respond({
        success: false,
        message: transactionError.message ||
          "Unable to complete dispensing.",
      }, 400);
    }

    return respond({
      success: true,
      message: "Dispensing completed successfully.",
      data: transactionResult,
    });
  } catch (error) {
    console.error("Dispense prescription error:", error);

    return respond({
      success: false,
      message: "An unexpected server error occurred.",
    }, 500);
  }
});
