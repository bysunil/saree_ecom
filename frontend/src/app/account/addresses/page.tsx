"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Pencil, Trash2, Plus, CheckCircle2, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useStore } from "@/context/StoreContext";

interface AddressItem {
  id: string;
  full_name: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state_code: string;
  pincode: string;
  is_default: boolean;
}

export default function SavedAddressesPage() {
  const router = useRouter();
  const { user, loadingUser } = useStore();
  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [stateCode, setStateCode] = useState("KA");
  const [pincode, setPincode] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    apiFetch<AddressItem[]>("/addresses")
      .then(setAddresses)
      .catch(() => setAddresses([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!loadingUser && !user) {
      router.push("/login?next=/account/addresses");
      return;
    }
    if (user) load();
  }, [user, loadingUser, router]);

  const resetForm = () => {
    setEditingId(null);
    setFullName(user?.full_name || "");
    setPhone(user?.phone || "");
    setLine1("");
    setLine2("");
    setCity("");
    setStateCode("KA");
    setPincode("");
    setIsDefault(addresses.length === 0);
    setError(null);
  };

  const openAdd = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (addr: AddressItem) => {
    setEditingId(addr.id);
    setFullName(addr.full_name);
    setPhone(addr.phone);
    setLine1(addr.line1);
    setLine2(addr.line2 || "");
    setCity(addr.city);
    setStateCode(addr.state_code);
    setPincode(addr.pincode);
    setIsDefault(addr.is_default);
    setError(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      full_name: fullName.trim(),
      phone: phone.trim(),
      line1: line1.trim(),
      line2: line2.trim() || null,
      city: city.trim(),
      state_code: stateCode.trim().toUpperCase(),
      pincode: pincode.trim(),
      is_default: isDefault,
    };
    try {
      if (editingId) {
        await apiFetch(`/addresses/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/addresses", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setShowForm(false);
      setEditingId(null);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save address");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/addresses/${id}`, { method: "DELETE" });
    load();
  };

  const handleSetDefault = async (addr: AddressItem) => {
    await apiFetch(`/addresses/${addr.id}`, {
      method: "PUT",
      body: JSON.stringify({
        full_name: addr.full_name,
        phone: addr.phone,
        line1: addr.line1,
        line2: addr.line2 || null,
        city: addr.city,
        state_code: addr.state_code,
        pincode: addr.pincode,
        is_default: true,
      }),
    });
    load();
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-outline-subtle pb-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon">
            Saved Addresses
          </h1>
          <p className="text-xs text-muted-bronze mt-1">
            Manage delivery addresses for insured handloom shipping.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold hover:bg-deep-maroon transition"
        >
          <Plus className="w-4 h-4" />
          Add New Address
        </button>
      </div>

      {showForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? "Edit Address" : "Add Delivery Address"}
          onClick={() => setShowForm(false)}
          className="fixed inset-0 z-[70] bg-charcoal-ink/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSave}
            className="bg-sandstone-card border border-outline-subtle rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-outline-subtle pb-2.5">
              <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                {editingId ? "Edit Address" : "Add Delivery Address"}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Close address form"
                className="h-8 w-8 flex items-center justify-center rounded-full hover:bg-ivory-silk text-charcoal-ink transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

          <p className="text-[11px] text-muted-bronze">
            Fields marked <span className="text-error font-semibold">*</span> are mandatory.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">
                Full Name <span className="text-error">*</span>
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">
                Phone <span className="text-error">*</span>
              </label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">
                Address Line 1 <span className="text-error">*</span>
              </label>
              <input
                required
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                placeholder="House / Flat, Street, Landmark"
                className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Address Line 2 (Optional)</label>
              <input
                value={line2}
                onChange={(e) => setLine2(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">
                City <span className="text-error">*</span>
              </label>
              <input
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-medium mb-1">
                  State Code <span className="text-error">*</span>
                </label>
                <input
                  required
                  maxLength={5}
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value.toUpperCase())}
                  placeholder="KA"
                  className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk uppercase"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">
                  Pincode <span className="text-error">*</span>
                </label>
                <input
                  required
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="560001"
                  className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk"
                />
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="accent-kanjeevaram-maroon"
            />
            <span>Set as default delivery address</span>
          </label>

          {error && <p className="text-kanjeevaram-maroon font-medium">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-subtle">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded border border-outline-strong text-charcoal-ink hover:bg-ivory-silk transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-kanjeevaram-maroon text-ivory-silk rounded font-semibold hover:bg-deep-maroon disabled:opacity-60"
            >
              {saving ? "Saving..." : editingId ? "Update Address" : "Save Address"}
            </button>
          </div>
          </form>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted-bronze">Loading saved addresses...</p>
      ) : addresses.length === 0 ? (
        <div className="p-10 bg-sandstone-card border border-outline-subtle rounded-xl text-center space-y-3">
          <MapPin className="w-8 h-8 text-kanjeevaram-maroon mx-auto" />
          <p className="font-serif text-2xl text-kanjeevaram-maroon">No saved addresses yet</p>
          <p className="text-xs text-muted-bronze">
            Add a delivery address for faster insured checkout.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className={`p-5 rounded-xl border space-y-3 text-xs ${
                addr.is_default
                  ? "bg-sandstone-card border-kanjeevaram-maroon"
                  : "bg-sandstone-card border-outline-subtle"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-serif text-lg font-bold text-kanjeevaram-maroon">
                    {addr.full_name}
                  </p>
                  <p className="text-muted-bronze">{addr.phone}</p>
                </div>
                {addr.is_default && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-kanjeevaram-maroon text-ivory-silk text-[10px] font-semibold">
                    <CheckCircle2 className="w-3 h-3" />
                    Default
                  </span>
                )}
              </div>

              <div className="text-charcoal-ink leading-relaxed">
                <p>{addr.line1}</p>
                {addr.line2 && <p>{addr.line2}</p>}
                <p>
                  {addr.city}, {addr.state_code} - {addr.pincode}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-subtle">
                <button
                  type="button"
                  onClick={() => openEdit(addr)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-antique-gold text-kanjeevaram-maroon hover:bg-parchment-hover"
                >
                  <Pencil className="w-3 h-3" />
                  Edit
                </button>
                {!addr.is_default && (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(addr)}
                    className="px-2.5 py-1 rounded border border-outline-subtle text-charcoal-ink hover:bg-parchment-hover"
                  >
                    Set Default
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(addr.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-error/40 text-error hover:bg-error hover:text-on-error transition ml-auto"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
