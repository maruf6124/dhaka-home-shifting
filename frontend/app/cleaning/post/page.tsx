"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import { type CleaningListing, type CleaningServiceType, serviceLabel } from "@/components/CleaningCard";
import { CloseIcon, ImageIcon, LockIcon } from "@/components/icons";
import { Alert, Field, Spinner, btn, card, input } from "@/components/ui";
import { ApiError, api, compressImage } from "@/lib/api";
import { areaOptions, useAreas } from "@/lib/areas";
import { useAuth } from "@/lib/auth";

const SERVICES: CleaningServiceType[] = [
  "deep_clean",
  "move_in_out",
  "sofa_carpet",
  "kitchen_bath",
  "water_tank",
  "office_clean",
];

const empty = {
  service_type: "deep_clean" as CleaningServiceType,
  area_id: "",
  base_price: "",
  per_sqft_rate: "",
  team_size: "2",
  equipment_included: true,
  title: "",
  description: "",
  contact_phone: "",
  images: [] as string[],
};

function CleaningPostInner() {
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
    if (!loading && !user) router.replace(`/login?next=/cleaning/post`);
  }, [loading, user, router]);

  useEffect(() => {
    if (!editId) return;
    api<CleaningListing>(`/cleaning/${editId}`)
      .then((item) => {
        setForm({
          service_type: item.service_type,
          area_id: String(item.area.id),
          base_price: String(item.base_price),
          per_sqft_rate: item.per_sqft_rate ? String(item.per_sqft_rate) : "",
          team_size: String(item.team_size || 2),
          equipment_included: item.equipment_included,
          title: item.title,
          description: item.description,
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

  const isCleaner = hasRole("cleaner");
  const blocked = !isCleaner && !editId;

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
      service_type: form.service_type,
      area_id: Number(form.area_id),
      base_price: Number(form.base_price),
      per_sqft_rate: form.per_sqft_rate === "" ? 0 : Number(form.per_sqft_rate),
      team_size: form.team_size === "" ? 2 : Number(form.team_size),
      equipment_included: form.equipment_included,
      title: form.title.trim(),
      description: form.description.trim(),
      contact_phone: form.contact_phone.trim(),
      images: form.images,
    };

    try {
      if (editId) {
        delete body.area_id;
        await api(`/cleaning/${editId}`, { method: "PATCH", body });
        router.push(`/cleaning/${editId}`);
      } else {
        const res = await api<{ id: number }>("/cleaning", { method: "POST", body });
        reload();
        router.push(`/cleaning/${res.id}`);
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
            ? isEn ? "Edit Cleaning Service Post" : "ক্লিনিং সার্ভিস পোস্ট এডিট করুন"
            : isEn ? "Post Your Cleaning Service" : "আপনার ক্লিনিং সার্ভিস পোস্ট করুন"}
        </h1>
        <p className="text-[15px] text-slate-600">
          {isEn
            ? "Connect with families and offices looking for trusted cleaning teams in Dhaka."
            : "ঢাকাজুড়ে বাসা ও অফিস পরিষ্কারের গ্রাহকদের কাছে সহজেই পৌঁছে যান।"}
        </p>
      </div>

      {error && <Alert>{error}</Alert>}

      {blocked ? (
        <Alert kind="warn">
          {isEn
            ? "Only verified cleaners can post cleaning services. "
            : "শুধুমাত্র ভেরিফাইড ক্লিনাররা ক্লিনিং সার্ভিস পোস্ট করতে পারবেন। "}
          <Link href="/become-provider" className="font-bold underline">
            {isEn ? "Apply as a Verified Cleaner" : "ভেরিফাইড ক্লিনার হিসেবে আবেদন করুন"}
          </Link>
        </Alert>
      ) : (
        <>
          <section className={`${card} grid gap-4 p-5 sm:grid-cols-2`}>
            <h2 className="text-lg font-bold sm:col-span-2">
              {isEn ? "1. Service & Package Info" : "১. সার্ভিস ও প্যাকেজের তথ্য"}
            </h2>

            <Field label={isEn ? "Service Category" : "ক্লিনিং সেবার ধরন"}>
              <select value={form.service_type} onChange={set("service_type")} className={input}>
                {SERVICES.map((s) => (
                  <option key={s} value={s}>
                    {serviceLabel(s, locale)}
                  </option>
                ))}
              </select>
            </Field>

            {!editId && (
              <Field label={isEn ? "Primary Service Area" : "প্রধান এলাকা"}>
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

            <Field label={isEn ? "Starting Package Price (৳)" : "শুরু প্যাকেজ মূল্য (৳)"}>
              <input required type="number" min={100} value={form.base_price} onChange={set("base_price")} className={input} />
            </Field>

            <Field
              label={isEn ? "Per Sq.Ft Rate (৳, Optional)" : "প্রতি স্কয়ারফুট রেট (৳, ঐচ্ছিক)"}
              hint={isEn ? "Leave blank if fixed package only" : "শুধু ফিক্সড প্যাকেজ হলে খালি রাখুন"}
            >
              <input type="number" min={0} value={form.per_sqft_rate} onChange={set("per_sqft_rate")} className={input} />
            </Field>

            <Field label={isEn ? "Team Size (Staff Count)" : "টিম সদস্য সংখ্যা (জন)"}>
              <input
                required
                type="number"
                min={1}
                max={50}
                value={form.team_size}
                onChange={set("team_size")}
                className={input}
              />
            </Field>

            <div className="flex items-end pb-2">
              <label className="flex min-h-[40px] items-center gap-2.5 text-[15px] font-medium">
                <input
                  type="checkbox"
                  checked={form.equipment_included}
                  onChange={(e) => setForm((f) => ({ ...f, equipment_included: e.target.checked }))}
                  className="h-[18px] w-[18px] accent-teal-700"
                />
                {isEn ? "Machines & cleaning chemicals included" : "মেশিন ও ক্লিনিং কেমিক্যাল আমরাই দেব"}
              </label>
            </div>
          </section>

          <section className={`${card} flex flex-col gap-4 p-5`}>
            <h2 className="text-lg font-bold">{isEn ? "2. Title & Description" : "২. শিরোনাম ও বিস্তারিত"}</h2>
            <Field
              label={isEn ? "Service Title" : "সার্ভিসের শিরোনাম"}
              hint={isEn ? "e.g., Full Flat Deep Cleaning Team in Dhanmondi & Mohammadpur" : "যেমন: ধানমন্ডি ও মোহাম্মদপুরে ফুল ফ্ল্যাট ডিপ ক্লিনিং টিম"}
            >
              <input required minLength={5} maxLength={150} value={form.title} onChange={set("title")} className={input} />
            </Field>

            <Field
              label={isEn ? "What's Included in Your Service" : "সার্ভিসে কী কী থাকছে (বিস্তারিত)"}
              hint={isEn ? "Do not include your phone number here; it stays protected until unlocked." : "এখানে ফোন নম্বর লিখবেন না; আনলক করার পর গ্রাহক আপনার নম্বর দেখতে পাবেন।"}
            >
              <textarea rows={4} maxLength={3000} value={form.description} onChange={set("description")} className={`${input} py-2.5`} />
            </Field>
          </section>

          <section className={`${card} flex flex-col gap-3 p-5`}>
            <h2 className="text-lg font-bold">{isEn ? "3. Team & Work Photos" : "৩. টিম ও কাজের ছবি"}</h2>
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
            <Field label={isEn ? "Cleaner / Team Phone Number" : "ক্লিনার / টিমের ফোন নম্বর"}>
              <input required value={form.contact_phone} onChange={set("contact_phone")} className={input} inputMode="tel" />
            </Field>
          </section>

          <button disabled={busy || uploading} className={btn.primary}>
            {busy
              ? isEn ? "Saving..." : "সংরক্ষণ হচ্ছে..."
              : editId
              ? isEn ? "Save Changes" : "পরিবর্তন সেভ করুন"
              : isEn ? "Publish Cleaning Service" : "ক্লিনিং সার্ভিস পাবলিশ করুন"}
          </button>
        </>
      )}
    </form>
  );
}

export default function CleaningPostPage() {
  return (
    <Suspense>
      <CleaningPostInner />
    </Suspense>
  );
}