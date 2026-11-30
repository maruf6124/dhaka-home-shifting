"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import type { GoodsListing } from "@/components/GoodsCard";
import { BuildingIcon, Diamond, PlusIcon } from "@/components/icons";
import { Alert, Badge, Empty, Spinner, btn, card } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { dateText, digits, money } from "@/lib/format";
import { useRequireUser } from "@/lib/useRequireUser";

type MyListing = { id: number; type: string; title: string; rent: number; area_bn: string; area_en: string; status: string; expired: boolean; expires_at: string; image: string | null };
type MyUnlock = { id: number; listing_id: number; title: string; room_id: number; refunded: boolean; refund_reason: string | null; created_at: string; link: string };
type OwnerReport = { id: number; listing_id: number; title: string; reason: string; note: string | null; created_at: string };

const statusTone: Record<string, "green" | "slate" | "amber" | "red"> = {
  active: "green",
  rented: "slate",
  sold: "slate",
  donated: "slate",
  expired: "amber",
  hidden: "red",
  removed: "red",
};

export default function DashboardPage() {
  const t = useTranslations("dash");
  const tc = useTranslations("common");
  const locale = useLocale();
  const isEn = locale === "en";
  const { user, reload } = useRequireUser();
  const [tab, setTab] = useState<"posts" | "unlocks" | "reports">("posts");
  const [posts, setPosts] = useState<MyListing[] | null>(null);
  const [goodsPosts, setGoodsPosts] = useState<GoodsListing[]>([]);
  const [unlocks, setUnlocks] = useState<MyUnlock[]>([]);
  const [reports, setReports] = useState<OwnerReport[]>([]);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(() => {
    api<MyListing[]>("/users/me/listings").then(setPosts).catch(() => setPosts([]));
    api<GoodsListing[]>("/goods/mine").then(setGoodsPosts).catch(() => setGoodsPosts([]));
    api<MyUnlock[]>("/unlocks/mine").then(setUnlocks).catch(() => undefined);
    api<OwnerReport[]>("/reports/on-my-listings").then(setReports).catch(() => undefined);
  }, []);
  useEffect(() => { if (user) load(); }, [user, load]);

  if (!user || posts === null) return <Spinner />;

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setMsg(null);
    try {
      await fn();
      setMsg({ kind: "ok", text: ok });
      load();
      reload();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof ApiError ? e.message : tc("error") });
    }
  };

  const roles = user.roles.filter((r) => r.role !== "client");
  const hasAnyPosts = posts.length > 0 || goodsPosts.length > 0;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6">
      <section className="flex flex-col gap-4 rounded-3xl bg-slate-900 p-6 text-white">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-teal-400 text-2xl font-bold text-teal-950">{user.name.slice(0, 1)}</span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold">{user.name}</h1>
            <p className="truncate text-sm text-slate-300">{user.email} · {digits(user.phone, locale)}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="slate">{t("client")}</Badge>
          {roles.map((r) => <Badge key={r.role} tone={r.kyc_status === "verified" ? "green" : r.kyc_status === "pending" ? "amber" : "red"}>{t(`role.${r.role}`)} · {t(`kyc.${r.kyc_status}`)}</Badge>)}
          <Link href="/become-provider" className="rounded-full border border-dashed border-slate-500 px-2.5 py-0.5 text-xs font-bold text-slate-200">+ {t("addRole")}</Link>
        </div>
        <Link href="/wallet" className="flex items-center gap-2 self-start rounded-xl bg-slate-800 px-4 py-2 font-bold"><Diamond />{t("balance", { n: digits(user.balance, locale) })}</Link>
      </section>

      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      {reports.length > 0 && <Alert kind="warn">{t("reportsWaiting", { n: digits(reports.length, locale) })}</Alert>}

      <div role="tablist" className="flex gap-1 rounded-xl bg-slate-200 p-1 sm:self-start">
        {(["posts", "unlocks", "reports"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`min-h-[42px] flex-1 rounded-lg px-4 font-semibold sm:flex-none ${tab === k ? "bg-white shadow-sm" : "text-slate-600"}`}>{t(`tab.${k}`)}</button>
        ))}
      </div>

      {tab === "posts" && (
        !hasAnyPosts ? (
          <Empty title={t("noPosts")}>
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/post" className={btn.primary}><PlusIcon />{t("newPost")}</Link>
              <Link href="/goods/post" className={btn.outline}><PlusIcon />{isEn ? "Post Sell / Donate" : "বিক্রি / ডোনেট পোস্ট"}</Link>
            </div>
          </Empty>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <Link href="/post" className={btn.outline}><PlusIcon />{t("newPost")}</Link>
              <Link href="/goods/post" className={btn.outline}><PlusIcon />{isEn ? "Post Sell / Donate" : "বিক্রি / ডোনেট পোস্ট"}</Link>
            </div>

            {posts.map((p) => {
              const status = p.expired && p.status === "active" ? "expired" : p.status;
              return (
                <article key={`rent-${p.id}`} className={`${card} flex flex-wrap items-center gap-4 p-4`}>
                  <span className="flex h-16 w-16 flex-none items-center justify-center overflow-hidden rounded-xl bg-teal-700 text-teal-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.image ? <img src={p.image} alt="" className="h-full w-full object-cover" /> : <BuildingIcon />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/rent/${p.id}`} className="font-bold hover:text-teal-700">{p.title}</Link>
                    <p className="text-sm text-slate-600">{money(p.rent, locale)} · {isEn ? p.area_en : p.area_bn} · {t("expires", { d: dateText(p.expires_at, locale) })}</p>
                  </div>
                  <Badge tone={statusTone[status] || "slate"}>{t(`status.${status}`)}</Badge>
                  <div className="flex gap-2">
                    {status === "active" && <button className={btn.outline} onClick={() => act(() => api(`/rent/${p.id}/status`, { method: "POST", body: { status: "rented" } }), t("updated"))}>{t("markRented")}</button>}
                    {status === "rented" && <button className={btn.ghost} onClick={() => act(() => api(`/rent/${p.id}/status`, { method: "POST", body: { status: "active" } }), t("updated"))}>{t("reactivate")}</button>}
                    {status === "expired" && <button className={btn.outline} onClick={() => act(() => api(`/rent/${p.id}/renew`, { method: "POST" }), t("renewed"))}>{t("renew")}</button>}
                    <Link href={`/post?edit=${p.id}`} className={btn.ghost}>{t("edit")}</Link>
                  </div>
                </article>
              );
            })}

            {goodsPosts.length > 0 && (
              <div className="mt-2 flex flex-col gap-3">
                <h2 className="text-lg font-bold text-slate-800">
                  {isEn ? "Buy, Sell & Donate Posts" : "কেনাবেচা ও ডোনেট পোস্টসমূহ"}
                </h2>
                {goodsPosts.map((g) => {
                  const isExpired = new Date(g.expires_at).getTime() < Date.now() && g.status === "active";
                  const status = isExpired ? "expired" : g.status;
                  const isDonate = g.type === "donate";
                  const statusText =
                    status === "sold"
                      ? isEn ? "Sold" : "বিক্রিত"
                      : status === "donated"
                      ? isEn ? "Donated" : "ডোনেট সম্পন্ন"
                      : t(`status.${status}`);

                  return (
                    <article key={`goods-${g.id}`} className={`${card} flex flex-wrap items-center gap-4 p-4`}>
                      <span className="flex h-16 w-16 flex-none items-center justify-center overflow-hidden rounded-xl bg-amber-100 text-2xl">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {g.images[0] ? <img src={g.images[0]} alt="" className="h-full w-full object-cover" /> : (isDonate ? "🎁" : "🛋️")}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/goods/${g.id}`} className="font-bold hover:text-teal-700">{g.title}</Link>
                          <Badge tone={isDonate ? "green" : "teal"}>{isDonate ? (isEn ? "Donate" : "ডোনেট") : (isEn ? "Sell" : "বিক্রি")}</Badge>
                        </div>
                        <p className="text-sm text-slate-600">
                          {isDonate ? (isEn ? "Free" : "ফ্রি") : money(g.price, locale)} · {isEn ? g.area.name_en : g.area.name_bn} · {t("expires", { d: dateText(g.expires_at, locale) })}
                        </p>
                      </div>
                      <Badge tone={statusTone[status] || "slate"}>{statusText}</Badge>
                      <div className="flex flex-wrap gap-2">
                        {status === "active" && (
                          <button
                            className={btn.outline}
                            onClick={() =>
                              act(
                                () => api(`/goods/${g.id}/status`, { method: "PATCH", body: { status: isDonate ? "donated" : "sold" } }),
                                t("updated")
                              )
                            }
                          >
                            {isDonate ? (isEn ? "Mark Donated" : "ডোনেট সম্পন্ন") : (isEn ? "Mark Sold" : "বিক্রি সম্পন্ন")}
                          </button>
                        )}
                        {(status === "sold" || status === "donated") && (
                          <button
                            className={btn.ghost}
                            onClick={() => act(() => api(`/goods/${g.id}/status`, { method: "PATCH", body: { status: "active" } }), t("updated"))}
                          >
                            {t("reactivate")}
                          </button>
                        )}
                        {status === "expired" && (
                          <button className={btn.outline} onClick={() => act(() => api(`/goods/${g.id}/renew`, { method: "POST" }), t("renewed"))}>
                            {t("renew")}
                          </button>
                        )}
                        <Link href={`/goods/post?edit=${g.id}`} className={btn.ghost}>{t("edit")}</Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )
      )}

      {tab === "unlocks" && (
        unlocks.length === 0 ? <Empty title={t("noUnlocks")}><Link href="/rent" className={btn.outline}>{t("browse")}</Link></Empty> : (
          <ul className="flex flex-col gap-3">
            {unlocks.map((u) => {
              const old = Date.now() - new Date(u.created_at + "Z").getTime() > 48 * 3600 * 1000;
              return (
                <li key={u.id} className={`${card} flex flex-wrap items-center gap-3 p-4`}>
                  <div className="min-w-0 flex-1">
                    <Link href={u.link} className="font-bold hover:text-teal-700">{u.title}</Link>
                    <p className="text-sm text-slate-600">{dateText(u.created_at, locale)}{u.refunded && <> · <span className="font-semibold text-amber-800">{t("refunded")}</span></>}</p>
                  </div>
                  {!u.refunded && <Link href={`/messages?room=${u.room_id}`} className={btn.outline}>{t("chat")}</Link>}
                  {!u.refunded && old && (
                    <button className={btn.ghost} onClick={() => act(() => api(`/unlocks/${u.id}/claim-refund`, { method: "POST" }), t("refundOk"))}>{t("claimRefund")}</button>
                  )}
                </li>
              );
            })}
          </ul>
        )
      )}

      {tab === "reports" && (
        reports.length === 0 ? <Empty title={t("noReports")} /> : (
          <ul className="flex flex-col gap-3">
            {reports.map((r) => (
              <li key={r.id} className={`${card} flex flex-col gap-2 p-4`}>
                <b>{r.title}</b>
                <p className="text-sm text-slate-700">{t(`reason.${r.reason}`)}{r.note && <> — “{r.note}”</>}</p>
                {r.reason === "already_rented" && (
                  <button className={`${btn.outline} self-start`} onClick={() => act(() => api(`/reports/${r.id}/owner-confirm-rented`, { method: "POST" }), t("confirmedRented"))}>
                    {t("confirmRented")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  );
}