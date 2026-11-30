"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import CleaningCard, { type CleaningListing, serviceLabel } from "@/components/CleaningCard";
import { PlusIcon } from "@/components/icons";
import { Empty, Spinner, btn, card, input } from "@/components/ui";
import { api } from "@/lib/api";
import { areaOptions, useAreas } from "@/lib/areas";
import { num } from "@/lib/format";

const SERVICES = [
  "deep_clean",
  "move_in_out",
  "sofa_carpet",
  "kitchen_bath",
  "water_tank",
  "office_clean",
] as const;

function CleaningInner() {
  const locale = useLocale();
  const isEn = locale === "en";
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const areas = useAreas();
  const [data, setData] = useState<{ items: CleaningListing[]; total: number; page: number; page_size: number } | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const query = params.toString();

  useEffect(() => {
    setData(null);
    api(`/cleaning?${query}`)
      .then(setData)
      .catch(() => setData({ items: [], total: 0, page: 1, page_size: 12 }));
  }, [query, locale]);

  const update = (changes: Record<string, string | null>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === "") q.delete(k);
      else q.set(k, v);
    }
    if (!("page" in changes)) q.delete("page");
    router.push(`${pathname}?${q.toString()}`);
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const page = Number(params.get("page") || 1);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">
            {isEn ? "Home & Office Cleaning Service" : "বাসা ও অফিস ক্লিনিং সার্ভিস"}
          </h1>
          <p className="text-[15px] text-slate-600">
            {isEn
              ? "Verified deep-cleaning teams across Dhaka — unlock direct phone & chat."
              : "ঢাকাজুড়ে ভেরিফাইড ডিপ-ক্লিনিং টিম — সরাসরি ফোন নম্বর ও চ্যাট আনলক করুন।"}
          </p>
        </div>
        <Link href="/cleaning/post" className={btn.primary}>
          <PlusIcon />
          {isEn ? "Post Cleaning Service" : "ক্লিনিং সার্ভিস পোস্ট করুন"}
        </Link>
      </div>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <button onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} className={`${btn.ghost} lg:hidden`}>
          {isEn ? "Filters" : "ফিল্টার"}
        </button>

        <aside className={`${card} ${filtersOpen ? "flex" : "hidden"} flex-col gap-4 p-5 lg:flex lg:w-72 lg:flex-none`}>
          <div className="flex items-center justify-between">
            <span className="text-lg font-bold">{isEn ? "Filters" : "ফিল্টার"}</span>
            <button onClick={() => router.push(pathname)} className="text-sm font-semibold text-teal-700">
              {isEn ? "Clear" : "মুছুন"}
            </button>
          </div>

          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {isEn ? "Service Category" : "ক্লিনিং সেবার ধরন"}
            <select value={params.get("service_type") || ""} onChange={(e) => update({ service_type: e.target.value })} className={input}>
              <option value="">{isEn ? "All Services" : "সব ধরনের সেবা"}</option>
              {SERVICES.map((s) => (
                <option key={s} value={s}>
                  {serviceLabel(s, locale)}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {isEn ? "Primary Area" : "এলাকা"}
            <select value={params.get("area_id") || ""} onChange={(e) => update({ area_id: e.target.value })} className={input}>
              <option value="">{isEn ? "All Dhaka" : "পুরো ঢাকা"}</option>
              {areaOptions(areas, locale).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {isEn ? "Max Starting Package (৳)" : "সর্বোচ্চ প্যাকেজ মূল্য (৳)"}
            <input
              type="number"
              min={0}
              defaultValue={params.get("max_price") || ""}
              onBlur={(e) => update({ max_price: e.target.value })}
              className={input}
            />
          </label>

          <label className="flex items-center gap-2.5 text-[15px]">
            <input
              type="checkbox"
              checked={params.get("equipment_only") === "true"}
              onChange={(e) => update({ equipment_only: e.target.checked ? "true" : null })}
              className="h-[18px] w-[18px] accent-teal-700"
            />
            {isEn ? "Equipment & Chemicals Included" : "সরঞ্জাম ও কেমিক্যালসহ"}
          </label>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[15px] text-slate-600">
              {data
                ? isEn
                  ? `${num(data.total, locale)} verified cleaning teams found`
                  : `${num(data.total, locale)}টি ভেরিফাইড ক্লিনিং টিম পাওয়া গেছে`
                : ""}
            </span>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              {isEn ? "Sort:" : "সাজান:"}
              <select
                value={params.get("sort") || "newest"}
                onChange={(e) => update({ sort: e.target.value })}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2"
              >
                <option value="newest">{isEn ? "Newest" : "নতুন পোস্ট"}</option>
                <option value="price_asc">{isEn ? "Price: Low to High" : "মূল্য: কম থেকে বেশি"}</option>
                <option value="price_desc">{isEn ? "Price: High to Low" : "মূল্য: বেশি থেকে কম"}</option>
              </select>
            </label>
          </div>

          {!data ? (
            <Spinner />
          ) : data.items.length === 0 ? (
            <Empty title={isEn ? "No cleaning services found" : "কোনো ক্লিনিং সার্ভিস পাওয়া যায়নি"}>
              <p className="text-sm text-slate-600">
                {isEn ? "Try clearing filters or selecting another area." : "ফিল্টার পরিবর্তন করে বা অন্য এলাকা নির্বাচন করে দেখুন।"}
              </p>
            </Empty>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {data.items.map((item) => (
                <CleaningCard key={item.id} item={item} />
              ))}
            </div>
          )}

          {pages > 1 && (
            <nav className="flex items-center justify-center gap-2">
              <button disabled={page <= 1} onClick={() => update({ page: String(page - 1) })} className={btn.ghost}>
                {isEn ? "Previous" : "আগের পাতা"}
              </button>
              <span className="px-2 text-sm">
                {num(page, locale)} / {num(pages, locale)}
              </span>
              <button disabled={page >= pages} onClick={() => update({ page: String(page + 1) })} className={btn.ghost}>
                {isEn ? "Next" : "পরের পাতা"}
              </button>
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}

export default function CleaningPage() {
  return (
    <Suspense>
      <CleaningInner />
    </Suspense>
  );
}
