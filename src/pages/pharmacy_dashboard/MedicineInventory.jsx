
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import "./MedicineInventory.css";

const LOW_STOCK_LIMIT = 10;

function MedicineInventory({ pharmacyId, onInventoryChange }) {
  const [inventory, setInventory] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  const [form, setForm] = useState({
    medicineId: "",
    quantity: "",
  });

  const loadInventory = async () => {
    if (!pharmacyId) return;

    setLoading(true);
    setError("");
    setNotice("");

    try {
      const [inventoryResult, medicineResult] = await Promise.all([
        supabase
          .from("inventory")
          .select("id, pharmacy_id, medicine_id, quantity, updated_at")
          .eq("pharmacy_id", pharmacyId)
          .order("updated_at", { ascending: false }),

        supabase
          .from("medicines")
          .select(
            "id, name, generic_name, brand_name, dosage, dosage_form, description"
          )
          .order("name", { ascending: true }),
      ]);

      if (inventoryResult.error) throw inventoryResult.error;
      if (medicineResult.error) throw medicineResult.error;

      const medicineMap = new Map(
        (medicineResult.data || []).map((medicine) => [
          medicine.id,
          medicine,
        ])
      );

      const inventoryRows = (inventoryResult.data || []).map((item) => ({
        ...item,
        medicine: medicineMap.get(item.medicine_id) || null,
      }));

      setInventory(inventoryRows);
      setMedicines(medicineResult.data || []);
    } catch (err) {
      console.error("Medicine inventory loading error:", err);
      setError(err.message || "Unable to load medicine inventory.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
    // Load again when the selected pharmacy changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pharmacyId]);

  const totalUnits = useMemo(
    () =>
      inventory.reduce(
        (total, item) => total + Number(item.quantity || 0),
        0
      ),
    [inventory]
  );

  const lowStockCount = useMemo(
    () =>
      inventory.filter(
        (item) => Number(item.quantity) <= LOW_STOCK_LIMIT
      ).length,
    [inventory]
  );

  const filteredInventory = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return inventory;

    return inventory.filter((item) => {
      const medicine = item.medicine || {};

      return [
        medicine.name,
        medicine.generic_name,
        medicine.brand_name,
        medicine.dosage,
        medicine.dosage_form,
      ]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(term));
    });
  }, [inventory, search]);

  const availableMedicines = useMemo(() => {
    const existingMedicineIds = new Set(
      inventory.map((item) => item.medicine_id)
    );

    return medicines.filter(
      (medicine) => !existingMedicineIds.has(medicine.id)
    );
  }, [inventory, medicines]);

  const openAddModal = () => {
    setEditingItem(null);
    setForm({ medicineId: "", quantity: "" });
    setError("");
    setNotice("");
    setShowModal(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setForm({
      medicineId: item.medicine_id,
      quantity: String(item.quantity),
    });
    setError("");
    setNotice("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;
    setShowModal(false);
    setEditingItem(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!pharmacyId) {
      setError("Your pharmacy account could not be identified.");
      return;
    }

    const quantity = Number(form.quantity);

    if (!Number.isInteger(quantity) || quantity < 0) {
      setError("Enter a valid whole-number stock quantity.");
      return;
    }

    if (!editingItem && !form.medicineId) {
      setError("Please select a medicine.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      if (editingItem) {
        const { error: updateError } = await supabase
          .from("inventory")
          .update({
            quantity,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingItem.id)
          .eq("pharmacy_id", pharmacyId);

        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase
          .from("inventory")
          .insert({
            pharmacy_id: pharmacyId,
            medicine_id: form.medicineId,
            quantity,
          });

        if (insertError) throw insertError;
      }

      setShowModal(false);
      setEditingItem(null);
      setNotice(
        editingItem
          ? "Stock quantity updated successfully."
          : "Medicine added to your inventory."
      );

      await loadInventory();
      onInventoryChange?.();
    } catch (err) {
      console.error("Medicine inventory save error:", err);

      if (err.code === "23505") {
        setError("This medicine is already in your inventory.");
      } else {
        setError(
          err.message ||
            "Unable to save the inventory change. Check your database permissions."
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const formatMedicineDetails = (medicine) => {
    if (!medicine) return "Medicine details unavailable";

    return [
      medicine.generic_name,
      medicine.dosage,
      medicine.dosage_form,
    ]
      .filter(Boolean)
      .join(" · ") || "No additional details";
  };

  return (
    <section className="mi-page">
      <div className="mi-page-heading">
        <div>
          <span className="pd-eyebrow">PHARMACY MANAGEMENT</span>
          <h1>Medicine Inventory</h1>
          <p>Manage the medicines and stock quantities in this branch.</p>
        </div>

        <button className="mi-primary-button" onClick={openAddModal}>
          <span>＋</span> Add medicine
        </button>
      </div>

      {error && !showModal && (
        <div className="mi-alert mi-alert-error" role="alert">
          <strong>Unable to complete the request</strong>
          <p>{error}</p>
          <button onClick={loadInventory}>Try again</button>
        </div>
      )}

      {notice && (
        <div className="mi-alert mi-alert-success" role="status">
          {notice}
          <button onClick={() => setNotice("")} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      <div className="mi-stats">
        <article className="mi-stat-card">
          <div className="mi-stat-icon green">▤</div>
          <span>MEDICINES IN INVENTORY</span>
          <strong>{loading ? "..." : inventory.length}</strong>
          <p>Registered medicines in this branch</p>
        </article>

        <article className="mi-stat-card">
          <div className="mi-stat-icon blue">＋</div>
          <span>TOTAL STOCK UNITS</span>
          <strong>{loading ? "..." : totalUnits.toLocaleString("en-PH")}</strong>
          <p>Combined quantity across medicines</p>
        </article>

        <article className="mi-stat-card">
          <div className="mi-stat-icon orange">!</div>
          <span>LOW STOCK</span>
          <strong>{loading ? "..." : lowStockCount}</strong>
          <p>Medicines with 10 units or fewer</p>
        </article>
      </div>

      <div className="mi-inventory-panel">
        <div className="mi-panel-heading">
          <div>
            <h2>Stock Overview</h2>
            <p>Medicines registered under your pharmacy branch.</p>
          </div>

          <span className="mi-record-count">
            {inventory.length} {inventory.length === 1 ? "medicine" : "medicines"}
          </span>
        </div>

        <div className="mi-toolbar">
          <div className="mi-search">
            <span>⌕</span>
            <input
              type="search"
              placeholder="Search medicine, generic or brand name..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <button
            className="mi-refresh-button"
            onClick={loadInventory}
            disabled={loading}
          >
            ↻ Refresh
          </button>
        </div>

        {loading ? (
          <div className="mi-empty-state">
            <div className="pd-spinner" />
            <h3>Loading inventory...</h3>
            <p>Please wait while we retrieve your medicine stocks.</p>
          </div>
        ) : filteredInventory.length === 0 ? (
          <div className="mi-empty-state">
            <div className="mi-empty-icon">▤</div>
            <h3>
              {search
                ? "No matching medicines found"
                : "No medicines in inventory yet"}
            </h3>
            <p>
              {search
                ? "Try another medicine name or clear your search."
                : "Add a medicine from the shared catalog to start managing your stock."}
            </p>

            {!search && (
              <button className="mi-primary-button" onClick={openAddModal}>
                ＋ Add your first medicine
              </button>
            )}
          </div>
        ) : (
          <div className="mi-table-wrap">
            <table className="mi-table">
              <thead>
                <tr>
                  <th>MEDICINE</th>
                  <th>GENERIC / DETAILS</th>
                  <th>STOCK QUANTITY</th>
                  <th>STATUS</th>
                  <th>LAST UPDATED</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {filteredInventory.map((item) => {
                  const medicine = item.medicine;
                  const quantity = Number(item.quantity);
                  const isLowStock = quantity <= LOW_STOCK_LIMIT;

                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="mi-medicine-name">
                          <strong>
                            {medicine?.name || "Unknown medicine"}
                          </strong>
                          <span>
                            {medicine?.brand_name || "No brand specified"}
                          </span>
                        </div>
                      </td>

                      <td>
                        <span className="mi-medicine-details">
                          {formatMedicineDetails(medicine)}
                        </span>
                      </td>

                      <td>
                        <strong className="mi-quantity">
                          {quantity.toLocaleString("en-PH")}
                        </strong>
                      </td>

                      <td>
                        <span
                          className={`mi-stock-status ${
                            isLowStock ? "low" : "available"
                          }`}
                        >
                          {isLowStock ? "Low stock" : "In stock"}
                        </span>
                      </td>

                      <td>
                        <span className="mi-updated">
                          {new Date(item.updated_at).toLocaleDateString(
                            "en-PH",
                            {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            }
                          )}
                        </span>
                      </td>

                      <td>
                        <button
                          className="mi-edit-button"
                          onClick={() => openEditModal(item)}
                        >
                          Update stock
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div
          className="mi-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <section
            className="mi-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mi-modal-title"
          >
            <div className="mi-modal-heading">
              <div>
                <span className="pd-eyebrow">
                  INVENTORY MANAGEMENT
                </span>
                <h2 id="mi-modal-title">
                  {editingItem ? "Update stock" : "Add medicine"}
                </h2>
                <p>
                  {editingItem
                    ? "Enter the current physical stock quantity."
                    : "Select a medicine from the existing catalog."}
                </p>
              </div>

              <button
                className="mi-modal-close"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              {!editingItem && (
                <label className="mi-form-field">
                  <span>Medicine</span>
                  <select
                    value={form.medicineId}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        medicineId: event.target.value,
                      }))
                    }
                    required
                  >
                    <option value="">Select a medicine</option>
                    {availableMedicines.map((medicine) => (
                      <option key={medicine.id} value={medicine.id}>
                        {medicine.name}
                        {medicine.dosage ? ` — ${medicine.dosage}` : ""}
                      </option>
                    ))}
                  </select>

                  {availableMedicines.length === 0 && (
                    <small>
                      All medicines in the catalog are already in this
                      inventory.
                    </small>
                  )}
                </label>
              )}

              {editingItem && (
                <div className="mi-selected-medicine">
                  <span>Selected medicine</span>
                  <strong>
                    {editingItem.medicine?.name || "Unknown medicine"}
                  </strong>
                  <small>
                    {formatMedicineDetails(editingItem.medicine)}
                  </small>
                </div>
              )}

              <label className="mi-form-field">
                <span>Stock quantity</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Enter quantity"
                  value={form.quantity}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      quantity: event.target.value,
                    }))
                  }
                  required
                />
                <small>
                  Enter the actual physical quantity available in this branch.
                </small>
              </label>

              {error && (
                <div className="mi-modal-error" role="alert">
                  {error}
                </div>
              )}

              <div className="mi-modal-actions">
                <button
                  type="button"
                  className="mi-cancel-button"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="mi-primary-button"
                  disabled={
                    saving ||
                    (!editingItem && availableMedicines.length === 0)
                  }
                >
                  {saving
                    ? "Saving..."
                    : editingItem
                      ? "Save changes"
                      : "Add to inventory"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

export default MedicineInventory;
