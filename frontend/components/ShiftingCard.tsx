"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import { areaName } from "@/components/ListingCard";
import { CheckIcon, TruckIcon } from "@/components/icons";
import { Badge, card } from "@/components/ui";
import { money } from "@/lib/format";

export type ShiftingListing = {
  id: number;
  listing_type: "shifting";
  vehicle_type: "mini_pickup" | "covered_van" | "medium_truck" | "large_truck";
  capacity_ton: number | null;
  helper_available: boolean;
  area: { id: number; name_en: string; name_bn: string; parent_id?: number | null };
  title: string;
  description: string;
  base_fare: number;
  status: string;
  expires_at: string;
  created_at: string;
  images: string[];
  owner: {
    id: number;
    verified: boolean;
    rating?: { avg: number | null; count: number };
  };
  unlocked?: boolean;
  is_owner?: boolean;
  room_id?: number | null;
  private?: {
    contact_phone: string;
  };
  stats?: {
    unlocks: number;
    open_reports: number;
  };
};

export function vehicleLabel(type: string, locale: string) {
  const en: Record<string, string> = {
    mini_pickup: "Mini Pickup (1 Ton)",
    covered_van: "Covered Van",
    medium_truck: "Medium Truck (3–5 Ton)",
    large_truck: "Large Truck (7+ Ton)",
  };
  const bn: Record<string, string> = {
    mini_pickup: "মিনি পিকআপ (১ টন)",
    covered_van: "কাভার্ড ভ্যান",
    medium_truck: "মাঝারি ট্রাক (৩-৫ টন)",
    large_truck: "বড় ট্রাক (৭+ টন)",
  };
  return (locale === "en" ? en[type] : bn[type]) || type;
}

export default function ShiftingCard({ item }: { item: ShiftingListing }) {
  const locale = useLocale();
  const isEn = locale === "en";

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

  return (
    <Link
      href={`/shifting/${item.id}`}
      className={`${card} group flex flex-col overflow-hidden transition hover:border-teal-600 hover:shadow-md`}
    >
      <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden bg-blue-50 text-blue-700">
        {item.images[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.images[0]}
            alt={item.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <TruckIcon size={48} />
        )}
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          <Badge tone="teal">{vehicleLabel(item.vehicle_type, locale)}</Badge>
          {item.helper_available && (
            <Badge tone="green">{isEn ? "Helper Available" : "হেল্পার আছে"}</Badge>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
          <span>{resolvedArea && areaName(resolvedArea, locale)}</span>
          {item.owner.verified && (
            <span className="flex items-center gap-1 font-semibold text-emerald-700">
              <CheckIcon size={13} />
              {isEn ? "Verified Driver" : "ভেরিফাইড ড্রাইভার"}
            </span>
          )}
        </div>

        <h3 className="line-clamp-1 text-[17px] font-bold text-slate-900 group-hover:text-teal-700">
          {item.title}
        </h3>

        <div className="mt-auto flex items-baseline justify-between border-t border-slate-100 pt-2.5">
          <div>
            <span className="text-xl font-bold text-slate-900">{money(item.base_fare, locale)}</span>
            <span className="ml-1 text-xs text-slate-500">
              {isEn ? "starting fare" : "শুরু ভাড়া"}
            </span>
          </div>
          {item.capacity_ton && (
            <span className="text-xs font-medium text-slate-600">
              {item.capacity_ton} {isEn ? "Ton" : "টন"}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}