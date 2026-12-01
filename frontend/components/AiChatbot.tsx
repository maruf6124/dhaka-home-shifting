"use client";

import React, { useState } from "react";
import { useLocale } from "next-intl";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");

function buildAiUrl(path: string): string {
  if (!API_BASE) return path;
  if (API_BASE.endsWith("/api")) return `${API_BASE}${path}`;
  return `${API_BASE}/api${path}`;
}

export default function AiChatbot() {
  const locale = useLocale();
  const isBn = locale === "bn";

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [showRentInputs, setShowRentInputs] = useState(false);
  const [areaName, setAreaName] = useState("");
  const [rooms, setRooms] = useState("");
  const [sizeSqft, setSizeSqft] = useState("");
  const [rent, setRent] = useState("");
  const [loading, setLoading] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "welcome",
      role: "assistant",
      content: isBn
        ? "আসসালামু আলাইকুম! আমি Dhaka Home Shifting-এর AI সহায়ক। প্ল্যাটফর্মের নিয়ম, ডায়মন্ড/আনলক/রিফান্ড, KYC এবং এলাকা, রুম, স্কয়ারফিট ও ভাড়া অনুযায়ী ভাড়া যৌক্তিক কি না—সব বিষয়ে সাহায্য করতে পারি।"
        : "Hello! I am the Dhaka Home Shifting AI assistant. I can explain platform rules, diamond unlocks/refunds, KYC, and check whether a rent looks reasonable based on area, rooms, square feet, and rent.",
    },
  ]);

  const quickPrompts = isBn
    ? [
        "ডায়মন্ড আনলক ও রিফান্ডের নিয়ম কী?",
        "KYC ভেরিফিকেশন কীভাবে কাজ করে?",
        "মিরপুর ১০, ২ বেড, ৯০০ sq ft, ভাড়া ১৮,০০০ টাকা—ঠিক আছে কি?",
      ]
    : [
        "How do diamond unlocks and refunds work?",
        "How does KYC verification work?",
        "Mirpur 10, 2 bed, 900 sq ft, rent 18,000 BDT—is that fair?",
      ];

  async function sendMessage(textOverride?: string) {
    const rawText = (textOverride ?? input).trim();
    const extraParts: string[] = [];

    if (areaName.trim()) extraParts.push(isBn ? `এলাকা: ${areaName.trim()}` : `Area: ${areaName.trim()}`);
    if (rooms.trim()) extraParts.push(isBn ? `রুম: ${rooms.trim()}` : `Rooms: ${rooms.trim()}`);
    if (sizeSqft.trim()) extraParts.push(isBn ? `সাইজ: ${sizeSqft.trim()} sq ft` : `Size: ${sizeSqft.trim()} sq ft`);
    if (rent.trim()) extraParts.push(isBn ? `ভাড়া: ${rent.trim()} টাকা` : `Rent: ${rent.trim()} BDT`);

    const composedMessage =
      extraParts.length > 0
        ? `${rawText || (isBn ? "এই তথ্য অনুযায়ী ভাড়া কি যৌক্তিক?" : "Is this rent reasonable for these details?")} (${extraParts.join(", ")})`
        : rawText;

    if (!composedMessage || loading) return;

    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: "user",
      content: composedMessage,
    };

    const nextHistory = [...messages.slice(-6), userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput("");
    setLoading(true);

    try {
      const payload = {
        message: composedMessage,
        rooms: rooms.trim() ? Number(rooms) : null,
        size_sqft: sizeSqft.trim() ? Number(sizeSqft) : null,
        rent: rent.trim() ? Number(rent) : null,
        history: nextHistory.slice(0, -1),
      };

      let res = await fetch(buildAiUrl("/ai/chat"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept-Language": isBn ? "bn" : "en",
        },
        body: JSON.stringify(payload),
      });

      if (res.status === 404 && API_BASE && !API_BASE.endsWith("/api")) {
        res = await fetch(`${API_BASE}/ai/chat`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept-Language": isBn ? "bn" : "en",
          },
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      const replyText =
        typeof data?.reply === "string" && data.reply.trim()
          ? data.reply.trim()
          : isBn
            ? "দুঃখিত, এই মুহূর্তে উত্তর তৈরি করা যায়নি।"
            : "Sorry, could not generate a response right now.";

      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-a`, role: "assistant", content: replyText },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-e`,
          role: "assistant",
          content: isBn
            ? "সার্ভারের সাথে সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।"
            : "Could not reach the AI service. Please try again in a moment.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-20 right-4 z-50 lg:bottom-6 lg:right-6">
      {open && (
        <div className="mb-3 flex h-[500px] w-[340px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between bg-teal-700 px-4 py-3 text-white">
            <div>
              <p className="text-sm font-bold">
                {isBn ? "Dhaka Home Shifting AI" : "Dhaka Home Shifting AI"}
              </p>
              <p className="text-[11px] text-teal-100">
                {isBn ? "নিয়ম, KYC, ডায়মন্ড ও ভাড়া যাচাই" : "Rules, KYC, Diamonds & Rent Check"}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowRentInputs((v) => !v)}
                className="rounded-lg bg-white/15 px-2 py-1 text-[11px] font-medium hover:bg-white/25"
              >
                {isBn ? "ভাড়া চেক" : "Rent Check"}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close chat"
                className="rounded-lg px-2 py-1 text-sm font-bold hover:bg-white/15"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Optional Rent Check Fields */}
          {showRentInputs && (
            <div className="grid grid-cols-2 gap-2 border-b border-slate-200 bg-slate-50 p-2.5 text-xs">
              <input
                type="text"
                value={areaName}
                onChange={(e) => setAreaName(e.target.value)}
                placeholder={isBn ? "এলাকা (যেমন মিরপুর)" : "Area (e.g. Mirpur)"}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 outline-none focus:border-teal-600"
              />
              <input
                type="number"
                min={1}
                value={rooms}
                onChange={(e) => setRooms(e.target.value)}
                placeholder={isBn ? "রুম সংখ্যা" : "Rooms"}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 outline-none focus:border-teal-600"
              />
              <input
                type="number"
                min={80}
                value={sizeSqft}
                onChange={(e) => setSizeSqft(e.target.value)}
                placeholder={isBn ? "সাইজ (sq ft)" : "Size (sq ft)"}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 outline-none focus:border-teal-600"
              />
              <input
                type="number"
                min={500}
                value={rent}
                onChange={(e) => setRent(e.target.value)}
                placeholder={isBn ? "ভাড়া (৳)" : "Rent (BDT)"}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 outline-none focus:border-teal-600"
              />
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-sm">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                    m.role === "user"
                      ? "bg-teal-700 text-white"
                      : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-slate-100 px-3.5 py-2 text-xs text-slate-500">
                  {isBn ? "উত্তর তৈরি হচ্ছে..." : "Thinking..."}
                </div>
              </div>
            )}
          </div>

          {/* Quick Prompts */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-slate-50/70 px-3 py-2">
            {quickPrompts.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => sendMessage(qp)}
                disabled={loading}
                className="shrink-0 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-teal-800 hover:bg-teal-100 disabled:opacity-50"
              >
                {qp}
              </button>
            ))}
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2 border-t border-slate-200 p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isBn
                  ? "প্রশ্ন বা এলাকার তথ্য লিখুন..."
                  : "Ask a question or enter rent details..."
              }
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-teal-600"
            />
            <button
              type="submit"
              disabled={loading || (!input.trim() && !areaName.trim() && !rent.trim())}
              className="rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {isBn ? "পাঠান" : "Send"}
            </button>
          </form>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="ml-auto flex items-center gap-2 rounded-full bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-teal-800"
      >
        <span>✦</span>
        <span>{isBn ? "AI সহায়তা" : "Ask AI"}</span>
      </button>
    </div>
  );
}