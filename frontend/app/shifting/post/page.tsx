"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import { type ShiftingListing, vehicleLabel } from "@/components/ShiftingCard";
import { CloseIcon, ImageIcon, LockIcon } from "@/components/icons";
import { Alert, Field, Spinner, btn, card, input } from "@/components/ui";
import { ApiError, api, compressImage } from "@/lib/api";
import { areaOptions, useAreas } from "@/lib/areas";
import { useAuth } from "@/lib/auth";

const VEHICLES = ["mini_pickup", "covered_van", "medium_truck", "large_truck"] as const;

const empty = {
  vehicle_type: "mini_pickup",
  capacity_ton: "1",
  vehicle_reg_no: "",
  helper_available: true,
  area_id: "",
  title: "",
  description: "",
  base_fare: "",
  contact_phone: "",
  images: [] as string[],
};

function ShiftingPostInner() {
  const locale = useLocale();
  const isEn = locale === "en";
  const router = useRouter();
  const params = useSearchParams();
  const editId = params.get("edit");
  const { user, loading, hasRole, reload } = useAuth();
  const areas = useAreas();

  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loaded, setLoaded] = useState(!editId);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=/shifting/post`);
  }, [loading, user, router]);

  useEffect(() => {
    if (!editId) return;
    api<ShiftingListing & { vehicle_reg_no?: string }>(`/shifting/${editId}`)
      .then((item) => {
        setForm({
          vehicle_type: item.vehicle_type,
          capacity_ton: item.capacity_ton ? String(item.capacity_ton) : "1",
          vehicle_reg_no: item.vehicle_reg_no || "",
          helper_available: item.helper_available,
          area_id: String(item.area.id),
          title: item.title,
          description: item.description,
          base_fare: String(item.base_fare),
          contact_phone: item.private?.contact_phone || "",
          images: item.images,
        });
        setLoaded(true);
      })
      .catch((e: ApiError) => setError(e.message));
  }, [editId]);

  useEffect(() => {
    if (user && !form.contact_phone && !editId) {
      setForm((f) => ({ ...f, contact_phone: user.phone }));
    }
  }, [user, form.contact_phone, editId]);

  if (loading || !user || !loaded) return <Spinner />;

  const isDriver = hasRole("driver");
  const blocked = !isDriver && !editId;

  const set =
    (k: keyof typeof empty) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  const upload = async (files: FileList | null) => {
    if (!files) return;
    setUploading(true);
    setError("");
    try {
      const urls: string[] = [];
      for (const file of Array.from(files).slice(0, 8 - form.images.length)) {
        const fd = new FormData();
        fd.append("file", await compressImage(file));
        urls.push((await api<{ url: string }>("/uploads/image", { method: "POST", body: fd })).url);
      }
      setForm((f) => ({ ...f, images: [...f.images, ...urls] }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : isEn ? "Image upload failed" : "ছবি আপলোড ব্যর্থ হয়েছে");
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");

    const body: Record<string, unknown> = {
      vehicle_type: form.vehicle_type,
      capacity_ton: form.capacity_ton === "" ? 1 : Number(form.capacity_ton),
      vehicle_reg_no: form.vehicle_reg_no.trim(),
      helper_available: form.helper_available,
      area_id: Number(form.area_id),
      title: form.title.trim(),
      description: form.description.trim(),
      base_fare: Number(form.base_fare),
      contact_phone: form.contact_phone.trim(),
      images: form.images,
    };

    try {
      if (editId) {
        delete body.area_id;
        await api(`/shifting/${editId}`, { method: "PATCH", body });
        router.push(`/shifting/${editId}`);
      } else {
        const res = await api<{ id: number }>("/shifting", { method: "POST", body });
        reload();
        router.push(`/shifting/${res.id}`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : isEn ? "Failed to save post" : "পোস্ট সংরক্ষণ ব্যর্থ হয়েছে");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6">
      <div>
        <h1 className="text-3xl font-bold">
          {editId
            ? isEn ? "Edit Truck / Pickup Post" : "ট্রাক / পিকআপ পোস্ট এডিট করুন"
            : isEn ? "Post Your Truck or Pickup" : "আপনার ট্রাক বা পিকআপ পোস্ট করুন"}
        </h1>
        <p className="text-[15px] text-slate-600">
          {isEn
            ? "Reach families and bachelors shifting across Dhaka."
            : "ঢাকাজুড়ে বাসা বদল করা ভাড়াটিয়াদের কাছে সহজেই পৌঁছে যান।"}
        </p>
      </div>

      {error && <Alert>{error}</Alert>}

      {blocked ? (
        <Alert kind="warn">
          {isEn
            ? "Only verified drivers can post shifting vehicles. "
            : "শুধুমাত্র ভেরিফাইড ড্রাইভাররা ট্রাক বা পিকআপ পোস্ট করতে পারবেন। "}
          <Link href="/become-provider" className="font-bold underline">
            {isEn ? "Apply as a Verified Driver" : "ভেরিফাইড ড্রাইভার হিসেবে আবেদন করুন"}
          </Link>
        </Alert>
      ) : (
        <>
          <section className={`${card} grid gap-4 p-5 sm:grid-cols-2`}>
            <h2 className="text-lg font-bold sm:col-span-2">
              {isEn ? "1. Vehicle & Fare Info" : "১. গাড়ি ও ভাড়ার তথ্য"}
            </h2>

            <Field label={isEn ? "Vehicle Type" : "গাড়ির ধরন"}>
              <select value={form.vehicle_type} onChange={set("vehicle_type")} className={input}>
                {VEHICLES.map((v) => (
                  <option key={v} value={v}>
                    {vehicleLabel(v, locale)}
                  </option>
                ))}
              </select>
            </Field>

            {!editId && (
              <Field label={isEn ? "Stand / Primary Area" : "স্ট্যান্ড / প্রধান এলাকা"}>
                <select required value={form.area_id} onChange={set("area_id")} className={input}>
                  <option value="">{isEn ? "Choose Area" : "এলাকা নির্বাচন করুন"}</option>
                  {areaOptions(areas, locale).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </Field>
            )}

            <Field label={isEn ? "Starting Fare (৳)" : "শুরু ভাড়া (৳)"}>
              <input required type="number" min={100} value={form.base_fare} onChange={set("base_fare")} className={input} />
            </Field>

            <Field label={isEn ? "Capacity (Ton)" : "ধারণক্ষমতা (টন)"}>
              <input
                required
                type="number"
                step="0.5"
                min={0.5}
                max={50}
                value={form.capacity_ton}
                onChange={set("capacity_ton")}
                className={input}
              />
            </Field>

            <div className="sm:col-span-2">
              <Field
                label={isEn ? "Vehicle Registration No." : "গাড়ির রেজিস্ট্রেশন নম্বর"}
                hint={isEn ? "e.g., Dhaka Metro-Ta 11-2233" : "যেমন: ঢাকা মেট্রো-ট ১১-২২৩৩"}
              >
                <input
                  required
                  minLength={3}
                  maxLength={40}
                  placeholder={isEn ? "Dhaka Metro-Ta 11-2233" : "ঢাকা মেট্রো-ট ১১-২২৩৩"}
                  value={form.vehicle_reg_no}
                  onChange={set("vehicle_reg_no")}
                  className={input}
                />
              </Field>
            </div>

            <div className="sm:col-span-2">
              <label className="flex min-h-[40px] items-center gap-2.5 text-[15px] font-medium">
                <input
                  type="checkbox"
                  checked={form.helper_available}
                  onChange={(e) => setForm((f) => ({ ...f, helper_available: e.target.checked }))}
                  className="h-[18px] w-[18px] accent-teal-700"
                />
                {isEn ? "Helper / Labor available on demand" : "চাহিদা অনুযায়ী হেল্পার / লেবার সুবিধা আছে"}
              </label>
            </div>
          </section>

          <section className={`${card} flex flex-col gap-4 p-5`}>
            <h2 className="text-lg font-bold">{isEn ? "2. Title & Description" : "২. শিরোনাম ও বিস্তারিত"}</h2>
            <Field
              label={isEn ? "Post Title" : "পোস্টের শিরোনাম"}
              hint={isEn ? "e.g., 1 Ton Covered Van for Home Shifting in Mirpur" : "যেমন: মিরপুর থেকে বাসা বদলের জন্য ১ টন কাভার্ড ভ্যান"}
            >
              <input required minLength={5} maxLength={150} value={form.title} onChange={set("title")} className={input} />
            </Field>

            <Field
              label={isEn ? "Service Details" : "সেবার বিস্তারিত বিবরণ"}
              hint={isEn ? "Do not include your phone number here; it stays protected until unlocked." : "এখানে ফোন নম্বর লিখবেন না; আনলক করার পর গ্রাহক আপনার নম্বর দেখতে পাবেন।"}
            >
              <textarea rows={4} maxLength={3000} value={form.description} onChange={set("description")} className={`${input} py-2.5`} />
            </Field>
          </section>

          <section className={`${card} flex flex-col gap-3 p-5`}>
            <h2 className="text-lg font-bold">{isEn ? "3. Vehicle Photos" : "৩. গাড়ির ছবি"}</h2>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {form.images.map((src) => (
                <div key={src} className="relative aspect-square overflow-hidden rounded-xl bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, images: f.images.filter((x) => x !== src) }))}
                    className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-800"
                  >
                    <CloseIcon size={16} />
                  </button>
                </div>
              ))}
              {form.images.length < 8 && (
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-400 bg-slate-50 text-sm text-slate-600">
                  <ImageIcon size={24} />
                  {uploading ? (isEn ? "Uploading..." : "আপলোড হচ্ছে...") : isEn ? "Add Photo" : "ছবি যোগ করুন"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => upload(e.target.files)}
                  />
                </label>
              )}
            </div>
          </section>

          <section className="grid gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-amber-950">
              <LockIcon size={18} />
              {isEn ? "4. Protected Contact Phone" : "৪. সুরক্ষিত যোগাযোগ নম্বর"}
            </h2>
            <Field label={isEn ? "Driver Phone Number" : "ড্রাইভারের ফোন নম্বর"}>
              <input required value={form.contact_phone} onChange={set("contact_phone")} className={input} inputMode="tel" />
            </Field>
          </section>

          <button disabled={busy || uploading} className={btn.primary}>
            {busy
              ? isEn ? "Saving..." : "সংরক্ষণ হচ্ছে..."
              : editId
              ? isEn ? "Save Changes" : "পরিবর্তন সেভ করুন"
              : isEn ? "Publish Vehicle Post" : "গাড়ির পোস্ট পাবলিশ করুন"}
          </button>
        </>
      )}
    </form>
  );
}

export default function ShiftingPostPage() {
  return (
    <Suspense>
      <ShiftingPostInner />
    </Suspense>
  );
}