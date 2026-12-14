
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

function isValidUUID(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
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
      // 1. Identify the authenticated user.
      const userId = ctx.userClaims?.id;

      if (!userId) {
        return Response.json(
          { error: "Authentication required." },
          { status: 401 }
        );
      }

      // 2. Parse and validate the request.
      let body: unknown;

      try {
        body = await req.json();
      } catch {
        return Response.json(
          { error: "Request body must contain valid JSON." },
          { status: 400 }
        );
      }

      if (
        typeof body !== "object" ||
        body === null ||
        Array.isArray(body)
      ) {
        return Response.json(
          { error: "Request body must be a JSON object." },
          { status: 400 }
        );
      }

      const { token, pharmacyId } = body as {
        token?: unknown;
        pharmacyId?: unknown;
      };

      if (
        typeof token !== "string" ||
        !/^[a-f0-9]{64}$/i.test(token) ||
        !isValidUUID(pharmacyId)
      ) {
        return Response.json(
          { error: "A valid QR token and pharmacy ID are required." },
          { status: 400 }
        );
      }

      // 3. Confirm the user's account role.
      const { data: profile, error: profileError } =
        await ctx.supabase
          .from("profiles")
          .select("role")
          .eq("id", userId)
          .maybeSingle();

      if (profileError) {
        console.error("Profile lookup failed:", profileError.message);

        return Response.json(
          { error: "Unable to verify account." },
          { status: 500 }
        );
      }

      if (profile?.role !== "pharmacy") {
        return Response.json(
          { error: "Only pharmacy accounts can verify prescriptions." },
          { status: 403 }
        );
      }

      // 4. Confirm pharmacy ownership and approval.
      const { data: pharmacy, error: pharmacyError } =
        await ctx.supabase
          .from("pharmacies")
          .select("id, pharmacy_name, branch_name, verification_status")
          .eq("id", pharmacyId)
          .eq("owner_id", userId)
          .eq("verification_status", "approved")
          .maybeSingle();

      if (pharmacyError) {
        console.error("Pharmacy lookup failed:", pharmacyError.message);

        return Response.json(
          { error: "Unable to verify pharmacy." },
          { status: 500 }
        );
      }

      if (!pharmacy) {
        return Response.json(
          {
            error: "Pharmacy not found, not owned by this account, or not approved.",
          },
          { status: 403 }
        );
      }

      const now = new Date();
      const nowISO = now.toISOString();

      // 5. Hash the scanned QR token.
      const tokenHash = await hashToken(token);

      // 6. Find a valid, non-revoked QR token.
      const { data: qrRecord, error: qrError } =
        await ctx.supabaseAdmin
          .from("prescription_qr_tokens")
          .select("id, prescription_id, expires_at, revoked_at")
          .eq("token_hash", tokenHash)
          .is("revoked_at", null)
          .gt("expires_at", nowISO)
          .maybeSingle();

      if (qrError) {
        console.error("QR lookup failed:", qrError.message);

        return Response.json(
          { error: "Unable to verify QR code." },
          { status: 500 }
        );
      }

      if (!qrRecord) {
        return Response.json(
          { error: "Invalid, expired, or revoked QR code." },
          { status: 404 }
        );
      }

      // 7. Retrieve the prescription.
      const { data: prescription, error: prescriptionError } =
        await ctx.supabaseAdmin
          .from("prescriptions")
          .select(
            "id, patient_id, prescription_number, status, issued_at, expires_at"
          )
          .eq("id", qrRecord.prescription_id)
          .maybeSingle();

      if (prescriptionError) {
        console.error(
          "Prescription lookup failed:",
          prescriptionError.message
        );

        return Response.json(
          { error: "Unable to retrieve prescription." },
          { status: 500 }
        );
      }

      if (!prescription) {
        return Response.json(
          { error: "Prescription not found." },
          { status: 404 }
        );
      }

      // 8. Check prescription status and expiration.
      if (
        !["active", "partially_dispensed"].includes(
          prescription.status
        )
      ) {
        return Response.json(
          {
            error: "Prescription is not eligible for dispensing.",
            status: prescription.status,
          },
          { status: 409 }
        );
      }

      if (
        prescription.expires_at &&
        new Date(prescription.expires_at).getTime() <= now.getTime()
      ) {
        return Response.json(
          { error: "Prescription has expired." },
          { status: 409 }
        );
      }

      // 9. Retrieve prescription items, including inventory links.
      const { data: items, error: itemsError } =
        await ctx.supabaseAdmin
          .from("prescription_items")
          .select(
            "id, medicine_id, medicine_name, dosage, frequency, duration, quantity, instructions"
          )
          .eq("prescription_id", prescription.id);

      if (itemsError) {
        console.error("Prescription items lookup failed:", itemsError.message);

        return Response.json(
          { error: "Unable to retrieve prescription items." },
          { status: 500 }
        );
      }

      // 10. Retrieve dispensing history across all pharmacies.
      const { data: dispensingRecords, error: dispensingError } =
        await ctx.supabaseAdmin
          .from("dispensing_records")
          .select("prescription_item_id, quantity_dispensed")
          .eq("prescription_id", prescription.id);

      if (dispensingError) {
        console.error(
          "Dispensing history lookup failed:",
          dispensingError.message
        );

        return Response.json(
          { error: "Unable to retrieve dispensing history." },
          { status: 500 }
        );
      }

      const dispensingTotals = new Map<string, number>();

      for (const record of dispensingRecords ?? []) {
        const current =
          dispensingTotals.get(record.prescription_item_id) ?? 0;

        dispensingTotals.set(
          record.prescription_item_id,
          current + record.quantity_dispensed
        );
      }

      // 11. Retrieve inventory for this pharmacy.
      const medicineIds = [
        ...new Set(
          (items ?? [])
            .map((item) => item.medicine_id)
            .filter((id): id is string => id !== null)
        ),
      ];

      const inventoryMap = new Map<string, number>();

      if (medicineIds.length > 0) {
        const { data: inventory, error: inventoryError } =
          await ctx.supabaseAdmin
            .from("inventory")
            .select("medicine_id, quantity")
            .eq("pharmacy_id", pharmacy.id)
            .in("medicine_id", medicineIds);

        if (inventoryError) {
          console.error(
            "Inventory lookup failed:",
            inventoryError.message
          );

          return Response.json(
            { error: "Unable to retrieve pharmacy inventory." },
            { status: 500 }
          );
        }

        for (const stock of inventory ?? []) {
          inventoryMap.set(stock.medicine_id, stock.quantity);
        }
      }

      // 12. Combine prescription, dispensing, and stock information.
      const prescriptionItems = (items ?? []).map((item) => {
        const alreadyDispensed =
          dispensingTotals.get(item.id) ?? 0;

        const remainingQuantity = Math.max(
          0,
          item.quantity - alreadyDispensed
        );

        const availableStock = item.medicine_id
          ? inventoryMap.get(item.medicine_id) ?? 0
          : 0;

        return {
          id: item.id,
          medicineId: item.medicine_id,
          medicineName: item.medicine_name,
          dosage: item.dosage,
          frequency: item.frequency,
          duration: item.duration,
          prescribedQuantity: item.quantity,
          dispensedQuantity: alreadyDispensed,
          remainingQuantity,
          availableStock,
          maxDispensableQuantity: Math.min(
            remainingQuantity,
            availableStock
          ),
          inventoryLinked: item.medicine_id !== null,
          instructions: item.instructions,
        };
      });

      // 13. Retrieve only the patient's name.
      const { data: patient, error: patientError } =
        await ctx.supabaseAdmin
          .from("profiles")
          .select("full_name")
          .eq("id", prescription.patient_id)
          .maybeSingle();

      if (patientError) {
        console.error("Patient lookup failed:", patientError.message);

        return Response.json(
          { error: "Unable to retrieve patient information." },
          { status: 500 }
        );
      }

      // 14. Return verification and stock information.
      return Response.json({
        success: true,
        valid: true,
        pharmacy: {
          id: pharmacy.id,
          name: pharmacy.pharmacy_name,
          branch: pharmacy.branch_name,
        },
        prescription: {
          id: prescription.id,
          prescriptionNumber: prescription.prescription_number,
          patientName: patient?.full_name ?? "Not available",
          status: prescription.status,
          issuedAt: prescription.issued_at,
          expiresAt: prescription.expires_at,
          qrExpiresAt: qrRecord.expires_at,
          items: prescriptionItems,
        },
        message: "Prescription QR code verified successfully.",
      });
    } catch (error) {
      console.error(
        "QR verification error:",
        error instanceof Error ? error.message : "Unknown error"
      );

      return Response.json(
        { error: "An unexpected error occurred." },
        { status: 500 }
      );
    }
  }),
};
