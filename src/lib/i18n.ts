"use client";

import { useSyncExternalStore } from "react";
import { NL } from "./i18n-nl";
import { MISSIONS_NL } from "./missions-nl";

/**
 * Tiny translation layer. The English text is the key, so untranslated strings
 * simply show in English. Placeholders look like {name}.
 *
 *   const { t } = useI18n();
 *   t("{by} is accusing you", { by: "Sam" })
 */
export type Lang = "en" | "nl";
export const LANGS: { code: Lang; label: string }[] = [
  { code: "nl", label: "Nederlands" },
  { code: "en", label: "English" },
];

const STORAGE_KEY = "secret-mission-lang";
let current: Lang = "en";
let initialised = false;
const listeners = new Set<() => void>();

function detect(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "nl" || saved === "en") return saved;
  } catch {
    /* storage unavailable */
  }
  const langs = typeof navigator !== "undefined" ? navigator.languages ?? [navigator.language] : [];
  return langs.some((l) => l?.toLowerCase().startsWith("nl")) ? "nl" : "en";
}

function ensureInit() {
  if (initialised || typeof window === "undefined") return;
  initialised = true;
  current = detect();
  document.documentElement.lang = current;
}

export function getLang(): Lang {
  ensureInit();
  return current;
}

export function setLang(lang: Lang) {
  ensureInit();
  current = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* storage unavailable */
  }
  document.documentElement.lang = lang;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

type Vars = Record<string, unknown>;

function fill(text: string, vars?: Vars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined || vars[k] === null ? m : String(vars[k])));
}

function translate(lang: Lang, key: string, vars?: Vars): string {
  const text = lang === "nl" ? NL[key] ?? key : key;
  return fill(text, vars);
}

function missionIn<T extends { title: string; description?: string | null }>(lang: Lang, m: T): T {
  if (lang !== "nl") return m;
  const nl = MISSIONS_NL[m.title];
  if (!nl) return m;
  return { ...m, title: nl.title, description: m.description == null ? m.description : nl.description };
}

function titleIn(lang: Lang, title: string | null | undefined): string {
  if (!title) return title ?? "";
  if (lang !== "nl") return title;
  return MISSIONS_NL[title]?.title ?? title;
}

/** Translate outside React (errors, plain helper functions). */
export function tr(key: string, vars?: Vars): string {
  return translate(getLang(), key, vars);
}

/**
 * Re-renders the component when the language changes. The first render after
 * page load uses English (same as the server), then switches, so hydration matches.
 */
export function useI18n() {
  const lang = useSyncExternalStore(subscribe, getLang, () => "en" as Lang);
  return {
    lang,
    setLang,
    t: (key: string, vars?: Vars) => translate(lang, key, vars),
    /** Missions are stored in English; show the Dutch text when there is one. */
    mission: <T extends { title: string; description?: string | null }>(m: T) => missionIn(lang, m),
    /** Just a mission title (log entries, reveal screens). */
    title: (t: string | null | undefined) => titleIn(lang, t),
  };
}
