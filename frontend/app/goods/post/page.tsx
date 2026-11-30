"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import { type GoodsListing, goodsCategoryLabel, goodsConditionLabel } from "@/components/GoodsCard";
import { CloseIcon, ImageIcon, LockIcon } from "@/components/icons";
import { Alert, Field, Spinner, btn, card, input } from "@/components/ui";
import { ApiError, api, compressImage } from "@/lib/api";
import { areaOptions, useAreas } from "@/lib/areas";
import { useAuth } from "@/lib/auth";

const CATEGORIES = ["furniture", "electronics", "appliances", "kitchen", "books", "other"] as const;
const CONDITIONS = ["new", "like_new", "used", "fair"] as const;

const empty = {
  type: "sell" as "sell" | "donate",
  category: "furniture",
  condition: "used",
  area_id: "",
  title: "",
  description: "",
  price: "",
  pickup_address: "",
  contact_phone: "",
  images: [] as string[],
};

function GoodsPostInner() {
  const locale = useLocale();
  const isEn = locale === "en";
  const router = useRouter();
  const params = useSearchParams();
  const editId = params.get("edit");
  const { user, loading, reload } = useAuth();
  const areas = useAreas();

  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loaded, setLoaded] = useState(!editId);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=/goods/post`);
  }, [loading, user, router]);

  useEffect(() => {
    if (!editId) return;
    api<GoodsListing>(`/goods/${editId}`)
      .then((item) => {
        setForm({
          type: item.type,
          category: item.category,
          condition: item.condition,
          area_id: String(item.area.id),
          title: item.title,
          description: item.description,
          price: item.type === "donate" ? "" : String(item.price),
          pickup_address: item.private?.pickup_address || "",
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
      type: form.type,
      category: form.category,
      condition: form.condition,
      area_id: Number(form.area_id),
      title: form.title.trim(),
      description: form.description.trim(),
      price: form.type === "donate" ? 0 : Number(form.price),
      pickup_address: form.pickup_address.trim(),
      contact_phone: form.contact_phone.trim(),
      images: form.images,
    };

    try {
      if (editId) {
        delete body.type;
        delete body.area_id;
        await api(`/goods/${editId}`, { method: "PATCH", body });
        router.push(`/goods/${editId}`);
      } else {
        const res = await api<{ id: number }>("/goods", { method: "POST", body });
        reload();
        router.push(`/goods/${res.id}`);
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
            ? isEn ? "Edit Item Post" : "পোস্ট এডিট করুন"
            : isEn ? "Post Item for Sale or Donate" : "বিক্রি বা ডোনেটের জন্য পোস্ট করুন"}
        </h1>
        <p className="text-[15px] text-slate-600">
          {isEn
            ? "Sell unused furniture or donate items for free to people in need."
            : "অব্যবহৃত ফার্নিচার ও ঘরের জিনিস বিক্রি করুন অথবা বিনামূল্যে ডোনেট করুন।"}
        </p>
      </div>

      {error && <Alert>{error}</Alert>}

      {/* Post Type Selector */}
      {!editId && (
        <section className={`${card} flex flex-col gap-3 p-5`}>
          <h2 className="text-lg font-bold">{isEn ? "1. Choose Post Option" : "১. পোস্টের ধরন বেছে নিন"}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, type: "sell" }))}
              className={`flex flex-col items-start gap-1 rounded-xl border-2 p-4 text-left transition ${
                form.type === "sell" ? "border-teal-700 bg-teal-50" : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <span className="text-base font-bold text-slate-900">
                {isEn ? "Sell Item" : "বিক্রি করুন (Sell)"}
              </span>
              <span className="text-xs text-slate-600">
                {isEn ? "Set your asking price. Buyers unlock contact for 1 Diamond." : "নিজের দাম নির্ধারণ করুন। ক্রেতারা ১ ডায়মন্ডে নম্বর আনলক করবে।"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, type: "donate", price: "" }))}
              className={`flex flex-col items-start gap-1 rounded-xl border-2 p-4 text-left transition ${
                form.type === "donate" ? "border-emerald-700 bg-emerald-50" : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <span className="text-base font-bold text-emerald-900">
                {isEn ? "Free Donate" : "ফ্রি ডোনেট করুন (Donate)"}
              </span>
              <span className="text-xs text-slate-600">
                {isEn ? "No price needed. Serious receivers unlock contact for 3 Diamonds." : "কোনো দাম লাগবে না। প্রকৃত আগ্রহীরা ৩ ডায়মন্ডে যোগাযোগ করবে।"}
              </span>
            </button>
          </div>
        </section>
      )}

      <section className={`${card} grid gap-4 p-5 sm:grid-cols-2`}>
        <h2 className="text-lg font-bold sm:col-span-2">
          {isEn ? "2. Item Details & Price" : "২. জিনিসের ধরন ও তথ্য"}
        </h2>

        <Field label={isEn ? "Item Category / Type" : "জিনিসের ধরন (যেমন: ফার্নিচার)"}>
          <select value={form.category} onChange={set("category")} className={input}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {goodsCategoryLabel(c, locale)}
              </option>
            ))}
          </select>
        </Field>

        <Field label={isEn ? "Condition" : "জিনিসের অবস্থা (Condition)"}>
          <select value={form.condition} onChange={set("condition")} className={input}>
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {goodsConditionLabel(c, locale)}
              </option>
            ))}
          </select>
        </Field>

        {!editId && (
          <Field label={isEn ? "Area" : "এলাকা"}>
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

        {form.type === "sell" ? (
          <Field label={isEn ? "Asking Price (৳)" : "বিক্রয় মূল্য (৳)"}>
            <input required type="number" min={1} max={5000000} value={form.price} onChange={set("price")} className={input} />
          </Field>
        ) : (
          <div className="flex items-center rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
            {isEn ? "🎁 Free Donation (No price)" : "🎁 ফ্রি ডোনেশন (কোনো দাম প্রযোজ্য নয়)"}
          </div>
        )}

        <div className="sm:col-span-2">
          <Field
            label={isEn ? "Item Title" : "পোস্টের শিরোনাম"}
            hint={isEn ? "e.g., Wooden 5-Seat Sofa Set in Good Condition" : "যেমন: ভালো মানের কাঠের ৫ সিটের সোফা সেট"}
          >
            <input required minLength={4} maxLength={150} value={form.title} onChange={set("title")} className={input} />
          </Field>
        </div>

        <div className="sm:col-span-2">
          <Field
            label={isEn ? "Description" : "বিস্তারিত বিবরণ"}
            hint={isEn ? "Mention size, age, or pickup notes. Do not write phone number here." : "সাইজ, কতদিন ব্যবহৃত ইত্যাদি লিখুন। এখানে ফোন নম্বর লিখবেন না।"}
          >
            <textarea rows={4} maxLength={3000} value={form.description} onChange={set("description")} className={`${input} py-2.5`} />
          </Field>
        </div>
      </section>

      <section className={`${card} flex flex-col gap-3 p-5`}>
        <h2 className="text-lg font-bold">{isEn ? "3. Item Photos" : "৩. জিনিসের ছবি"}</h2>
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

      <section className="grid gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:grid-cols-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-amber-950 sm:col-span-2">
          <LockIcon size={18} />
          {isEn ? "4. Protected Pickup Address & Phone" : "৪. সুরক্ষিত পিকআপ ঠিকানা ও ফোন নম্বর"}
        </h2>
        <p className="text-xs text-amber-900 sm:col-span-2">
          {isEn
            ? "Hidden until a buyer/receiver unlocks your post."
            : "ক্রেতা বা গ্রহীতা পোস্ট আনলক করার আগ পর্যন্ত ঠিকানা ও ফোন নম্বর গোপন থাকবে।"}
        </p>
        <Field label={isEn ? "Pickup Address (Road / House)" : "পিকআপ ঠিকানা (রোড / বাসা)"}>
          <input
            required
            minLength={3}
            maxLength={200}
            placeholder={isEn ? "Road 5, House 12, Block B" : "রোড ৫, বাসা ১২, ব্লক বি"}
            value={form.pickup_address}
            onChange={set("pickup_address")}
            className={input}
          />
        </Field>
        <Field label={isEn ? "Contact Phone Number" : "যোগাযোগের ফোন নম্বর"}>
          <input required value={form.contact_phone} onChange={set("contact_phone")} className={input} inputMode="tel" />
        </Field>
      </section>

      <button disabled={busy || uploading} className={btn.primary}>
        {busy
          ? isEn ? "Saving..." : "সংরক্ষণ হচ্ছে..."
          : editId
          ? isEn ? "Save Changes" : "পরিবর্তন সেভ করুন"
          : form.type === "donate"
          ? isEn ? "Publish Free Donate Post" : "ফ্রি ডোনেট পোস্ট পাবলিশ করুন"
          : isEn ? "Publish Sell Post" : "বিক্রির পোস্ট পাবলিশ করুন"}
      </button>
    </form>
  );
}

export default function GoodsPostPage() {
  return (
    <Suspense>
      <GoodsPostInner />
    </Suspense>
  );
}