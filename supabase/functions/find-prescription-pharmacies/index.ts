
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

async function hashToken(token: string): Promise<string> {
  const encoded = new TextEncoder().encode(token);
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoded);

  return Array.from(new Uint8Array(hashBuffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      console.error("Required Supabase environment variables are missing.");
      return jsonResponse({ error: "Server configuration error." }, 500);
    }

    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Authentication required." }, 401);
    }

    const accessToken = authorization.slice("Bearer ".length);

    // Validate the logged-in user.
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
      return jsonResponse({ error: "Invalid or expired session." }, 401);
    }

    // Privileged client used only inside this Edge Function.
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON request." }, 400);
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      typeof (body as Record<string, unknown>).token !== "string"
    ) {
      return jsonResponse({ error: "A valid QR token is required." }, 400);
    }

    const token = (body as Record<string, unknown>).token.trim();

    if (!/^[a-fA-F0-9]{64}$/.test(token)) {
      return jsonResponse({ error: "Invalid QR token." }, 400);
    }

    const tokenHash = await hashToken(token);
    const now = new Date().toISOString();

    // Find an active, unexpired QR token.
    const { data: tokenRecord, error: tokenError } = await admin
      .from("prescription_qr_tokens")
      .select("id, prescription_id")
      .eq("token_hash", tokenHash)
      .is("revoked_at", null)
      .gt("expires_at", now)
      .maybeSingle();

    if (tokenError) {
      console.error("QR token lookup failed:", tokenError.message);
      return jsonResponse({ error: "Unable to validate QR code." }, 500);
    }

    if (!tokenRecord) {
      return jsonResponse(
        { error: "This QR code is invalid, expired, or revoked." },
        404,
      );
    }

    // Confirm the prescription belongs to the logged-in patient.
    const { data: prescription, error: prescriptionError } = await admin
      .from("prescriptions")
      .select("id, patient_id, prescription_number, status, expires_at")
      .eq("id", tokenRecord.prescription_id)
      .eq("patient_id", user.id)
      .maybeSingle();

    if (prescriptionError) {
      console.error(
        "Prescription lookup failed:",
        prescriptionError.message,
      );
      return jsonResponse({ error: "Unable to retrieve prescription." }, 500);
    }

    if (!prescription) {
      return jsonResponse(
        { error: "Prescription not found or access denied." },
        404,
      );
    }

    if (!["active", "partially_dispensed"].includes(prescription.status)) {
      return jsonResponse(
        { error: "This prescription is not available for dispensing." },
        400,
      );
    }

    if (
      prescription.expires_at &&
      new Date(prescription.expires_at).getTime() <= Date.now()
    ) {
      return jsonResponse({ error: "This prescription has expired." }, 400);
    }

    // Retrieve the prescribed medicines and required quantities.
    const { data: items, error: itemsError } = await admin
      .from("prescription_items")
      .select("medicine_id, medicine_name, quantity")
      .eq("prescription_id", prescription.id);

    if (itemsError) {
      console.error("Prescription items lookup failed:", itemsError.message);
      return jsonResponse(
        { error: "Unable to retrieve prescription medicines." },
        500,
      );
    }

    if (!items || items.length === 0) {
      return jsonResponse(
        { error: "This prescription has no medicine items." },
        400,
      );
    }

    // Combine duplicate medicine entries.
    const requiredMedicines = new Map<
      string,
      { medicineName: string; quantity: number }
    >();

    for (const item of items) {
      if (!item.medicine_id) {
        return jsonResponse(
          {
            error:
              `The medicine "${item.medicine_name}" is not linked to a medicine record yet. Pharmacy matching cannot be completed.`,
          },
          400,
        );
      }

      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        return jsonResponse(
          { error: "A prescription item has an invalid quantity." },
          400,
        );
      }

      const existing = requiredMedicines.get(item.medicine_id);

      if (existing) {
        existing.quantity += item.quantity;
      } else {
        requiredMedicines.set(item.medicine_id, {
          medicineName: item.medicine_name,
          quantity: item.quantity,
        });
      }
    }

    const medicineIds = Array.from(requiredMedicines.keys());

    // Find approved pharmacy branches.
    // Coordinates are included for the patient-facing map.
    const { data: pharmacies, error: pharmaciesError } = await admin
      .from("pharmacies")
      .select(
        "id, pharmacy_name, branch_name, address, city, phone, latitude, longitude",
      )
      .eq("verification_status", "approved");

    if (pharmaciesError) {
      console.error("Pharmacy lookup failed:", pharmaciesError.message);
      return jsonResponse(
        { error: "Unable to search pharmacy branches." },
        500,
      );
    }

    if (!pharmacies || pharmacies.length === 0) {
      return jsonResponse({
        prescriptionNumber: prescription.prescription_number,
        matchedPharmacies: [],
        matchedCount: 0,
        message: "No approved pharmacy branches were found.",
      });
    }

    // Retrieve inventory for the prescribed medicines.
    const { data: inventory, error: inventoryError } = await admin
      .from("inventory")
      .select("pharmacy_id, medicine_id, quantity")
      .in("medicine_id", medicineIds);

    if (inventoryError) {
      console.error("Inventory lookup failed:", inventoryError.message);
      return jsonResponse(
        { error: "Unable to check pharmacy inventory." },
        500,
      );
    }

    // Sum inventory quantities by pharmacy and medicine.
    const stockByPharmacy = new Map<string, Map<string, number>>();

    for (const stock of inventory ?? []) {
      if (!stockByPharmacy.has(stock.pharmacy_id)) {
        stockByPharmacy.set(stock.pharmacy_id, new Map());
      }

      const medicineStock = stockByPharmacy.get(stock.pharmacy_id)!;
      const currentQuantity = medicineStock.get(stock.medicine_id) ?? 0;

      medicineStock.set(
        stock.medicine_id,
        currentQuantity + stock.quantity,
      );
    }

    // Keep only branches with sufficient stock for every medicine.
    const matchedPharmacies = pharmacies
      .filter((pharmacy) => {
        const branchStock = stockByPharmacy.get(pharmacy.id);

        if (!branchStock) return false;

        return Array.from(requiredMedicines.entries()).every(
          ([medicineId, required]) => {
            const availableQuantity = branchStock.get(medicineId) ?? 0;
            return availableQuantity >= required.quantity;
          },
        );
      })
      .map((pharmacy) => ({
        id: pharmacy.id,
        pharmacyName: pharmacy.pharmacy_name,
        branchName: pharmacy.branch_name,
        address: pharmacy.address,
        city: pharmacy.city,
        phone: pharmacy.phone,

        // Pharmacy map coordinates.
        latitude: pharmacy.latitude,
        longitude: pharmacy.longitude,
      }));

    return jsonResponse({
      prescriptionNumber: prescription.prescription_number,
      matchedPharmacies,
      matchedCount: matchedPharmacies.length,
      message:
        matchedPharmacies.length > 0
          ? "Pharmacies with all prescribed medicines in sufficient quantities were found."
          : "No pharmacy branch currently has enough stock for every prescribed medicine.",
      note:
        "Availability is not a reservation. Stock may change before you visit.",
    });
  } catch (error) {
    console.error(
      "Unexpected pharmacy finder error:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return jsonResponse(
      { error: "An unexpected server error occurred." },
      500,
    );
  }
});
