"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import { areaName } from "@/components/ListingCard";
import { CheckIcon } from "@/components/icons";
import { Badge, card } from "@/components/ui";
import { money } from "@/lib/format";

export type GoodsListing = {
  id: number;
  type: "sell" | "donate";
  category: "furniture" | "electronics" | "appliances" | "kitchen" | "books" | "other";
  condition: "new" | "like_new" | "used" | "fair";
  area: { id: number; name: string; name_en: string; name_bn: string };
  title: string;
  description: string;
  price: number;
  status: string;
  expires_at: string;
  created_at: string;
  images: string[];
  owner: {
    id: number;
    name?: string;
    verified: boolean;
    rating?: { avg: number | null; count: number } | null;
  };
  unlocked?: boolean;
  is_owner?: boolean;
  room_id?: number | null;
  private?: {
    pickup_address: string;
    contact_phone: string;
  } | null;
  owner_stats?: {
    unlocks: number;
    open_reports: number;
  };
};

export function goodsCategoryLabel(cat: string, locale: string) {
  const en: Record<string, string> = {
    furniture: "Furniture",
    electronics: "Electronics",
    appliances: "Home Appliances",
    kitchen: "Kitchen & Dining",
    books: "Books & Study",
    other: "Other Items",
  };
  const bn: Record<string, string> = {
    furniture: "আসবাবপত্র / ফার্নিচার",
    electronics: "ইলেকট্রনিক্স",
    appliances: "হোম অ্যাপ্লায়েন্স",
    kitchen: "রান্নাঘরের সামগ্রী",
    books: "বই ও পড়াশোনা",
    other: "অন্যান্য সামগ্রী",
  };
  return (locale === "en" ? en[cat] : bn[cat]) || cat;
}

export function goodsConditionLabel(cond: string, locale: string) {
  const en: Record<string, string> = {
    new: "Brand New",
    like_new: "Like New",
    used: "Used (Good)",
    fair: "Fair / Usable",
  };
  const bn: Record<string, string> = {
    new: "একদম নতুন",
    like_new: "নতুনের মতো",
    used: "ব্যবহৃত (ভালো)",
    fair: "মোটামুটি চলনসই",
  };
  return (locale === "en" ? en[cond] : bn[cond]) || cond;
}

export default function GoodsCard({ item }: { item: GoodsListing }) {
  const locale = useLocale();
  const isEn = locale === "en";
  const isDonate = item.type === "donate";

  return (
    <Link
      href={`/goods/${item.id}`}
      className={`${card} group flex flex-col overflow-hidden transition hover:border-teal-600 hover:shadow-md`}
    >
      <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden bg-amber-50 text-amber-800">
        {item.images[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.images[0]}
            alt={item.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <span className="text-4xl">{isDonate ? "🎁" : "🛋️"}</span>
        )}
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {isDonate ? (
            <Badge tone="green">{isEn ? "Free Donate" : "ফ্রি ডোনেট"}</Badge>
          ) : (
            <Badge tone="teal">{isEn ? "For Sale" : "বিক্রয়"}</Badge>
          )}
          <Badge tone="amber">{goodsCategoryLabel(item.category, locale)}</Badge>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
          <span>{areaName(item.area, locale)}</span>
          {item.owner.verified && (
            <span className="flex items-center gap-1 font-semibold text-emerald-700">
              <CheckIcon size={13} />
              {isEn ? "Verified Member" : "ভেরিফাইড"}
            </span>
          )}
        </div>

        <h3 className="line-clamp-1 text-[17px] font-bold text-slate-900 group-hover:text-teal-700">
          {item.title}
        </h3>

        <div className="mt-auto flex items-baseline justify-between border-t border-slate-100 pt-2.5">
          <div>
            {isDonate ? (
              <span className="text-lg font-bold text-emerald-700">
                {isEn ? "Free (Donate)" : "ফ্রি (ডোনেশন)"}
              </span>
            ) : (
              <span className="text-xl font-bold text-slate-900">{money(item.price, locale)}</span>
            )}
          </div>
          <span className="text-xs font-medium text-slate-600">
            {goodsConditionLabel(item.condition, locale)}
          </span>
        </div>
      </div>
    </Link>
  );
}