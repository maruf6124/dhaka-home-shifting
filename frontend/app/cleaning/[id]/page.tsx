"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { type CleaningListing, serviceLabel } from "@/components/CleaningCard";
import { areaName } from "@/components/ListingCard";
import { ChatIcon, CheckIcon, Diamond, FlagIcon, LockIcon, ShieldIcon } from "@/components/icons";
import { Alert, Badge, Modal, Spinner, btn, card, input } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { digits, money, timeAgo } from "@/lib/format";

export default function CleaningDetailPage() {
  const { id } = useParams<{ id: string }>();
  const locale = useLocale();
  const isEn = locale === "en";
  const router = useRouter();
  const { user, reload } = useAuth();
  const [item, setItem] = useState<CleaningListing | null>(null);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState("no_reply");
  const [note, setNote] = useState("");
  const [rating, setRating] = useState(0);
  const [flash, setFlash] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<CleaningListing>(`/cleaning/${id}`)
      .then(setItem)
      .catch((e: ApiError) => setError(e.message));
  }, [id]);

  useEffect(load, [load, locale]);

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      if (ok) setFlash(ok);
      load();
      reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : isEn ? "Something went wrong" : "সমস্যা হয়েছে");
    } finally {
      setBusy(false);
    }
  };

  if (error && !item) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Alert>{error}</Alert>
      </div>
    );
  }
  if (!item) return <Spinner />;

  const resolvedArea = item.area
    ? {
        id: item.area.id,
        name:
          (item.area as { name?: string }).name ??
          item.area.name_en ??
          item.area.name_bn ??
          "",
        name_en: item.area.name_en,
        name_bn: item.area.name_bn,
      }
    : null;

  const unlockCost = 1;

  const unlock = () =>
    act(async () => {
      await api("/unlocks", { method: "POST", body: { listing_type: "cleaning", listing_id: item.id } });
      setConfirm(false);
    }, isEn ? "Cleaner contact & chat unlocked!" : "ক্লিনারের ফোন নম্বর ও চ্যাট আনলক হয়েছে!");

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6">
      <nav className="text-sm text-slate-500">
        <Link href="/" className="text-teal-700">{isEn ? "Home" : "হোম"}</Link> /{" "}
        <Link href="/cleaning" className="text-teal-700">{isEn ? "Cleaning Service" : "ক্লিনিং সার্ভিস"}</Link> /{" "}
        {resolvedArea && areaName(resolvedArea, locale)}
      </nav>

      {flash && <Alert kind="ok">{flash}</Alert>}
      {error && <Alert>{error}</Alert>}

      <div className="grid gap-2 md:grid-cols-[2fr_1fr]">
        <div className="flex aspect-[16/10] items-center justify-center overflow-hidden rounded-2xl bg-emerald-100 text-emerald-700">
          {item.images[photo] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.images[photo]} alt={item.title} className="h-full w-full object-cover" />
          ) : (
            <ShieldIcon size={72} />
          )}
        </div>
        {item.images.length > 1 && (
          <div className="grid grid-cols-4 gap-2 md:grid-cols-2">
            {item.images.slice(0, 8).map((src, i) => (
              <button
                key={src}
                onClick={() => setPhoto(i)}
                className={`aspect-square overflow-hidden rounded-xl ${i === photo ? "ring-2 ring-teal-700" : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="mb-1 flex flex-wrap gap-2">
          <Badge tone="teal">{serviceLabel(item.service_type, locale)}</Badge>
          {item.equipment_included && <Badge tone="green">{isEn ? "Equipment Included" : "সরঞ্জাম ও কেমিক্যালসহ"}</Badge>}
          {item.owner.verified && (
            <Badge tone="green">
              <CheckIcon size={12} />
              {isEn ? "Verified Cleaner" : "ভেরিফাইড ক্লিনার"}
            </Badge>
          )}
        </div>
        <h1 className="text-2xl font-bold sm:text-3xl">{item.title}</h1>
        <p className="text-[15px] text-slate-600">
          {resolvedArea && `${areaName(resolvedArea, locale)} · `}
          {timeAgo(item.created_at, locale)}
        </p>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className={`${card} p-3`}>
              <div className="text-lg font-bold">{serviceLabel(item.service_type, locale)}</div>
              <div className="text-sm text-slate-600">{isEn ? "Service Type" : "সেবার ধরন"}</div>
            </div>
            <div className={`${card} p-3`}>
              <div className="text-lg font-bold">
                {digits(item.team_size, locale)} {isEn ? "Members" : "জন"}
              </div>
              <div className="text-sm text-slate-600">{isEn ? "Team Size" : "টিম সদস্য"}</div>
            </div>
            <div className={`${card} p-3`}>
              <div className="text-lg font-bold">
                {item.equipment_included ? (isEn ? "Included" : "হ্যাঁ, সাথেই থাকবে") : isEn ? "Client Provides" : "গ্রাহকের"}
              </div>
              <div className="text-sm text-slate-600">{isEn ? "Chemicals & Tools" : "সরঞ্জাম ও কেমিক্যাল"}</div>
            </div>
          </div>

          {item.per_sqft_rate > 0 && (
            <div className={`${card} flex items-center justify-between p-3 text-sm`}>
              <span className="text-slate-600">{isEn ? "Rate per Sq.Ft:" : "প্রতি স্কয়ারফুট রেট:"}</span>
              <span className="font-bold text-slate-900">{money(item.per_sqft_rate, locale)} / sq.ft</span>
            </div>
          )}

          {item.description && (
            <section>
              <h2 className="mb-1 text-lg font-bold">{isEn ? "Details" : "বিস্তারিত তথ্য"}</h2>
              <p className="whitespace-pre-line text-[16px] leading-relaxed text-slate-700">{item.description}</p>
            </section>
          )}

          <div className={`${card} flex items-center gap-3 p-4`}>
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-800">
              <ShieldIcon size={22} />
            </span>
            <div className="flex-1">
              <p className="font-bold">{item.owner.name || (isEn ? "Verified Cleaning Team" : "ভেরিফাইড ক্লিনিং টিম")}</p>
              <p className="text-sm text-slate-600">
                {item.owner.rating?.count
                  ? `${digits(item.owner.rating.avg ?? 0, locale)} ★ (${digits(item.owner.rating.count, locale)})`
                  : isEn
                  ? "No reviews yet"
                  : "এখনো কোনো রিভিউ নেই"}
              </p>
            </div>
          </div>

          {item.unlocked && !item.is_owner && (
            <section className={`${card} flex flex-col gap-3 p-4`}>
              <h2 className="font-bold">{isEn ? "Rate this Cleaning Service" : "ক্লিনিং টিমকে রেটিং দিন"}</h2>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    onClick={() => setRating(s)}
                    className={`h-11 w-11 rounded-lg text-2xl ${s <= rating ? "text-amber-500" : "text-slate-300"}`}
                  >
                    ★
                  </button>
                ))}
              </div>
              <button
                disabled={!rating || busy}
                className={`${btn.outline} self-start`}
                onClick={() =>
                  act(
                    () => api("/reviews", { method: "POST", body: { listing_type: "cleaning", listing_id: item.id, rating } }),
                    isEn ? "Thanks for your rating!" : "রেটিং দেওয়ার জন্য ধন্যবাদ!"
                  )
                }
              >
                {isEn ? "Submit Rating" : "রেটিং পাঠান"}
              </button>
            </section>
          )}
        </div>

        <aside className={`${card} order-first flex flex-col gap-4 p-5 shadow-sm lg:order-none lg:sticky lg:top-24 lg:w-96`}>
          <div className="text-3xl font-bold">
            {money(item.base_price, locale)}
            <span className="ml-1.5 text-base font-normal text-slate-600">
              {isEn ? "starting package" : "শুরু প্যাকেজ"}
            </span>
          </div>

          {item.private ? (
            <div className="flex flex-col gap-2 rounded-xl border border-teal-200 bg-teal-50 p-4">
              <span className="text-sm font-semibold text-teal-800">
                {item.is_owner
                  ? isEn ? "Your Contact Number" : "আপনার ফোন নম্বর"
                  : isEn ? "Cleaner Contact Unlocked" : "ক্লিনারের নম্বর আনলক হয়েছে"}
              </span>
              <a href={`tel:${item.private.contact_phone}`} className="text-lg font-bold text-teal-900">
                {digits(item.private.contact_phone, locale)}
              </a>
            </div>
          ) : (
            <div className="flex flex-col gap-1 rounded-xl border-[1.5px] border-dashed border-amber-400 bg-amber-50 p-4">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
                <LockIcon size={15} />
                {isEn ? "Cleaner Phone & Chat Locked" : "ক্লিনারের ফোন নম্বর ও চ্যাট লক করা"}
              </span>
              <span className="blurred text-[16px]">01712-345678</span>
            </div>
          )}

          {item.is_owner ? (
            <div className="flex flex-col gap-2">
              {item.stats && (
                <p className="text-sm text-slate-600">
                  {isEn
                    ? `${digits(item.stats.unlocks, locale)} unlocks · ${digits(item.stats.open_reports, locale)} reports`
                    : `${digits(item.stats.unlocks, locale)} জন আনলক করেছে`}
                </p>
              )}
              <Link href={`/cleaning/post?edit=${item.id}`} className={btn.ghost}>
                {isEn ? "Edit Post" : "পোস্ট এডিট করুন"}
              </Link>
              <button
                disabled={busy}
                className="min-h-[44px] text-sm font-semibold text-red-700"
                onClick={() =>
                  window.confirm(isEn ? "Delete this post?" : "পোস্টটি মুছে ফেলবেন?") &&
                  act(async () => {
                    await api(`/cleaning/${item.id}`, { method: "DELETE" });
                    router.push("/dashboard");
                  })
                }
              >
                {isEn ? "Delete Post" : "পোস্ট মুছুন"}
              </button>
            </div>
          ) : item.unlocked ? (
            <div className="grid grid-cols-2 gap-2">
              <Link href={`/messages?room=${item.room_id}`} className={btn.primary}>
                <ChatIcon />
                {isEn ? "Chat" : "চ্যাট"}
              </Link>
              <a href={`tel:${item.private?.contact_phone}`} className={btn.outline}>
                {isEn ? "Call" : "কল করুন"}
              </a>
            </div>
          ) : item.status === "active" ? (
            <button
              className={btn.primary}
              onClick={() => (user ? setConfirm(true) : router.push(`/login?next=/cleaning/${item.id}`))}
            >
              <Diamond size={18} />
              {isEn ? `Unlock Contact (${digits(unlockCost, locale)} Diamond)` : `নম্বর আনলক করুন (${digits(unlockCost, locale)} ডায়মন্ড)`}
            </button>
          ) : null}

          {user && !item.is_owner && (
            <button
              onClick={() => setReportOpen(true)}
              className="flex min-h-[44px] items-center justify-center gap-1.5 text-sm text-slate-600 underline"
            >
              <FlagIcon size={15} />
              {isEn ? "Report this listing" : "রিপোর্ট করুন"}
            </button>
          )}
        </aside>
      </div>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title={isEn ? `Spend ${digits(unlockCost, locale)} Diamond?` : `${digits(unlockCost, locale)} ডায়মন্ড খরচ করবেন?`}
        label={isEn ? "Close" : "বন্ধ করুন"}
      >
        <div className="flex flex-col gap-4">
          <p className="text-[15px] text-slate-700">
            {isEn
              ? `Balance: ${digits(user?.balance ?? 0, locale)} → ${digits((user?.balance ?? 0) - unlockCost, locale)} Diamonds`
              : `ব্যালেন্স: ${digits(user?.balance ?? 0, locale)} → ${digits((user?.balance ?? 0) - unlockCost, locale)} ডায়মন্ড`}
          </p>
          {(user?.balance ?? 0) < unlockCost ? (
            <Link href="/wallet" className={btn.primary}>
              {isEn ? "Buy Diamonds" : "ডায়মন্ড কিনুন"}
            </Link>
          ) : (
            <div className="grid grid-cols-[1fr_2fr] gap-2">
              <button className={btn.ghost} onClick={() => setConfirm(false)}>
                {isEn ? "Cancel" : "বাতিল"}
              </button>
              <button disabled={busy} className={btn.primary} onClick={unlock}>
                {isEn ? "Unlock Now" : "আনলক করুন"}
              </button>
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title={isEn ? "Report Cleaner / Listing" : "রিপোর্ট করুন"}
        label={isEn ? "Close" : "বন্ধ করুন"}
      >
        <div className="flex flex-col gap-3">
          {(["no_reply", "fake", "scam", "abuse", "other"] as const).map((r) => (
            <label key={r} className="flex min-h-[40px] items-center gap-2.5 text-[15px]">
              <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="h-[18px] w-[18px] accent-teal-700" />
              {r}
            </label>
          ))}
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder={isEn ? "Additional note (optional)" : "বিস্তারিত লিখুন (ঐচ্ছিক)"}
            className={`${input} py-2`}
          />
          <button
            disabled={busy}
            className={btn.danger}
            onClick={() =>
              act(async () => {
                await api("/reports", { method: "POST", body: { listing_type: "cleaning", listing_id: item.id, reason, note: note || null } });
                setReportOpen(false);
              }, isEn ? "Report submitted" : "রিপোর্ট পাঠানো হয়েছে")
            }
          >
            {isEn ? "Send Report" : "রিপোর্ট পাঠান"}
          </button>
        </div>
      </Modal>
    </div>
  );
}