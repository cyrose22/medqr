
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import "./PharmacyInsights.css";

function PharmacyReports({ pharmacyId }) {
  const [reports, setReports] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReports = useCallback(async () => {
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
          data?.message || "Unable to load pharmacy reports.",
        );
      }

      setReports(data.reports || null);
    } catch (err) {
      console.error("Pharmacy reports error:", err);
      setError(err.message || "Unable to load pharmacy reports.");
    } finally {
      setLoading(false);
    }
  }, [pharmacyId]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const formatDate = (value) => {
    const date = new Date(`${value}T00:00:00`);

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString("en-PH", {
      month: "short",
      day: "numeric",
    });
  };

  const dailyTrend = reports?.dailyTrend || [];
  const topMedicines = reports?.topMedicines || [];
  const inventory = reports?.inventory || {};

  const maxDailyQuantity = Math.max(
    1,
    ...dailyTrend.map((item) => Number(item.quantity) || 0),
  );

  const maxMedicineQuantity = Math.max(
    1,
    ...topMedicines.map((item) => Number(item.quantity) || 0),
  );

  return (
    <section className="pi-page">
      <div className="pi-heading pi-report-heading">
        <div>
          <span className="pd-eyebrow">PHARMACY PERFORMANCE</span>
          <h2>Reports & Analytics</h2>
          <p className="pd-page-description">
            Review dispensing activity and inventory based on actual records.
          </p>
        </div>

        <button
          type="button"
          className="pi-refresh-button"
          onClick={loadReports}
          disabled={loading}
        >
          {loading ? "Loading..." : "↻ Refresh"}
        </button>
      </div>

      {error && (
        <div className="pi-error" role="alert">
          <strong>Unable to load reports</strong>
          <p>{error}</p>
          <button type="button" onClick={loadReports}>
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div className="pd-panel pi-state">
          <div className="pd-spinner" />
          <h3>Preparing your reports...</h3>
          <p>Retrieving dispensing and inventory information.</p>
        </div>
      ) : !error && reports ? (
        <>
          <div className="pi-period-label">
            <span className="pi-period-dot" />
            DISPENSING ACTIVITY · LAST 30 DAYS
          </div>

          <div className="pi-report-stats">
            <article className="pd-stat-card">
              <div className="pd-stat-heading">
                <span className="pd-stat-icon green">▤</span>
                <span>DISPENSING TRANSACTIONS</span>
              </div>
              <strong className="pd-stat-number">
                {Number(reports.totalTransactions || 0).toLocaleString("en-PH")}
              </strong>
              <p>Recorded dispensing entries</p>
            </article>

            <article className="pd-stat-card">
              <div className="pd-stat-heading">
                <span className="pd-stat-icon blue">＋</span>
                <span>PRESCRIPTIONS DISPENSED</span>
              </div>
              <strong className="pd-stat-number">
                {Number(reports.prescriptionsDispensed || 0).toLocaleString("en-PH")}
              </strong>
              <p>Distinct prescriptions with dispensing records</p>
            </article>

            <article className="pd-stat-card">
              <div className="pd-stat-heading">
                <span className="pd-stat-icon purple">▦</span>
                <span>MEDICINE UNITS DISPENSED</span>
              </div>
              <strong className="pd-stat-number">
                {Number(reports.medicineUnitsDispensed || 0).toLocaleString("en-PH")}
              </strong>
              <p>Total units recorded as dispensed</p>
            </article>
          </div>

          <div className="pi-report-grid">
            <section className="pd-panel pi-chart-panel">
              <div className="pi-section-heading">
                <div>
                  <h3>Daily Dispensing Activity</h3>
                  <p>Medicine units dispensed per day</p>
                </div>
              </div>

              {dailyTrend.length === 0 ? (
                <div className="pi-chart-empty">
                  No dispensing activity recorded in this period.
                </div>
              ) : (
                <div className="pi-daily-chart">
                  {dailyTrend.map((item) => {
                    const quantity = Number(item.quantity) || 0;
                    const height = Math.max(
                      quantity > 0 ? 5 : 0,
                      (quantity / maxDailyQuantity) * 100,
                    );

                    return (
                      <div className="pi-chart-column" key={item.date}>
                        <strong>{quantity}</strong>
                        <div className="pi-chart-bar-area">
                          <div
                            className="pi-chart-bar"
                            style={{ height: `${height}%` }}
                            title={`${quantity} units`}
                          />
                        </div>
                        <span>{formatDate(item.date)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="pd-panel pi-top-medicines">
              <div className="pi-section-heading">
                <div>
                  <h3>Top Dispensed Medicines</h3>
                  <p>Ranked by total units dispensed</p>
                </div>
              </div>

              {topMedicines.length === 0 ? (
                <div className="pi-chart-empty">
                  No medicine dispensing data available yet.
                </div>
              ) : (
                <div className="pi-medicine-ranking">
                  {topMedicines.map((medicine, index) => {
                    const quantity = Number(medicine.quantity) || 0;
                    const width = (quantity / maxMedicineQuantity) * 100;

                    return (
                      <div
                        className="pi-medicine-rank"
                        key={`${medicine.medicineName}-${index}`}
                      >
                        <div className="pi-medicine-rank-heading">
                          <div>
                            <span className="pi-rank-number">
                              {index + 1}
                            </span>
                            <strong>{medicine.medicineName}</strong>
                          </div>
                          <span>{quantity} units</span>
                        </div>

                        <div className="pi-progress-track">
                          <div
                            className="pi-progress-fill"
                            style={{ width: `${width}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <section className="pd-panel pi-inventory-panel">
            <div className="pi-section-heading">
              <div>
                <h3>Current Inventory Overview</h3>
                <p>Current stock recorded for this pharmacy branch</p>
              </div>
            </div>

            <div className="pi-inventory-stats">
              <div>
                <span>MEDICINES IN STOCK</span>
                <strong>
                  {Number(inventory.medicinesInStock || 0).toLocaleString("en-PH")}
                </strong>
              </div>

              <div>
                <span>TOTAL STOCK UNITS</span>
                <strong>
                  {Number(inventory.totalStockUnits || 0).toLocaleString("en-PH")}
                </strong>
              </div>

              <div>
                <span>LOW-STOCK MEDICINES*</span>
                <strong>
                  {Number(inventory.lowStockMedicines || 0).toLocaleString("en-PH")}
                </strong>
              </div>
            </div>

            <p className="pi-inventory-note">
              *Low stock currently means more than zero and 10 or fewer units.
              This is a prototype threshold.
            </p>
          </section>
        </>
      ) : null}
    </section>
  );
}

export default PharmacyReports;
