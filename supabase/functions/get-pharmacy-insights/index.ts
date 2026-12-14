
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

const isUuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(
      { success: false, message: "Method not allowed." },
      405,
    );
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      throw new Error("Required Supabase environment variables are missing.");
    }

    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return jsonResponse(
        { success: false, message: "Authentication required." },
        401,
      );
    }

    const accessToken = authorization.slice("Bearer ".length);

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false },
    });

    const { data: authData, error: authError } =
      await authClient.auth.getUser(accessToken);

    if (authError || !authData.user) {
      return jsonResponse(
        { success: false, message: "Invalid session." },
        401,
      );
    }

    const userId = authData.user.id;
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const body = await req.json();
    const pharmacyId = body?.pharmacyId;

    if (!isUuid(pharmacyId)) {
      return jsonResponse(
        { success: false, message: "Invalid pharmacy ID." },
        400,
      );
    }

    // Confirm the authenticated account is a pharmacy account.
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) throw profileError;

    if (!profile || profile.role !== "pharmacy") {
      return jsonResponse(
        { success: false, message: "Pharmacy account required." },
        403,
      );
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
      return jsonResponse(
        { success: false, message: "Pharmacy branch not found." },
        404,
      );
    }

    if (pharmacy.verification_status !== "approved") {
      return jsonResponse(
        {
          success: false,
          message: "This pharmacy branch is not approved.",
        },
        403,
      );
    }

    const now = new Date();
    const thirtyDaysAgo = new Date(
      now.getTime() - 30 * 24 * 60 * 60 * 1000,
    ).toISOString();

    // Fetch the latest 100 dispensing records for the history page.
    const { data: historyRecords, error: historyError } = await admin
      .from("dispensing_records")
      .select(
        "id, prescription_id, prescription_item_id, quantity_dispensed, dispensed_at, notes",
      )
      .eq("pharmacy_id", pharmacyId)
      .order("dispensed_at", { ascending: false })
      .limit(100);

    if (historyError) throw historyError;

    // Fetch records from the last 30 days for analytics.
    const { data: reportRecords, error: reportError } = await admin
      .from("dispensing_records")
      .select(
        "id, prescription_id, prescription_item_id, quantity_dispensed, dispensed_at",
      )
      .eq("pharmacy_id", pharmacyId)
      .gte("dispensed_at", thirtyDaysAgo)
      .order("dispensed_at", { ascending: true })
      .limit(1000);

    if (reportError) throw reportError;

    const history = historyRecords || [];
    const reportRows = reportRecords || [];

    // Retrieve the prescription and item details needed by both views.
    const allRecords = [...history, ...reportRows];

    const prescriptionIds = [
      ...new Set(allRecords.map((record) => record.prescription_id)),
    ];

    const itemIds = [
      ...new Set(allRecords.map((record) => record.prescription_item_id)),
    ];

    let prescriptions: {
      id: string;
      prescription_number: string | null;
      patient_id: string;
    }[] = [];

    let items: {
      id: string;
      medicine_name: string;
    }[] = [];

    if (prescriptionIds.length > 0) {
      const { data, error } = await admin
        .from("prescriptions")
        .select("id, prescription_number, patient_id")
        .in("id", prescriptionIds);

      if (error) throw error;
      prescriptions = data || [];
    }

    if (itemIds.length > 0) {
      const { data, error } = await admin
        .from("prescription_items")
        .select("id, medicine_name")
        .in("id", itemIds);

      if (error) throw error;
      items = data || [];
    }

    const patientIds = [
      ...new Set(prescriptions.map((prescription) => prescription.patient_id)),
    ];

    let patients: {
      id: string;
      full_name: string | null;
    }[] = [];

    if (patientIds.length > 0) {
      const { data, error } = await admin
        .from("profiles")
        .select("id, full_name")
        .in("id", patientIds);

      if (error) throw error;
      patients = data || [];
    }

    const prescriptionMap = new Map(
      prescriptions.map((prescription) => [
        prescription.id,
        prescription,
      ]),
    );

    const itemMap = new Map(
      items.map((item) => [item.id, item]),
    );

    const patientMap = new Map(
      patients.map((patient) => [patient.id, patient.full_name]),
    );

    const formatRecord = (record: (typeof history)[number]) => {
      const prescription = prescriptionMap.get(record.prescription_id);
      const item = itemMap.get(record.prescription_item_id);

      return {
        id: record.id,
        prescriptionId: record.prescription_id,
        prescriptionNumber:
          prescription?.prescription_number || "Prescription",
        patientName:
          patientMap.get(prescription?.patient_id || "") || "Patient",
        medicineName: item?.medicine_name || "Medicine",
        quantity: Number(record.quantity_dispensed || 0),
        date: record.dispensed_at,
        notes: record.notes || "",
      };
    };

    const formattedHistory = history.map(formatRecord);

    // Calculate report totals from actual dispensing records.
    const totalUnits = reportRows.reduce(
      (sum, record) => sum + Number(record.quantity_dispensed || 0),
      0,
    );

    const totalTransactions = reportRows.length;

    const distinctPrescriptions = new Set(
      reportRows.map((record) => record.prescription_id),
    );

    // Group dispensed units by day for the last 30 days.
    const dailyTotals = new Map<string, number>();

    for (const record of reportRows) {
      const day = new Date(record.dispensed_at).toISOString().slice(0, 10);
      dailyTotals.set(
        day,
        (dailyTotals.get(day) || 0) +
          Number(record.quantity_dispensed || 0),
      );
    }

    const dailyTrend = Array.from(dailyTotals.entries())
      .map(([date, quantity]) => ({ date, quantity }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Find the most dispensed medicines in the last 30 days.
    const medicineTotals = new Map<string, number>();

    for (const record of reportRows) {
      const item = itemMap.get(record.prescription_item_id);
      const medicineName = item?.medicine_name || "Medicine";

      medicineTotals.set(
        medicineName,
        (medicineTotals.get(medicineName) || 0) +
          Number(record.quantity_dispensed || 0),
      );
    }

    const topMedicines = Array.from(medicineTotals.entries())
      .map(([medicineName, quantity]) => ({
        medicineName,
        quantity,
      }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    // Current inventory totals for this branch.
    const { data: inventoryRows, error: inventoryError } = await admin
      .from("inventory")
      .select("medicine_id, quantity")
      .eq("pharmacy_id", pharmacyId);

    if (inventoryError) throw inventoryError;

    const inventory = inventoryRows || [];
    const medicinesInStock = inventory.filter(
      (row) => Number(row.quantity) > 0,
    ).length;

    const totalStockUnits = inventory.reduce(
      (sum, row) => sum + Number(row.quantity || 0),
      0,
    );

    const lowStockMedicines = inventory.filter(
      (row) => Number(row.quantity) > 0 && Number(row.quantity) <= 10,
    ).length;

    return jsonResponse({
      success: true,
      pharmacy: {
        id: pharmacy.id,
        pharmacyName: pharmacy.pharmacy_name,
        branchName: pharmacy.branch_name,
      },
      history: {
        records: formattedHistory,
        returnedCount: formattedHistory.length,
        limit: 100,
      },
      reports: {
        period: "last_30_days",
        totalTransactions,
        prescriptionsDispensed: distinctPrescriptions.size,
        medicineUnitsDispensed: totalUnits,
        dailyTrend,
        topMedicines,
        inventory: {
          medicinesInStock,
          totalStockUnits,
          lowStockMedicines,
        },
      },
    });
  } catch (error) {
    console.error("get-pharmacy-insights error:", error);

    return jsonResponse(
      {
        success: false,
        message: "Unable to retrieve pharmacy history and reports.",
      },
      500,
    );
  }
});
