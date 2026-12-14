
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonResponse = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ success: false, message: "Method not allowed." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return jsonResponse({ success: false, message: "Authentication required." }, 401);
    }

    const accessToken = authorization.replace("Bearer ", "");

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false },
    });

    const { data: authData, error: authError } =
      await authClient.auth.getUser(accessToken);

    if (authError || !authData.user) {
      return jsonResponse({ success: false, message: "Invalid session." }, 401);
    }

    const userId = authData.user.id;

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const body = await req.json();
    const pharmacyId = body.pharmacyId;

    if (
      typeof pharmacyId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pharmacyId)
    ) {
      return jsonResponse({ success: false, message: "Invalid pharmacy ID." }, 400);
    }

    // Confirm the authenticated account is a pharmacy account.
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) throw profileError;

    if (!profile || profile.role !== "pharmacy") {
      return jsonResponse({ success: false, message: "Pharmacy account required." }, 403);
    }

    // Confirm that this branch belongs to the logged-in owner and is approved.
    const { data: pharmacy, error: pharmacyError } = await admin
      .from("pharmacies")
      .select("id, pharmacy_name, branch_name, verification_status")
      .eq("id", pharmacyId)
      .eq("owner_id", userId)
      .maybeSingle();

    if (pharmacyError) throw pharmacyError;

    if (!pharmacy) {
      return jsonResponse({ success: false, message: "Pharmacy branch not found." }, 404);
    }

    if (pharmacy.verification_status !== "approved") {
      return jsonResponse({
        success: false,
        message: "This pharmacy branch is not approved.",
      }, 403);
    }

    // Get dispensing records for this branch.
    const { data: records, error: recordsError } = await admin
      .from("dispensing_records")
      .select("id, prescription_id, prescription_item_id, quantity_dispensed, dispensed_at")
      .eq("pharmacy_id", pharmacyId)
      .order("dispensed_at", { ascending: false });

    if (recordsError) throw recordsError;

    const dispensingRecords = records || [];

    const prescriptionIds = [
      ...new Set(dispensingRecords.map((record) => record.prescription_id)),
    ];

    const totalUnits = dispensingRecords.reduce(
      (sum, record) => sum + Number(record.quantity_dispensed || 0),
      0
    );

    // Count distinct medicines with positive stock in this branch.
    const { count: inventoryCount, error: inventoryError } = await admin
      .from("inventory")
      .select("medicine_id", { count: "exact", head: true })
      .eq("pharmacy_id", pharmacyId)
      .gt("quantity", 0);

    if (inventoryError) throw inventoryError;

    // Build recent activity details.
    const recentRecords = dispensingRecords.slice(0, 8);

    let activities: {
      id: string;
      prescriptionNumber: string;
      patientName: string;
      medicineName: string;
      quantity: number;
      date: string;
    }[] = [];

    if (recentRecords.length > 0) {
      const recentPrescriptionIds = [
        ...new Set(recentRecords.map((record) => record.prescription_id)),
      ];

      const recentItemIds = [
        ...new Set(recentRecords.map((record) => record.prescription_item_id)),
      ];

      const { data: prescriptions, error: prescriptionsError } = await admin
        .from("prescriptions")
        .select("id, prescription_number, patient_id")
        .in("id", recentPrescriptionIds);

      if (prescriptionsError) throw prescriptionsError;

      const { data: items, error: itemsError } = await admin
        .from("prescription_items")
        .select("id, medicine_name")
        .in("id", recentItemIds);

      if (itemsError) throw itemsError;

      const patientIds = [
        ...new Set((prescriptions || []).map((p) => p.patient_id).filter(Boolean)),
      ];

      let patients: { id: string; full_name: string }[] = [];

      if (patientIds.length > 0) {
        const { data, error: patientsError } = await admin
          .from("profiles")
          .select("id, full_name")
          .in("id", patientIds);

        if (patientsError) throw patientsError;
        patients = data || [];
      }

      const prescriptionMap = new Map(
        (prescriptions || []).map((p) => [p.id, p])
      );

      const itemMap = new Map(
        (items || []).map((item) => [item.id, item])
      );

      const patientMap = new Map(
        patients.map((patient) => [patient.id, patient.full_name])
      );

      activities = recentRecords.map((record) => {
        const prescription = prescriptionMap.get(record.prescription_id);
        const item = itemMap.get(record.prescription_item_id);

        return {
          id: record.id,
          prescriptionNumber: prescription?.prescription_number || "Prescription",
          patientName: patientMap.get(prescription?.patient_id) || "Patient",
          medicineName: item?.medicine_name || "Medicine",
          quantity: Number(record.quantity_dispensed),
          date: record.dispensed_at,
        };
      });
    }

    return jsonResponse({
      success: true,
      pharmacy: {
        id: pharmacy.id,
        pharmacyName: pharmacy.pharmacy_name,
        branchName: pharmacy.branch_name,
      },
      stats: {
        prescriptionsDispensed: prescriptionIds.length,
        medicineUnitsDispensed: totalUnits,
        medicinesInInventory: inventoryCount || 0,
      },
      activities,
    });

  } catch (error) {
    console.error("get-pharmacy-dashboard error:", error);

    return jsonResponse({
      success: false,
      message: "Unable to retrieve pharmacy dashboard data.",
    }, 500);
  }
});
