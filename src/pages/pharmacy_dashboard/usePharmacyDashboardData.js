
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

export function usePharmacyDashboardData(pharmacyId) {
  const [stats, setStats] = useState({
    prescriptionsDispensed: 0,
    medicineUnitsDispensed: 0,
    medicinesInInventory: 0,
  });

  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboardData = useCallback(async () => {
    if (!pharmacyId) return;

    setLoading(true);
    setError("");

    try {
      // Get all dispensing records for this branch.
      const { data: records, error: recordsError } = await supabase
        .from("dispensing_records")
        .select("id, prescription_id, prescription_item_id, quantity_dispensed, dispensed_at")
        .eq("pharmacy_id", pharmacyId)
        .order("dispensed_at", { ascending: false });

      if (recordsError) throw recordsError;

      const dispensingRecords = records || [];

      const uniquePrescriptionIds = [
        ...new Set(dispensingRecords.map((record) => record.prescription_id)),
      ];

      const totalUnits = dispensingRecords.reduce(
        (total, record) => total + Number(record.quantity_dispensed || 0),
        0
      );

      // Count inventory medicines that currently have stock.
      const { count: inventoryCount, error: inventoryError } = await supabase
        .from("inventory")
        .select("id", { count: "exact", head: true })
        .eq("pharmacy_id", pharmacyId)
        .gt("quantity", 0);

      if (inventoryError) throw inventoryError;

      setStats({
        prescriptionsDispensed: uniquePrescriptionIds.length,
        medicineUnitsDispensed: totalUnits,
        medicinesInInventory: inventoryCount || 0,
      });

      // Load the latest eight dispensing records.
      const recentRecords = dispensingRecords.slice(0, 8);

      if (recentRecords.length === 0) {
        setActivities([]);
        return;
      }

      const prescriptionIds = [
        ...new Set(recentRecords.map((record) => record.prescription_id)),
      ];

      const itemIds = [
        ...new Set(recentRecords.map((record) => record.prescription_item_id)),
      ];

      const { data: prescriptions, error: prescriptionsError } = await supabase
        .from("prescriptions")
        .select("id, prescription_number, patient_id")
        .in("id", prescriptionIds);

      if (prescriptionsError) throw prescriptionsError;

      const { data: items, error: itemsError } = await supabase
        .from("prescription_items")
        .select("id, medicine_name")
        .in("id", itemIds);

      if (itemsError) throw itemsError;

      const patientIds = [
        ...new Set((prescriptions || []).map((item) => item.patient_id).filter(Boolean)),
      ];

      let patients = [];

      if (patientIds.length > 0) {
        const { data, error: patientsError } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", patientIds);

        if (patientsError) throw patientsError;
        patients = data || [];
      }

      const prescriptionMap = new Map(
        (prescriptions || []).map((item) => [item.id, item])
      );

      const itemMap = new Map(
        (items || []).map((item) => [item.id, item])
      );

      const patientMap = new Map(
        patients.map((patient) => [patient.id, patient.full_name])
      );

      const formattedActivities = recentRecords.map((record) => {
        const prescription = prescriptionMap.get(record.prescription_id);
        const item = itemMap.get(record.prescription_item_id);

        return {
          id: record.id,
          prescriptionNumber: prescription?.prescription_number || "Prescription",
          patientName: patientMap.get(prescription?.patient_id) || "Patient",
          medicineName: item?.medicine_name || "Medicine",
          quantity: record.quantity_dispensed,
          date: record.dispensed_at,
        };
      });

      setActivities(formattedActivities);
    } catch (err) {
      console.error("Pharmacy dashboard error:", err);
      setError(err.message || "Unable to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [pharmacyId]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  return {
    stats,
    activities,
    loading,
    error,
    refreshDashboard: loadDashboardData,
  };
}
