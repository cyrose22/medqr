
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import "./PharmacyInsights.css";

function PharmacyDispensingHistory({ pharmacyId }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const loadHistory = useCallback(async () => {
    if (!pharmacyId) return;

    setLoading(true);
    setError("");

    try {
      const { data, error: functionError } =
        await supabase.functions.invoke("get-pharmacy-insights", {
          body: { pharmacyId },
        });

      if (functionError) throw functionError;

      if (!data?.success) {
        throw new Error(
          data?.message || "Unable to load dispensing history.",
        );
      }

      setRecords(data.history?.records || []);
    } catch (err) {
      console.error("Dispensing history error:", err);
      setError(err.message || "Unable to load dispensing history.");
    } finally {
      setLoading(false);
    }
  }, [pharmacyId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const filteredRecords = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return records;

    return records.filter((record) =>
      [
        record.patientName,
        record.prescriptionNumber,
        record.medicineName,
        record.notes,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    );
  }, [records, search]);

  const formatDate = (value) => {
    if (!value) return "Date unavailable";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Date unavailable";

    return date.toLocaleString("en-PH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  return (
    <section className="pd-panel pi-page">
      <div className="pi-heading">
        <div>
          <span className="pd-eyebrow">PHARMACY RECORDS</span>
          <h2>Dispensing History</h2>
          <p className="pd-page-description">
            Review prescription items dispensed by this pharmacy branch.
          </p>
        </div>

        <button
          type="button"
          className="pi-refresh-button"
          onClick={loadHistory}
          disabled={loading}
        >
          {loading ? "Loading..." : "↻ Refresh"}
        </button>
      </div>

      <div className="pi-history-summary">
        <div>
          <span>RECORDS DISPLAYED</span>
          <strong>{loading ? "..." : records.length}</strong>
        </div>
        <p>Showing the latest dispensing records returned by the system.</p>
      </div>

      <div className="pi-search">
        <span aria-hidden="true">⌕</span>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search patient, prescription, or medicine..."
          aria-label="Search dispensing history"
        />
      </div>

      {error && (
        <div className="pi-error" role="alert">
          <strong>Unable to load dispensing history</strong>
          <p>{error}</p>
          <button type="button" onClick={loadHistory}>
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div className="pi-state">
          <div className="pd-spinner" />
          <h3>Loading dispensing records...</h3>
          <p>Please wait while we retrieve your transactions.</p>
        </div>
      ) : !error && filteredRecords.length === 0 ? (
        <div className="pi-state">
          <div className="pi-state-icon">◷</div>
          <h3>{search ? "No matching records" : "No dispensing records yet"}</h3>
          <p>
            {search
              ? "Try another patient name, prescription number, or medicine."
              : "Successful dispensing transactions will appear here."}
          </p>
        </div>
      ) : (
        <div className="pi-table-wrap">
          <table className="pi-table">
            <thead>
              <tr>
                <th>DATE</th>
                <th>PATIENT</th>
                <th>PRESCRIPTION</th>
                <th>MEDICINE</th>
                <th>QUANTITY</th>
              </tr>
            </thead>

            <tbody>
              {filteredRecords.map((record) => (
                <tr key={record.id}>
                  <td data-label="Date">{formatDate(record.date)}</td>
                  <td data-label="Patient">
                    <strong>{record.patientName}</strong>
                  </td>
                  <td data-label="Prescription">
                    {record.prescriptionNumber}
                  </td>
                  <td data-label="Medicine">
                    <strong>{record.medicineName}</strong>
                    {record.notes && (
                      <span className="pi-table-note">
                        Note: {record.notes}
                      </span>
                    )}
                  </td>
                  <td data-label="Quantity">
                    <span className="pi-quantity">
                      {record.quantity}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && records.length > 0 && (
        <p className="pi-table-footnote">
          Up to 100 of the latest dispensing records are returned.
        </p>
      )}
    </section>
  );
}

export default PharmacyDispensingHistory;
