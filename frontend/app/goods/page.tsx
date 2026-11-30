"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import GoodsCard, { type GoodsListing, goodsCategoryLabel } from "@/components/GoodsCard";
import { PlusIcon } from "@/components/icons";
import { Empty, Spinner, btn, card, input } from "@/components/ui";
import { api } from "@/lib/api";
import { areaOptions, useAreas } from "@/lib/areas";
import { num } from "@/lib/format";

const CATEGORIES = ["furniture", "electronics", "appliances", "kitchen", "books", "other"] as const;

function GoodsInner() {
  const locale = useLocale();
  const isEn = locale === "en";
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const areas = useAreas();
  const [data, setData] = useState<{ items: GoodsListing[]; total: number; page: number; page_size: number } | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const query = params.toString();
  const activeType = params.get("type") || "";

  useEffect(() => {
    setData(null);
    api(`/goods?${query}`)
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
            {isEn ? "Buy, Sell & Donate Household Goods" : "পুরনো জিনিস কেনাবেচা ও ডোনেট"}
          </h1>
          <p className="text-[15px] text-slate-600">
            {isEn
              ? "Buy affordable furniture & appliances or claim free donated items in your area."
              : "বাসা বদলের আগে-পরে ফার্নিচার ও ঘরের সামগ্রী কেনাবেচা করুন অথবা ফ্রি ডোনেট নিন।"}
          </p>
        </div>
        <Link href="/goods/post" className={btn.primary}>
          <PlusIcon />
          {isEn ? "Post Sell / Donate" : "পোস্ট করুন (বিক্রি / ডোনেট)"}
        </Link>
      </div>

      {/* Buy/Sell vs Donate Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { val: "", labelEn: "All Items", labelBn: "সব পোস্ট" },
          { val: "sell", labelEn: "Buy & Sell (1 Diamond)", labelBn: "কেনাবেচা (১ ডায়মন্ড)" },
          { val: "donate", labelEn: "Free Donate (3 Diamonds)", labelBn: "ফ্রি ডোনেট (৩ ডায়মন্ড)" },
        ].map((tab) => {
          const active = activeType === tab.val;
          return (
            <button
              key={tab.val || "all"}
              onClick={() => update({ type: tab.val || null, max_price: tab.val === "donate" ? null : params.get("max_price") })}
              className={`min-h-[42px] rounded-full px-4 text-sm font-semibold transition ${
                active ? "bg-teal-700 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {isEn ? tab.labelEn : tab.labelBn}
            </button>
          );
        })}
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
            {isEn ? "Search Item" : "জিনিসের নাম খুঁজুন"}
            <input
              type="text"
              placeholder={isEn ? "e.g., Sofa, Bed, Fridge..." : "যেমন: সোফা, খাট, ফ্রিজ..."}
              defaultValue={params.get("q") || ""}
              onBlur={(e) => update({ q: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && update({ q: e.currentTarget.value })}
              className={input}
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {isEn ? "Category / Item Type" : "জিনিসের ধরন"}
            <select value={params.get("category") || ""} onChange={(e) => update({ category: e.target.value })} className={input}>
              <option value="">{isEn ? "All Categories" : "সব ধরন"}</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {goodsCategoryLabel(c, locale)}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {isEn ? "Area" : "এলাকা"}
            <select value={params.get("area_id") || ""} onChange={(e) => update({ area_id: e.target.value })} className={input}>
              <option value="">{isEn ? "All Dhaka" : "পুরো ঢাকা"}</option>
              {areaOptions(areas, locale).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>

          {activeType !== "donate" && (
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {isEn ? "Max Price (৳)" : "সর্বোচ্চ দাম (৳)"}
              <input
                type="number"
                min={0}
                defaultValue={params.get("max_price") || ""}
                onBlur={(e) => update({ max_price: e.target.value })}
                className={input}
              />
            </label>
          )}
        </aside>

        <section className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[15px] text-slate-600">
              {data
                ? isEn
                  ? `${num(data.total, locale)} items found`
                  : `${num(data.total, locale)}টি আইটেম পাওয়া গেছে`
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
                <option value="price_asc">{isEn ? "Price: Low to High" : "দাম: কম থেকে বেশি"}</option>
                <option value="price_desc">{isEn ? "Price: High to Low" : "দাম: বেশি থেকে কম"}</option>
              </select>
            </label>
          </div>

          {!data ? (
            <Spinner />
          ) : data.items.length === 0 ? (
            <Empty title={isEn ? "No items found" : "কোনো আইটেম পাওয়া যায়নি"}>
              <p className="text-sm text-slate-600">
                {isEn ? "Try clearing filters or post your own item." : "ফিল্টার পরিবর্তন করে দেখুন অথবা নিজে একটি পোস্ট দিন।"}
              </p>
            </Empty>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {data.items.map((item) => (
                <GoodsCard key={item.id} item={item} />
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

export default function GoodsPage() {
  return (
    <Suspense>
      <GoodsInner />
    </Suspense>
  );
}