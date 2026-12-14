
import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { supabase } from "../../lib/supabase";
import "./PharmacyQRScanner.css";

function PharmacyQRScanner({ onNavigate }) {
  const scannerRef = useRef(null);
  const processingRef = useRef(false);

  const [pharmacyId, setPharmacyId] = useState("");
  const [pharmacyName, setPharmacyName] = useState("");
  const [loadingPharmacy, setLoadingPharmacy] = useState(true);
  const [pharmacyError, setPharmacyError] = useState("");
  const [manualToken, setManualToken] = useState("");
  const [detectedToken, setDetectedToken] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isDispensing, setIsDispensing] = useState(false);
  const [result, setResult] = useState(null);
  const [cameraError, setCameraError] = useState("");
  const [dispenseQuantities, setDispenseQuantities] = useState({});
  const [dispenseNotes, setDispenseNotes] = useState("");
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [dispenseNotice, setDispenseNotice] = useState("");

  const stopScanner = async () => {
    const scanner = scannerRef.current;

    if (!scanner) return;

    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }

      scanner.clear();
    } catch (error) {
      console.error("Unable to stop scanner:", error);
    }

    scannerRef.current = null;
    setIsScanning(false);
  };

  useEffect(() => {
    return () => {
      const scanner = scannerRef.current;

      if (scanner?.isScanning) {
        scanner.stop()
          .then(() => scanner.clear())
          .catch((error) => {
            console.error("Scanner cleanup failed:", error);
          });
      }
    };
  }, []);

  // Automatically identify the approved pharmacy branch for the logged-in user.
  useEffect(() => {
    let isMounted = true;

    const loadPharmacy = async () => {
      setLoadingPharmacy(true);
      setPharmacyError("");
      setPharmacyId("");
      setPharmacyName("");

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          throw new Error("Please log in to your pharmacy account.");
        }

        const { data: pharmacy, error: pharmacyQueryError } = await supabase
          .from("pharmacies")
          .select("id, pharmacy_name, branch_name, verification_status")
          .eq("owner_id", user.id)
          .eq("verification_status", "approved")
          .limit(1)
          .maybeSingle();

        if (pharmacyQueryError) throw pharmacyQueryError;

        if (!pharmacy) {
          throw new Error(
            "No approved pharmacy branch was found for your account. Please check your pharmacy registration status."
          );
        }

        if (isMounted) {
          setPharmacyId(pharmacy.id);
          setPharmacyName(
            [pharmacy.pharmacy_name, pharmacy.branch_name]
              .filter(Boolean)
              .join(" - ")
          );
        }
      } catch (error) {
        console.error("Pharmacy account loading error:", error);
        if (isMounted) {
          setPharmacyError(
            error.message || "Unable to identify your pharmacy account."
          );
        }
      } finally {
        if (isMounted) setLoadingPharmacy(false);
      }
    };

    loadPharmacy();

    return () => {
      isMounted = false;
    };
  }, []);

  const verifyToken = async (rawToken) => {
    const token = rawToken.trim();

    if (!/^[a-f0-9]{64}$/i.test(token)) {
      setResult({
        type: "error",
        message:
          "Invalid QR code. The QR code does not contain a valid prescription token.",
      });
      return;
    }

    if (!pharmacyId.trim()) {
      setResult({
        type: "error",
        message:
          pharmacyError ||
          "Your pharmacy account could not be identified. Please reload the page and try again.",
      });
      return;
    }

    setIsVerifying(true);
    setResult(null);
    setDetectedToken(token);
    setDispenseNotice("");
    setDispenseQuantities({});

    try {
      const { data, error } = await supabase.functions.invoke(
        "verify-prescription-qr",
        {
          body: {
            token,
            pharmacyId: pharmacyId.trim(),
          },
        }
      );

      if (error) {
        let message = error.message || "Unable to verify prescription.";

        try {
          const details = await error.context?.clone().json();

          if (details?.error) {
            message = details.error;
          }
        } catch {
          // Keep the original error message.
        }

        setResult({
          type: "error",
          message,
        });

        return;
      }

      if (!data?.valid) {
        setResult({
          type: "error",
          message: data?.message || data?.error ||
            "Prescription could not be verified.",
        });

        return;
      }

      setResult({
        type: "success",
        data,
      });
    } catch (error) {
      console.error("Prescription verification failed:", error);

      setResult({
        type: "error",
        message: "An unexpected error occurred. Please try again.",
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleQrDetected = async (decodedText) => {
    if (processingRef.current) return;

    processingRef.current = true;

    await stopScanner();
    await verifyToken(decodedText);
  };

  const startScanner = async () => {
    setCameraError("");
    setResult(null);
    setDetectedToken("");
    setDispenseNotice("");
    processingRef.current = false;

    try {
      const scanner = new Html5Qrcode("medqr-reader");
      scannerRef.current = scanner;

      const cameras = await Html5Qrcode.getCameras();

      if (!cameras || cameras.length === 0) {
        throw new Error("No camera was found on this device.");
      }

      const camera =
        cameras.find((item) =>
          /back|rear|environment/i.test(item.label)
        ) || cameras[0];

      await scanner.start(
        camera.id,
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1,
        },
        handleQrDetected,
        () => {}
      );

      setIsScanning(true);
    } catch (error) {
      console.error("Camera error:", error);

      scannerRef.current = null;
      setIsScanning(false);

      setCameraError(
        error.message ||
          "Unable to access the camera. Check your browser permissions."
      );
    }
  };

  const handleManualVerification = async (event) => {
    event.preventDefault();
    await verifyToken(manualToken);
  };

  const resetVerification = () => {
    setResult(null);
    setManualToken("");
    setDetectedToken("");
    setCameraError("");
    setDispenseQuantities({});
    setDispenseNotes("");
    setShowConfirmation(false);
    setDispenseNotice("");
    processingRef.current = false;
  };

  const prescription = result?.data?.prescription;

  const handleQuantityChange = (itemId, value) => {
    const quantity = value === "" ? 0 : Number(value);

    setDispenseQuantities((previous) => ({
      ...previous,
      [itemId]: quantity,
    }));
  };

  const selectedItems = (prescription?.items ?? [])
    .filter((item) => Number(dispenseQuantities[item.id] || 0) > 0)
    .map((item) => ({
      ...item,
      selectedQuantity: Number(dispenseQuantities[item.id]),
    }));

  const validateDispensing = () => {
    if (!selectedItems.length) {
      return "Enter a quantity for at least one medicine.";
    }

    for (const item of selectedItems) {
      if (
        !Number.isSafeInteger(item.selectedQuantity) ||
        item.selectedQuantity <= 0
      ) {
        return `Enter a valid whole-number quantity for ${item.medicineName}.`;
      }

      if (!item.inventoryLinked) {
        return `${item.medicineName} is not linked to the medicine inventory catalog.`;
      }

      if (item.selectedQuantity > item.remainingQuantity) {
        return `Quantity for ${item.medicineName} exceeds the remaining prescribed quantity.`;
      }

      if (item.selectedQuantity > item.availableStock) {
        return `Quantity for ${item.medicineName} exceeds available pharmacy stock.`;
      }
    }

    return "";
  };

  const openDispenseConfirmation = () => {
    const validationMessage = validateDispensing();

    if (validationMessage) {
      setDispenseNotice(validationMessage);
      return;
    }

    setDispenseNotice("");
    setShowConfirmation(true);
  };

  const confirmDispensing = async () => {
    if (!detectedToken || !pharmacyId.trim()) {
      setDispenseNotice(
        "Missing QR token or pharmacy ID. Please verify the prescription again."
      );
      setShowConfirmation(false);
      return;
    }

    const validationMessage = validateDispensing();

    if (validationMessage) {
      setDispenseNotice(validationMessage);
      setShowConfirmation(false);
      return;
    }

    setIsDispensing(true);
    setDispenseNotice("");

    try {
      const requestItems = selectedItems.map((item) => ({
        prescriptionItemId: item.id,
        quantity: item.selectedQuantity,
      }));

      const { data, error } = await supabase.functions.invoke(
        "dispense-prescription",
        {
          body: {
            token: detectedToken,
            pharmacyId: pharmacyId.trim(),
            items: requestItems,
            notes: dispenseNotes.trim() || null,
          },
        }
      );

      if (error || !data?.success) {
        let message =
          data?.message ||
          error?.message ||
          "Unable to complete dispensing.";

        try {
          const details = await error?.context?.clone().json();

          if (details?.message) {
            message = details.message;
          }
        } catch {
          // Keep the available error message.
        }

        setDispenseNotice(message);
        setShowConfirmation(false);
        return;
      }

      const transaction = data.data;

      const updatedItems = prescription.items.map((item) => {
        const selected = requestItems.find(
          (requestItem) => requestItem.prescriptionItemId === item.id
        );

        const quantityDispensed = selected?.quantity ?? 0;

        const newDispensedQuantity =
          item.dispensedQuantity + quantityDispensed;

        const newRemainingQuantity = Math.max(
          0,
          item.prescribedQuantity - newDispensedQuantity
        );

        const newAvailableStock = Math.max(
          0,
          item.availableStock - quantityDispensed
        );

        return {
          ...item,
          dispensedQuantity: newDispensedQuantity,
          remainingQuantity: newRemainingQuantity,
          availableStock: newAvailableStock,
          maxDispensableQuantity: Math.min(
            newRemainingQuantity,
            newAvailableStock
          ),
        };
      });

      setResult((previous) => ({
        ...previous,
        data: {
          ...previous.data,
          prescription: {
            ...previous.data.prescription,
            status: transaction?.status || "partially_dispensed",
            items: updatedItems,
          },
        },
      }));

      setDispenseQuantities({});
      setDispenseNotes("");
      setShowConfirmation(false);

      setDispenseNotice(
        transaction?.message || "Dispensing completed successfully."
      );
    } catch (error) {
      console.error("Dispensing failed:", error);

      setDispenseNotice(
        "An unexpected error occurred. Check the prescription and dispensing records before retrying."
      );
      setShowConfirmation(false);
    } finally {
      setIsDispensing(false);
    }
  };

  return (
    <div className="pharmacy-scanner-page">
      <header className="scanner-header">
        <div>
          <button
            type="button"
            className="scanner-back-button"
            onClick={() => onNavigate?.("welcome")}
          >
            ← Back
          </button>

          <p className="scanner-eyebrow">PHARMACY PORTAL</p>
          <h1>Prescription Verification</h1>
          <p className="scanner-subtitle">
            Scan a patient's MedQR code to check prescription validity.
          </p>
        </div>

        <div className="scanner-header-icon">⌗</div>
      </header>

      <main className="scanner-content">
        <section className="scanner-instructions">
          <div className="scanner-step-number">01</div>
          <div>
            <h2>Pharmacy account</h2>
            {loadingPharmacy ? (
              <p>Identifying your approved pharmacy branch...</p>
            ) : pharmacyId ? (
              <p>
                Connected to <strong>{pharmacyName || "Your pharmacy branch"}</strong>.
                QR verification will use this registered branch automatically.
              </p>
            ) : (
              <p>
                Your pharmacy branch could not be identified. Please contact
                your administrator or reload the page.
              </p>
            )}
          </div>
        </section>

        {pharmacyError && (
          <div className="scanner-message scanner-error" role="alert">
            {pharmacyError}
          </div>
        )}

        <section className="scanner-card">
          <div className="scanner-card-heading">
            <div>
              <span className="scanner-step-label">02 · SCAN QR CODE</span>
              <h2>Scan prescription</h2>
              <p>Position the patient's QR code inside the camera frame.</p>
            </div>

            <span className="scanner-status">
              {isScanning ? "Camera active" : "Camera inactive"}
            </span>
          </div>

          <div className="scanner-camera-area">
            <div id="medqr-reader"></div>

            {!isScanning && (
              <div className="scanner-camera-placeholder">
                <div className="scanner-camera-symbol">⌗</div>
                <strong>Camera preview</strong>
                <span>Start the camera to scan a prescription QR code.</span>
              </div>
            )}
          </div>

          {cameraError && (
            <div className="scanner-message scanner-error">
              {cameraError}
            </div>
          )}

          <div className="scanner-actions">
            {!isScanning ? (
              <button
                type="button"
                className="scanner-primary-button"
                onClick={startScanner}
                disabled={loadingPharmacy || !pharmacyId || isVerifying || isDispensing}
              >
                {loadingPharmacy ? "Loading pharmacy..." : "Start camera"}
              </button>
            ) : (
              <button
                type="button"
                className="scanner-secondary-button"
                onClick={stopScanner}
              >
                Stop camera
              </button>
            )}
          </div>
        </section>

        <section className="scanner-manual-section">
          <h2>Or enter QR token manually</h2>
          <p>
            This option is useful for development and testing when a camera
            is unavailable.
          </p>

          <form onSubmit={handleManualVerification}>
            <label htmlFor="manual-token">QR token</label>
            <input
              id="manual-token"
              type="text"
              placeholder="Enter the 64-character QR token"
              value={manualToken}
              onChange={(event) => setManualToken(event.target.value)}
            />

            <button
              type="submit"
              className="scanner-primary-button"
              disabled={loadingPharmacy || !pharmacyId || isVerifying || isDispensing}
            >
              {isVerifying ? "Verifying..." : "Verify prescription"}
            </button>
          </form>
        </section>

        {isVerifying && (
          <div className="scanner-message scanner-loading">
            Verifying prescription. Please wait...
          </div>
        )}

        {result?.type === "error" && (
          <section className="scanner-result scanner-result-error">
            <h2>Verification unsuccessful</h2>
            <p>{result.message}</p>

            <button
              type="button"
              className="scanner-secondary-button"
              onClick={resetVerification}
            >
              Try again
            </button>
          </section>
        )}

        {result?.type === "success" && prescription && (
          <section className="scanner-result scanner-result-success">
            <div className="verification-success-heading">
              <span>✓</span>
              <div>
                <h2>Prescription verified</h2>
                <p>{result.data.message}</p>
              </div>
            </div>

            <div className="verification-details">
              <div>
                <span>Prescription number</span>
                <strong>{prescription.prescriptionNumber}</strong>
              </div>

              <div>
                <span>Patient name</span>
                <strong>{prescription.patientName}</strong>
              </div>

              <div>
                <span>Prescription status</span>
                <strong className="prescription-status-value">
                  {prescription.status.replaceAll("_", " ")}
                </strong>
              </div>

              <div>
                <span>Issued date</span>
                <strong>
                  {prescription.issuedAt
                    ? new Date(prescription.issuedAt).toLocaleDateString()
                    : "Not available"}
                </strong>
              </div>

              <div>
                <span>Expires</span>
                <strong>
                  {prescription.expiresAt
                    ? new Date(prescription.expiresAt).toLocaleDateString()
                    : "No expiration date"}
                </strong>
              </div>
            </div>

            <div className="dispensing-section-heading">
              <div>
                <h3>Prescribed medicines</h3>
                <p>
                  Review the available stock and enter the quantity to dispense.
                </p>
              </div>
              <span className="dispensing-count">
                {prescription.items.length}{" "}
                {prescription.items.length === 1 ? "item" : "items"}
              </span>
            </div>

            <div className="verified-medicine-list">
              {prescription.items.map((item) => {
                const maximum = item.maxDispensableQuantity ?? 0;
                const selectedQuantity = dispenseQuantities[item.id] ?? 0;

                return (
                  <article key={item.id} className="verified-medicine">
                    <div className="medicine-title-row">
                      <strong>{item.medicineName}</strong>
                      {item.remainingQuantity === 0 ? (
                        <span className="medicine-stock-badge stock-complete">
                          Fully dispensed
                        </span>
                      ) : maximum > 0 ? (
                        <span className="medicine-stock-badge stock-available">
                          Available
                        </span>
                      ) : (
                        <span className="medicine-stock-badge stock-unavailable">
                          Unavailable
                        </span>
                      )}
                    </div>

                    <p>{item.dosage} · {item.frequency}</p>
                    <p>Duration: {item.duration || "Not specified"}</p>

                    <div className="medicine-quantity-grid">
                      <div>
                        <span>Prescribed</span>
                        <strong>{item.prescribedQuantity}</strong>
                      </div>
                      <div>
                        <span>Already dispensed</span>
                        <strong>{item.dispensedQuantity}</strong>
                      </div>
                      <div>
                        <span>Remaining</span>
                        <strong>{item.remainingQuantity}</strong>
                      </div>
                      <div>
                        <span>Pharmacy stock</span>
                        <strong>{item.availableStock ?? 0}</strong>
                      </div>
                    </div>

                    {!item.inventoryLinked && (
                      <p className="medicine-warning">
                        This prescription item is not linked to a medicine
                        in the inventory catalog.
                      </p>
                    )}

                    {item.remainingQuantity > 0 && item.inventoryLinked && (
                      <div className="medicine-dispense-control">
                        <label htmlFor={`dispense-${item.id}`}>
                          Quantity to dispense
                        </label>
                        <div className="medicine-input-row">
                          <input
                            id={`dispense-${item.id}`}
                            type="number"
                            min="0"
                            max={maximum}
                            step="1"
                            value={selectedQuantity}
                            onChange={(event) =>
                              handleQuantityChange(item.id, event.target.value)
                            }
                            disabled={maximum === 0 || isDispensing}
                          />
                          <span>Maximum: {maximum}</span>
                        </div>
                      </div>
                    )}

                    {item.instructions && (
                      <p>Instructions: {item.instructions}</p>
                    )}
                  </article>
                );
              })}
            </div>

            <div className="dispensing-notes">
              <label htmlFor="dispense-notes">
                Dispensing notes <span>(optional)</span>
              </label>
              <textarea
                id="dispense-notes"
                rows="3"
                maxLength="1000"
                placeholder="Add notes about this dispensing..."
                value={dispenseNotes}
                onChange={(event) => setDispenseNotes(event.target.value)}
                disabled={isDispensing}
              />
            </div>

            {dispenseNotice && (
              <div
                className={`scanner-message ${
                  dispenseNotice.toLowerCase().includes("success")
                    ? "dispensing-success-message"
                    : "scanner-error"
                }`}
              >
                {dispenseNotice}
              </div>
            )}

            {prescription.status !== "fully_dispensed" &&
              prescription.items.some(
                (item) => item.remainingQuantity > 0 && item.inventoryLinked
              ) && (
                <div className="dispensing-action-area">
                  <button
                    type="button"
                    className="scanner-primary-button dispensing-submit-button"
                    onClick={openDispenseConfirmation}
                    disabled={isDispensing || isVerifying}
                  >
                    Review dispensing
                  </button>
                  <p>
                    Stock and remaining quantities will be checked again by
                    the server before dispensing is recorded.
                  </p>
                </div>
              )}

            {prescription.status === "fully_dispensed" && (
              <div className="dispensing-complete-message">
                This prescription has been fully dispensed.
              </div>
            )}

            <button
              type="button"
              className="scanner-secondary-button scanner-reset-button"
              onClick={resetVerification}
              disabled={isDispensing}
            >
              Scan another prescription
            </button>
          </section>
        )}
      </main>

      {showConfirmation && (
        <div
          className="dispense-modal-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isDispensing) {
              setShowConfirmation(false);
            }
          }}
        >
          <section
            className="dispense-confirmation-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dispense-confirmation-title"
          >
            <div className="dispense-modal-icon">✓</div>

            <h2 id="dispense-confirmation-title">
              Confirm dispensing
            </h2>
            <p className="dispense-modal-description">
              Review the quantities before recording this transaction.
            </p>

            <div className="dispense-confirmation-list">
              {selectedItems.map((item) => (
                <div key={item.id} className="dispense-confirmation-item">
                  <span>{item.medicineName}</span>
                  <strong>{item.selectedQuantity} units</strong>
                </div>
              ))}
            </div>

            <div className="dispense-confirmation-warning">
              Confirming will deduct the selected quantities from this
              pharmacy's inventory and save the dispensing records.
            </div>

            <div className="dispense-modal-actions">
              <button
                type="button"
                className="scanner-secondary-button"
                onClick={() => setShowConfirmation(false)}
                disabled={isDispensing}
              >
                Go back
              </button>

              <button
                type="button"
                className="scanner-primary-button"
                onClick={confirmDispensing}
                disabled={isDispensing}
              >
                {isDispensing ? "Processing..." : "Confirm dispensing"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default PharmacyQRScanner;
