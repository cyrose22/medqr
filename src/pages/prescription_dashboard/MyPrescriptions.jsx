import { useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import "./MyPrescriptions.css";

function MyPrescriptions({ prescriptions = [], loading = false }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [selectedPrescription, setSelectedPrescription] = useState(null);
  const [prescriptionItems, setPrescriptionItems] = useState([]);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  const [notice, setNotice] = useState("");

  const formatDate = (value) => {
    if (!value) return "Not specified";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Not specified";

    return date.toLocaleDateString("en-PH", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatStatus = (status) => {
    const value = String(status || "active").toLowerCase();

    const labels = {
      active: "Active",
      partially_dispensed: "Partially Dispensed",
      fully_dispensed: "Fully Dispensed",
      cancelled: "Cancelled",
      expired: "Expired",
    };

    return labels[value] || value.replaceAll("_", " ");
  };

  const getStatusClass = (status) => {
    const value = String(status || "active").toLowerCase();

    const classes = {
      active: "active",
      partially_dispensed: "partial",
      fully_dispensed: "completed",
      cancelled: "cancelled",
      expired: "expired",
    };

    return classes[value] || "default";
  };

  const filteredPrescriptions = useMemo(() => {
    return prescriptions.filter((prescription) => {
      const number = String(
        prescription.prescription_number || ""
      ).toLowerCase();

      const diagnosis = String(
        prescription.diagnosis || ""
      ).toLowerCase();

      const searchValue = search.trim().toLowerCase();

      const matchesSearch =
        !searchValue ||
        number.includes(searchValue) ||
        diagnosis.includes(searchValue);

      const status = String(
        prescription.status || "active"
      ).toLowerCase();

      const matchesStatus =
        statusFilter === "all" || status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [prescriptions, search, statusFilter]);

  const activeCount = prescriptions.filter(
    (item) => item.status === "active"
  ).length;

  const completedCount = prescriptions.filter(
    (item) => item.status === "fully_dispensed"
  ).length;

  const openDetails = async (prescription) => {
    setSelectedPrescription(prescription);
    setPrescriptionItems([]);
    setDetailsError("");
    setDetailsLoading(true);
    setNotice("");

    try {
      const { data, error } = await supabase
        .from("prescription_items")
        .select(
          "id, prescription_id, medicine_name, dosage, frequency, duration, quantity, instructions"
        )
        .eq("prescription_id", prescription.id)
        .order("created_at", { ascending: true });

      if (error) throw error;

      setPrescriptionItems(data || []);
    } catch (error) {
      setDetailsError(
        error.message || "Unable to load prescription details."
      );
    } finally {
      setDetailsLoading(false);
    }
  };

  const closeDetails = () => {
    setSelectedPrescription(null);
    setPrescriptionItems([]);
    setDetailsError("");
  };

  const copyPrescriptionNumber = async (number) => {
    try {
      await navigator.clipboard.writeText(number);
      setNotice("Prescription number copied.");
      setTimeout(() => setNotice(""), 2500);
    } catch {
      setNotice("Unable to copy prescription number.");
      setTimeout(() => setNotice(""), 2500);
    }
  };

  return (
    <div className="mp-page">
      {/* PAGE HEADER */}
      <section className="mp-page-header">
        <div>
          <span className="mp-eyebrow">MEDICAL RECORDS</span>
          <h1>My Prescriptions</h1>
          <p>
            View and manage the digital prescriptions issued by your doctors.
          </p>
        </div>

        <div className="mp-header-icon">▤</div>
      </section>

      {/* SUMMARY CARDS */}
      <section className="mp-summary-grid">
        <article className="mp-summary-card">
          <div className="mp-summary-icon green">▤</div>
          <div>
            <span>Total Prescriptions</span>
            <strong>{prescriptions.length}</strong>
          </div>
        </article>

        <article className="mp-summary-card">
          <div className="mp-summary-icon blue">✓</div>
          <div>
            <span>Active Prescriptions</span>
            <strong>{activeCount}</strong>
          </div>
        </article>

        <article className="mp-summary-card">
          <div className="mp-summary-icon purple">◷</div>
          <div>
            <span>Fully Dispensed</span>
            <strong>{completedCount}</strong>
          </div>
        </article>
      </section>

      {/* PRESCRIPTION LIST */}
      <section className="mp-panel">
        <div className="mp-panel-heading">
          <div>
            <h2>Prescription Records</h2>
            <p>
              Your digital prescription history and current records.
            </p>
          </div>

          <span className="mp-record-count">
            {filteredPrescriptions.length} records
          </span>
        </div>

        {/* SEARCH AND FILTER */}
        <div className="mp-toolbar">
          <div className="mp-search">
            <span>⌕</span>
            <input
              type="search"
              placeholder="Search prescription number or diagnosis..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            className="mp-status-filter"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter prescriptions by status"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="partially_dispensed">
              Partially Dispensed
            </option>
            <option value="fully_dispensed">
              Fully Dispensed
            </option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
          </select>
        </div>

        {notice && (
          <div className="mp-notice" role="status">
            ✓ {notice}
          </div>
        )}

        {/* LOADING */}
        {loading ? (
          <div className="mp-state">
            <div className="mp-spinner" />
            <strong>Loading prescriptions</strong>
            <p>Please wait while your records are retrieved.</p>
          </div>
        ) : filteredPrescriptions.length === 0 ? (
          /* EMPTY STATE */
          <div className="mp-state">
            <div className="mp-empty-icon">▤</div>

            <h3>
              {prescriptions.length === 0
                ? "No prescriptions yet"
                : "No matching prescriptions"}
            </h3>

            <p>
              {prescriptions.length === 0
                ? "Prescriptions issued by your doctor will appear here."
                : "Try changing your search or selecting a different status."}
            </p>

            {(search || statusFilter !== "all") &&
              prescriptions.length > 0 && (
                <button
                  className="mp-reset-button"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("all");
                  }}
                >
                  Clear filters
                </button>
              )}
          </div>
        ) : (
          /* TABLE */
          <div className="mp-table-wrap">
            <table className="mp-table">
              <thead>
                <tr>
                  <th>Prescription Number</th>
                  <th>Diagnosis</th>
                  <th>Date Issued</th>
                  <th>Expiry Date</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredPrescriptions.map((prescription) => (
                  <tr key={prescription.id}>
                    <td>
                      <strong className="mp-prescription-number">
                        {prescription.prescription_number || "—"}
                      </strong>
                    </td>

                    <td>
                      {prescription.diagnosis || "Not specified"}
                    </td>

                    <td>{formatDate(prescription.issued_at)}</td>

                    <td>{formatDate(prescription.expires_at)}</td>

                    <td>
                      <span
                        className={`mp-status mp-status-${getStatusClass(
                          prescription.status
                        )}`}
                      >
                        {formatStatus(prescription.status)}
                      </span>
                    </td>

                    <td>
                      <button
                        className="mp-view-button"
                        onClick={() => openDetails(prescription)}
                      >
                        View details →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* PRESCRIPTION DETAILS MODAL */}
      {selectedPrescription && (
        <div
          className="mp-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeDetails();
            }
          }}
        >
          <section
            className="mp-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mp-modal-title"
          >
            <div className="mp-modal-header">
              <div>
                <span className="mp-eyebrow">PRESCRIPTION INFORMATION</span>
                <h2 id="mp-modal-title">Prescription Details</h2>
                <p>
                  {selectedPrescription.prescription_number || "Prescription"}
                </p>
              </div>

              <button
                className="mp-modal-close"
                onClick={closeDetails}
                aria-label="Close prescription details"
              >
                ×
              </button>
            </div>

            <div className="mp-modal-body">
              <div className="mp-detail-grid">
                <div className="mp-detail-field">
                  <span>Prescription Number</span>
                  <strong>
                    {selectedPrescription.prescription_number || "—"}
                  </strong>
                </div>

                <div className="mp-detail-field">
                  <span>Status</span>
                  <strong>
                    {formatStatus(selectedPrescription.status)}
                  </strong>
                </div>

                <div className="mp-detail-field">
                  <span>Date Issued</span>
                  <strong>
                    {formatDate(selectedPrescription.issued_at)}
                  </strong>
                </div>

                <div className="mp-detail-field">
                  <span>Expiry Date</span>
                  <strong>
                    {formatDate(selectedPrescription.expires_at)}
                  </strong>
                </div>
              </div>

              <div className="mp-detail-section">
                <h3>Diagnosis</h3>
                <p>
                  {selectedPrescription.diagnosis || "Not specified"}
                </p>
              </div>

              <div className="mp-detail-section">
                <h3>Doctor's Notes</h3>
                <p>
                  {selectedPrescription.notes || "No additional notes."}
                </p>
              </div>

              <div className="mp-detail-section">
                <div className="mp-medicine-heading">
                  <h3>Prescribed Medicines</h3>
                  <span>{prescriptionItems.length} items</span>
                </div>

                {detailsLoading ? (
                  <div className="mp-detail-loading">
                    <div className="mp-spinner" />
                    <span>Loading medicine details...</span>
                  </div>
                ) : detailsError ? (
                  <div className="mp-detail-error" role="alert">
                    {detailsError}
                  </div>
                ) : prescriptionItems.length === 0 ? (
                  <div className="mp-no-medicines">
                    No medicine details available.
                  </div>
                ) : (
                  <div className="mp-medicine-list">
                    {prescriptionItems.map((item, index) => (
                      <article className="mp-medicine-card" key={item.id}>
                        <div className="mp-medicine-number">
                          {index + 1}
                        </div>

                        <div className="mp-medicine-content">
                          <h4>{item.medicine_name}</h4>

                          <div className="mp-medicine-info">
                            <div>
                              <span>Dosage</span>
                              <strong>{item.dosage || "—"}</strong>
                            </div>

                            <div>
                              <span>Frequency</span>
                              <strong>{item.frequency || "—"}</strong>
                            </div>

                            <div>
                              <span>Duration</span>
                              <strong>{item.duration || "—"}</strong>
                            </div>

                            <div>
                              <span>Quantity</span>
                              <strong>{item.quantity ?? "—"}</strong>
                            </div>
                          </div>

                          {item.instructions && (
                            <div className="mp-medicine-instructions">
                              <span>Instructions</span>
                              <p>{item.instructions}</p>
                            </div>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mp-modal-footer">
              <button
                className="mp-copy-button"
                onClick={() =>
                  copyPrescriptionNumber(
                    selectedPrescription.prescription_number || ""
                  )
                }
                disabled={!selectedPrescription.prescription_number}
              >
                Copy prescription number
              </button>

              <button
                className="mp-close-button"
                onClick={closeDetails}
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default MyPrescriptions;