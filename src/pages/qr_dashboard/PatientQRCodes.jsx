import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import { supabase } from "../../lib/supabase";
import "leaflet/dist/leaflet.css";
import "./PatientQRCodes.css";

// Fix Leaflet's default marker icons in Vite.
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

function formatDate(date) {
  if (!date) return "Not specified";

  return new Date(date).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDateTime(date) {
  if (!date) return "Not specified";

  return new Date(date).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getStatus(status) {
  const value = (status || "unknown").toLowerCase();

  if (value === "active") return "active";
  if (value === "partially_dispensed") return "partial";
  if (value === "fully_dispensed") return "dispensed";
  if (value === "cancelled") return "cancelled";
  if (value === "expired") return "expired";

  return "unknown";
}

async function getErrorMessage(error) {
  if (error?.context instanceof Response) {
    try {
      const body = await error.context.clone().json();
      return body.error || error.message;
    } catch {
      return error.message || "Unable to complete the request.";
    }
  }

  return error?.message || "Unable to complete the request.";
}

function MapBounds({ pharmacies }) {
  const map = useMap();

  useEffect(() => {
    if (pharmacies.length > 1) {
      const locations = pharmacies
        .filter(
          (pharmacy) =>
            pharmacy.latitude !== null &&
            pharmacy.longitude !== null &&
            pharmacy.latitude !== undefined &&
            pharmacy.longitude !== undefined &&
            Number.isFinite(Number(pharmacy.latitude)) &&
            Number.isFinite(Number(pharmacy.longitude))
        )
        .map((pharmacy) => [
          Number(pharmacy.latitude),
          Number(pharmacy.longitude),
        ]);

      if (locations.length > 1) {
        map.fitBounds(locations, { padding: [35, 35] });
      }
    }
  }, [map, pharmacies]);

  return null;
}

function PatientQRCodes({ prescriptions = [], loading = false }) {
  const [search, setSearch] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [generatingId, setGeneratingId] = useState(null);
  const [generatedCodes, setGeneratedCodes] = useState({});
  const [errors, setErrors] = useState({});

  const [searchingId, setSearchingId] = useState(null);
  const [pharmacyErrors, setPharmacyErrors] = useState({});
  const [showPharmacyModal, setShowPharmacyModal] = useState(false);
  const [activePharmacyData, setActivePharmacyData] = useState(null);
  const [activePrescriptionNumber, setActivePrescriptionNumber] =
    useState("");

  const filteredPrescriptions = useMemo(() => {
    return prescriptions.filter((prescription) => {
      const searchValue = search.toLowerCase();

      const matchesSearch =
        (prescription.prescription_number || "")
          .toLowerCase()
          .includes(searchValue) ||
        (prescription.diagnosis || "")
          .toLowerCase()
          .includes(searchValue);

      const status = getStatus(prescription.status);

      const matchesStatus =
        selectedStatus === "all" || status === selectedStatus;

      return matchesSearch && matchesStatus;
    });
  }, [prescriptions, search, selectedStatus]);

  const activeCount = prescriptions.filter(
    (item) => getStatus(item.status) === "active"
  ).length;

  const otherCount = prescriptions.length - activeCount;

  const handleGenerateQR = async (prescription) => {
    if (generatingId) return;

    setGeneratingId(prescription.id);

    setErrors((previous) => ({
      ...previous,
      [prescription.id]: "",
    }));

    try {
      const { data, error } = await supabase.functions.invoke(
        "generate-prescription-qr",
        {
          body: {
            prescriptionId: prescription.id,
          },
        }
      );

      if (error) {
        throw new Error(await getErrorMessage(error));
      }

      if (!data?.success || !data?.token || !data?.expiresAt) {
        throw new Error(
          data?.error || "The server returned an invalid QR response."
        );
      }

      const qrImage = await QRCode.toDataURL(data.token, {
        width: 260,
        margin: 2,
        errorCorrectionLevel: "H",
        color: {
          dark: "#193b2b",
          light: "#ffffff",
        },
      });

      setGeneratedCodes((previous) => ({
        ...previous,
        [prescription.id]: {
          image: qrImage,
          token: data.token,
          expiresAt: data.expiresAt,
        },
      }));
    } catch (error) {
      console.error("QR generation failed:", error);

      setErrors((previous) => ({
        ...previous,
        [prescription.id]:
          error.message || "Unable to generate QR code.",
      }));
    } finally {
      setGeneratingId(null);
    }
  };

  const handleFindPharmacies = async (prescription) => {
    const qrCode = generatedCodes[prescription.id];

    if (!qrCode?.token) {
      setPharmacyErrors((previous) => ({
        ...previous,
        [prescription.id]: "Generate a QR code first.",
      }));
      return;
    }

    if (searchingId) return;

    setSearchingId(prescription.id);

    setPharmacyErrors((previous) => ({
      ...previous,
      [prescription.id]: "",
    }));

    try {
      const { data, error } = await supabase.functions.invoke(
        "find-prescription-pharmacies",
        {
          body: {
            token: qrCode.token,
          },
        }
      );

      if (error) {
        throw new Error(await getErrorMessage(error));
      }

      if (!data || !Array.isArray(data.matchedPharmacies)) {
        throw new Error(
          data?.error || "The pharmacy search returned an invalid response."
        );
      }

      setActivePharmacyData(data);
      setActivePrescriptionNumber(
        data.prescriptionNumber || prescription.prescription_number || ""
      );
      setShowPharmacyModal(true);
    } catch (error) {
      console.error("Pharmacy search failed:", error);

      setPharmacyErrors((previous) => ({
        ...previous,
        [prescription.id]:
          error.message || "Unable to find available pharmacies.",
      }));
    } finally {
      setSearchingId(null);
    }
  };

  const isEligible = (status) =>
    ["active", "partially_dispensed"].includes(status);

  const validMapPharmacies =
    activePharmacyData?.matchedPharmacies?.filter(
      (pharmacy) =>
        pharmacy.latitude !== null &&
        pharmacy.longitude !== null &&
        pharmacy.latitude !== undefined &&
        pharmacy.longitude !== undefined &&
        Number.isFinite(Number(pharmacy.latitude)) &&
        Number.isFinite(Number(pharmacy.longitude)) &&
        Math.abs(Number(pharmacy.latitude)) <= 90 &&
        Math.abs(Number(pharmacy.longitude)) <= 180
    ) || [];

  return (
    <div className="qr-page">
      <div className="qr-page-heading">
        <div>
          <span className="qr-eyebrow">PRESCRIPTION ACCESS</span>
          <h1>My QR Codes</h1>
          <p>
            Access your prescription QR codes and find pharmacies
            with available medicines.
          </p>
        </div>

        <div className="qr-heading-icon">▦</div>
      </div>

      <div className="qr-stat-grid">
        <div className="qr-stat-card">
          <div className="qr-stat-icon green">▦</div>
          <div>
            <span>Total Prescriptions</span>
            <strong>{prescriptions.length}</strong>
          </div>
        </div>

        <div className="qr-stat-card">
          <div className="qr-stat-icon blue">✓</div>
          <div>
            <span>Active Prescriptions</span>
            <strong>{activeCount}</strong>
          </div>
        </div>

        <div className="qr-stat-card">
          <div className="qr-stat-icon purple">◷</div>
          <div>
            <span>Other Prescriptions</span>
            <strong>{otherCount}</strong>
          </div>
        </div>
      </div>

      <section className="qr-records-panel">
        <div className="qr-panel-heading">
          <div>
            <h2>Prescription QR Codes</h2>
            <p>
              Generate a QR code and find pharmacy branches with
              sufficient medicine stock.
            </p>
          </div>

          <span className="qr-record-count">
            {filteredPrescriptions.length} records
          </span>
        </div>

        <div className="qr-filters">
          <div className="qr-search">
            <span>⌕</span>
            <input
              type="search"
              placeholder="Search prescription number or diagnosis..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            value={selectedStatus}
            onChange={(event) => setSelectedStatus(event.target.value)}
            aria-label="Filter prescriptions by status"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="partial">Partially dispensed</option>
            <option value="dispensed">Fully dispensed</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
          </select>
        </div>

        {loading ? (
          <div className="qr-loading">
            <div className="qr-spinner" />
            <p>Loading your prescriptions...</p>
          </div>
        ) : filteredPrescriptions.length === 0 ? (
          <div className="qr-empty-state">
            <div className="qr-empty-icon">▦</div>
            <h3>
              {prescriptions.length === 0
                ? "No prescriptions yet"
                : "No matching prescriptions"}
            </h3>
            <p>
              {prescriptions.length === 0
                ? "Prescriptions issued by your doctor will appear here."
                : "Try changing your search or status filter."}
            </p>
          </div>
        ) : (
          <div className="qr-prescription-list">
            {filteredPrescriptions.map((prescription) => {
              const status = getStatus(prescription.status);
              const qrCode = generatedCodes[prescription.id];
              const isGenerating = generatingId === prescription.id;
              const isSearching = searchingId === prescription.id;
              const errorMessage = errors[prescription.id];
              const pharmacyError = pharmacyErrors[prescription.id];

              return (
                <article
                  className="qr-prescription-card"
                  key={prescription.id}
                >
                  <div className="qr-prescription-main">
                    <div className="qr-prescription-icon">▤</div>

                    <div className="qr-prescription-info">
                      <span className="qr-prescription-label">
                        PRESCRIPTION NUMBER
                      </span>

                      <h3>
                        {prescription.prescription_number || "Not assigned"}
                      </h3>

                      <p>
                        {prescription.diagnosis || "No diagnosis provided"}
                      </p>

                      <div className="qr-prescription-meta">
                        <span>
                          Issued: {formatDate(prescription.issued_at)}
                        </span>
                        <span>
                          Expires: {formatDate(prescription.expires_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="qr-prescription-side">
                    <span className={`qr-status ${status}`}>
                      {(prescription.status || "Unknown").replaceAll("_", " ")}
                    </span>

                    {isEligible(prescription.status) ? (
                      <div className="qr-action-area">
                        <button
                          type="button"
                          className="qr-generate-button"
                          onClick={() => handleGenerateQR(prescription)}
                          disabled={Boolean(generatingId)}
                        >
                          {isGenerating ? (
                            <>
                              <span className="qr-button-spinner" />
                              Generating...
                            </>
                          ) : (
                            <>
                              <span>▦</span>
                              {qrCode ? "Regenerate QR" : "Generate QR"}
                            </>
                          )}
                        </button>

                        {errorMessage && (
                          <p className="qr-error-message" role="alert">
                            {errorMessage}
                          </p>
                        )}

                        {qrCode && (
                          <div className="qr-generated-panel">
                            <img
                              src={qrCode.image}
                              alt="Prescription verification QR code"
                              className="qr-generated-image"
                            />

                            <strong>QR code ready</strong>

                            <small>
                              Expires: {formatDateTime(qrCode.expiresAt)}
                            </small>

                            <p>
                              Present this QR code at a participating pharmacy.
                            </p>

                            <button
                              type="button"
                              className="qr-find-button"
                              onClick={() =>
                                handleFindPharmacies(prescription)
                              }
                              disabled={Boolean(searchingId)}
                            >
                              {isSearching ? (
                                <>
                                  <span className="qr-button-spinner" />
                                  Finding pharmacies...
                                </>
                              ) : (
                                <>⌕ Find Available Pharmacies</>
                              )}
                            </button>

                            {pharmacyError && (
                              <p className="qr-error-message" role="alert">
                                {pharmacyError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="qr-not-ready">
                        <span className="qr-not-ready-icon">▦</span>
                        <div>
                          <strong>QR unavailable</strong>
                          <small>
                            This prescription is not eligible for QR generation.
                          </small>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="qr-instructions">
        <div className="qr-instructions-icon">i</div>
        <div>
          <h3>How prescription QR verification works</h3>
          <p>
            Generate a QR code for an eligible prescription and find
            participating pharmacy branches with sufficient stock.
            The pharmacy will separately scan the QR code to verify
            the prescription before dispensing.
          </p>
        </div>
      </section>

      {showPharmacyModal && activePharmacyData && (
        <div
          className="pharmacy-modal-overlay"
          onClick={() => setShowPharmacyModal(false)}
        >
          <section
            className="pharmacy-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pharmacy-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="pharmacy-modal-header">
              <div>
                <span className="pharmacy-modal-eyebrow">
                  PHARMACY AVAILABILITY
                </span>
                <h2 id="pharmacy-modal-title">
                  Available Pharmacies
                </h2>
                <p>Prescription: {activePrescriptionNumber}</p>
              </div>

              <button
                type="button"
                className="pharmacy-modal-close"
                onClick={() => setShowPharmacyModal(false)}
                aria-label="Close pharmacy results"
              >
                ×
              </button>
            </div>

            <div className="pharmacy-modal-summary">
              <strong>
                {activePharmacyData.matchedCount ??
                  activePharmacyData.matchedPharmacies.length}{" "}
                {activePharmacyData.matchedPharmacies.length === 1
                  ? "branch"
                  : "branches"}{" "}
                found
              </strong>
              <span>{activePharmacyData.message}</span>
            </div>

            {validMapPharmacies.length > 0 && (
              <div className="pharmacy-map-section">
                <div className="pharmacy-map-heading">
                  <div>
                    <h3>Pharmacy locations</h3>
                    <p>Choose a map marker to view branch details.</p>
                  </div>
                  <span>Map</span>
                </div>

                <MapContainer
                  center={[
                    Number(validMapPharmacies[0].latitude),
                    Number(validMapPharmacies[0].longitude),
                  ]}
                  zoom={14}
                  scrollWheelZoom={false}
                  className="pharmacy-map"
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />

                  <MapBounds pharmacies={validMapPharmacies} />

                  {validMapPharmacies.map((pharmacy) => (
                    <Marker
                      key={pharmacy.id}
                      position={[
                        Number(pharmacy.latitude),
                        Number(pharmacy.longitude),
                      ]}
                    >
                      <Popup>
                        <strong>{pharmacy.pharmacyName}</strong>
                        <br />
                        {pharmacy.branchName}
                        <br />
                        {pharmacy.address}, {pharmacy.city}
                      </Popup>
                    </Marker>
                  ))}
                </MapContainer>
              </div>
            )}

            {activePharmacyData.matchedPharmacies.length > 0 ? (
              <div className="pharmacy-modal-list">
                <h3 className="pharmacy-list-title">
                  Matching branches
                </h3>

                {activePharmacyData.matchedPharmacies.map((pharmacy) => {
                  const hasCoordinates =
                    Number.isFinite(Number(pharmacy.latitude)) &&
                    Number.isFinite(Number(pharmacy.longitude)) &&
                    pharmacy.latitude !== null &&
                    pharmacy.longitude !== null;

                  return (
                    <article
                      className="pharmacy-modal-card"
                      key={pharmacy.id}
                    >
                      <div className="pharmacy-card-heading">
                        <div className="pharmacy-brand-mark" aria-hidden="true">
                          <span>{(pharmacy.pharmacyName || "P").charAt(0).toUpperCase()}</span>
                        </div>

                        <div className="pharmacy-modal-info">
                          <h3>{pharmacy.pharmacyName || "Pharmacy"}</h3>
                          <span>{pharmacy.branchName || "Branch"}</span>
                        </div>

                        <span className="pharmacy-modal-available">
                          Matches prescription
                        </span>
                      </div>

                      <div className="pharmacy-card-details">
                        <div className="pharmacy-detail-row">
                          <span className="pharmacy-detail-icon" aria-hidden="true">⌖</span>
                          <div>
                            <strong>Branch address</strong>
                            <p>
                              {[pharmacy.address, pharmacy.city]
                                .filter(Boolean)
                                .join(", ") || "Address not provided"}
                            </p>
                          </div>
                        </div>

                        {pharmacy.phone && (
                          <div className="pharmacy-detail-row">
                            <span className="pharmacy-detail-icon" aria-hidden="true">☎</span>
                            <div>
                              <strong>Contact number</strong>
                              <p>
                                <a href={`tel:${String(pharmacy.phone).replace(/[^+\d]/g, "")}`}>
                                  {pharmacy.phone}
                                </a>
                              </p>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="pharmacy-card-actions">
                        {hasCoordinates ? (
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${pharmacy.latitude},${pharmacy.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="pharmacy-directions-link"
                          >
                            Get directions <span aria-hidden="true">→</span>
                          </a>
                        ) : (
                          <span className="pharmacy-no-coordinates">
                            Map location not available
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="pharmacy-modal-empty">
                <div className="pharmacy-empty-icon">⌕</div>
                <h3>No matching pharmacies found</h3>
                <p>
                  No approved pharmacy currently has all prescribed
                  medicines in sufficient quantities.
                </p>
              </div>
            )}

            <p className="pharmacy-modal-note">
              {activePharmacyData.note ||
                "Availability is not a reservation. Stock may change before you visit."}
            </p>

            <div className="pharmacy-modal-footer">
              <button
                type="button"
                onClick={() => setShowPharmacyModal(false)}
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

export default PatientQRCodes;
