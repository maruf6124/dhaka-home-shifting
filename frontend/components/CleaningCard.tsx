"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import { areaName } from "@/components/ListingCard";
import { CheckIcon, ShieldIcon } from "@/components/icons";
import { Badge, card } from "@/components/ui";
import { money } from "@/lib/format";

export type CleaningServiceType =
  | "deep_clean"
  | "move_in_out"
  | "sofa_carpet"
  | "kitchen_bath"
  | "water_tank"
  | "office_clean";

export type CleaningListing = {
  id: number;
  listing_type?: "cleaning";
  service_type: CleaningServiceType;
  base_price: number;
  per_sqft_rate: number;
  team_size: number;
  equipment_included: boolean;
  service_areas?: string[];
  area: { id: number; name_en: string; name_bn: string; parent_id?: number | null };
  title: string;
  description: string;
  status: string;
  expires_at: string;
  created_at: string;
  images: string[];
  owner: {
    id: number;
    name?: string;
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

export function serviceLabel(type: string, locale: string) {
  const en: Record<string, string> = {
    deep_clean: "Full Home Deep Cleaning",
    move_in_out: "Move-In / Move-Out Cleaning",
    sofa_carpet: "Sofa & Carpet Wash",
    kitchen_bath: "Kitchen & Bathroom Deep Clean",
    water_tank: "Water Tank Cleaning",
    office_clean: "Office / Commercial Cleaning",
  };
  const bn: Record<string, string> = {
    deep_clean: "ফুল হোম ডিপ ক্লিনিং",
    move_in_out: "বাসা বদল (মুভ-ইন/আউট) ক্লিনিং",
    sofa_carpet: "সোফা ও কার্পেট ওয়াশ",
    kitchen_bath: "কিচেন ও বাথরুম ডিপ ক্লিন",
    water_tank: "পানির ট্যাংক পরিষ্কার",
    office_clean: "অফিস / কমার্শিয়াল ক্লিনিং",
  };
  return (locale === "en" ? en[type] : bn[type]) || type;
}

export default function CleaningCard({ item }: { item: CleaningListing }) {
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
      href={`/cleaning/${item.id}`}
      className={`${card} group flex flex-col overflow-hidden transition hover:border-teal-600 hover:shadow-md`}
    >
      <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden bg-emerald-50 text-emerald-700">
        {item.images[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.images[0]}
            alt={item.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <ShieldIcon size={48} />
        )}
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          <Badge tone="teal">{serviceLabel(item.service_type, locale)}</Badge>
          {item.equipment_included && (
            <Badge tone="green">{isEn ? "Equipment Included" : "সরঞ্জাম ও কেমিক্যালসহ"}</Badge>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
          <span>{resolvedArea && areaName(resolvedArea, locale)}</span>
          {item.owner.verified && (
            <span className="flex items-center gap-1 font-semibold text-emerald-700">
              <CheckIcon size={13} />
              {isEn ? "Verified Cleaner" : "ভেরিফাইড ক্লিনার"}
            </span>
          )}
        </div>

        <h3 className="line-clamp-1 text-[17px] font-bold text-slate-900 group-hover:text-teal-700">
          {item.title}
        </h3>

        <div className="mt-auto flex items-baseline justify-between border-t border-slate-100 pt-2.5">
          <div>
            <span className="text-xl font-bold text-slate-900">{money(item.base_price, locale)}</span>
            <span className="ml-1 text-xs text-slate-500">
              {isEn ? "starting package" : "শুরু প্যাকেজ"}
            </span>
          </div>
          <span className="text-xs font-medium text-slate-600">
            {item.team_size} {isEn ? "Staff" : "জন টিম"}
          </span>
        </div>
      </div>
    </Link>
  );
}