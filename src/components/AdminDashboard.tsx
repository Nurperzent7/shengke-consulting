"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import type { Locale } from "@/lib/constants";
import type { SiteContacts } from "@/lib/site-types";

type LeadStatus = "new" | "contacted" | "done" | "spam";
type Tab = "leads" | "contacts" | "content";

type Lead = {
  id: string;
  type: string;
  name: string;
  phone: string;
  email?: string;
  company?: string;
  topic?: string;
  date?: string;
  time?: string;
  format?: string;
  locale?: string;
  status: LeadStatus;
  createdAt: string;
};

type Stats = {
  total: number;
  newCount: number;
  today: number;
  storage: "postgres" | "memory";
};

const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "Новая",
  contacted: "На связи",
  done: "Закрыта",
  spam: "Спам",
};

const SECTION_LABELS: Record<string, string> = {
  hero: "Главный экран",
  stats: "Цифры",
  aboutPreview: "О компании (превью)",
  aboutPage: "Страница «О компании»",
  legalEntity: "Реквизиты",
  team: "Команда",
  cases: "Кейсы",
  partnerNetwork: "Партнёрская сеть",
  results: "Результаты",
  footer: "Подвал",
};

const LOCALES: Locale[] = ["kk", "ru", "en", "zh"];

export function AdminDashboard({ initiallyAuthed }: { initiallyAuthed: boolean }) {
  const [authed, setAuthed] = useState(initiallyAuthed);
  const [token, setToken] = useState("");
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<Tab>("content");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const [leads, setLeads] = useState<Lead[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | LeadStatus>("all");
  const [selected, setSelected] = useState<Lead | null>(null);

  const [contacts, setContacts] = useState<SiteContacts | null>(null);
  const [locale, setLocale] = useState<Locale>("kk");
  const [section, setSection] = useState("hero");
  const [sectionJson, setSectionJson] = useState("");
  const [sectionKeys, setSectionKeys] = useState<string[]>([]);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const params = new URLSearchParams();
      if (status !== "all") params.set("status", status);
      if (query.trim()) params.set("q", query.trim());
      const res = await fetch(`/api/admin/leads?${params.toString()}`, { credentials: "include" });
      if (res.status === 401) {
        setAuthed(false);
        return;
      }
      if (!res.ok) throw new Error("load_failed");
      const data = (await res.json()) as { leads: Lead[]; stats: Stats };
      setLeads(data.leads);
      setStats(data.stats);
    } catch {
      setMessage("Не удалось загрузить заявки.");
    } finally {
      setLoading(false);
    }
  }, [query, status]);

  const loadContent = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const res = await fetch(`/api/admin/content?locale=${locale}`, { credentials: "include" });
      if (res.status === 401) {
        setAuthed(false);
        return;
      }
      if (!res.ok) throw new Error("load_failed");
      const data = (await res.json()) as {
        contacts: SiteContacts;
        content: { sections: Record<string, unknown>; sectionKeys: string[] };
      };
      setContacts(data.contacts);
      setSectionKeys(data.content.sectionKeys);
      const current = data.content.sectionKeys.includes(section)
        ? section
        : data.content.sectionKeys[0] || "hero";
      setSection(current);
      setSectionJson(JSON.stringify(data.content.sections[current] ?? {}, null, 2));
    } catch {
      setMessage("Не удалось загрузить контент сайта.");
    } finally {
      setLoading(false);
    }
  }, [locale, section]);

  useEffect(() => {
    if (!authed) return;
    if (tab === "leads") void loadLeads();
    else void loadContent();
  }, [authed, tab, loadLeads, loadContent]);

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) {
        setLoginError("Неверный токен или доступ временно ограничен.");
        return;
      }
      setToken("");
      setAuthed(true);
    } catch {
      setLoginError("Ошибка входа.");
    } finally {
      setLoading(false);
    }
  }

  async function onLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthed(false);
    setLeads([]);
    setSelected(null);
    setContacts(null);
  }

  async function updateStatus(id: string, next: LeadStatus) {
    const res = await fetch(`/api/admin/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (!res.ok) {
      setMessage("Не удалось обновить статус.");
      return;
    }
    const data = (await res.json()) as { lead: Lead };
    setLeads((prev) => prev.map((item) => (item.id === id ? data.lead : item)));
    setSelected((prev) => (prev?.id === id ? data.lead : prev));
    void loadLeads();
  }

  async function removeLead(id: string) {
    if (!window.confirm("Удалить заявку безвозвратно?")) return;
    const res = await fetch(`/api/admin/leads/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setMessage("Не удалось удалить заявку.");
      return;
    }
    setSelected(null);
    void loadLeads();
  }

  async function saveContacts(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!contacts) return;
    setLoading(true);
    setMessage("");
    try {
      const res = await fetch("/api/admin/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "contacts", data: contacts }),
      });
      if (!res.ok) throw new Error("save_failed");
      const data = (await res.json()) as { contacts: SiteContacts };
      setContacts(data.contacts);
      setMessage("Контакты сохранены. Обновите публичные страницы.");
    } catch {
      setMessage("Не удалось сохранить контакты.");
    } finally {
      setLoading(false);
    }
  }

  async function saveSection() {
    setLoading(true);
    setMessage("");
    try {
      const parsed = JSON.parse(sectionJson) as unknown;
      const res = await fetch("/api/admin/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "section", locale, section, data: parsed }),
      });
      if (!res.ok) throw new Error("save_failed");
      const data = (await res.json()) as {
        content: { sections: Record<string, unknown> };
      };
      setSectionJson(JSON.stringify(data.content.sections[section] ?? {}, null, 2));
      setMessage("Контент сохранён и сразу виден на сайте.");
    } catch {
      setMessage("Проверьте JSON и попробуйте снова.");
    } finally {
      setLoading(false);
    }
  }

  async function resetSection() {
    if (!window.confirm("Сбросить секцию к тексту из кода?")) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "reset-section", locale, section }),
      });
      if (!res.ok) throw new Error("reset_failed");
      const data = (await res.json()) as {
        content: { sections: Record<string, unknown> };
      };
      setSectionJson(JSON.stringify(data.content.sections[section] ?? {}, null, 2));
      setMessage("Секция сброшена к исходной.");
    } catch {
      setMessage("Не удалось сбросить секцию.");
    } finally {
      setLoading(false);
    }
  }

  const storageNote = useMemo(() => {
    if (!stats) return "";
    return stats.storage === "postgres"
      ? "Хранение заявок: Postgres"
      : "Хранение заявок: память процесса";
  }, [stats]);

  if (!authed) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center px-4 py-10">
        <form
          onSubmit={onLogin}
          className="w-full rounded-[1.5rem] border border-[rgba(12,28,56,0.08)] bg-white p-6 shadow-[0_20px_50px_rgba(10,28,56,0.08)]"
        >
          <div className="text-[11px] font-semibold tracking-[0.18em] text-[#8F7130] uppercase">
            Shengke Admin
          </div>
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl">Вход</h1>
          <p className="mt-2 text-sm text-[#5F6F84]">
            Админка для заявок и правок текстов/контактов сайта.
          </p>
          <label className="mt-6 block text-sm">
            <span className="mb-1.5 block font-medium">APP_ADMIN_TOKEN</span>
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="w-full rounded-xl border border-[#E1DACD] bg-[#F8F5EF] px-3.5 py-2.5 outline-none focus:border-[#C9A227]"
              autoComplete="current-password"
              required
            />
          </label>
          {loginError && <p className="mt-3 text-sm text-red-700">{loginError}</p>}
          <button type="submit" disabled={loading} className="btn-primary mt-5 w-full justify-center disabled:opacity-60">
            {loading ? "Проверка…" : "Войти"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 border-b border-[rgba(12,28,56,0.08)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.18em] text-[#8F7130] uppercase">
            Shengke Admin
          </div>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl">Управление сайтом</h1>
          <p className="mt-1 text-sm text-[#5F6F84]">
            Меняйте контакты и тексты — они сразу отображаются на публичных страницах.
          </p>
        </div>
        <button type="button" onClick={() => void onLogout()} className="btn-outline">
          Выйти
        </button>
      </header>

      <nav className="mt-5 flex flex-wrap gap-2">
        {(
          [
            ["content", "Контент сайта"],
            ["contacts", "Контакты"],
            ["leads", "Заявки"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              tab === id
                ? "bg-[#0A1C38] text-white"
                : "border border-[#E1DACD] bg-white text-[#0A1C38] hover:bg-[#F8F5EF]"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {message && (
        <p className="mt-4 rounded-xl border border-[#E1DACD] bg-white px-4 py-3 text-sm text-[#0A1C38]">
          {message}
        </p>
      )}

      {tab === "leads" && (
        <LeadsPanel
          loading={loading}
          leads={leads}
          stats={stats}
          storageNote={storageNote}
          query={query}
          status={status}
          selected={selected}
          onQuery={setQuery}
          onStatus={setStatus}
          onSelect={setSelected}
          onRefresh={() => void loadLeads()}
          onUpdateStatus={updateStatus}
          onRemove={removeLead}
        />
      )}

      {tab === "contacts" && contacts && (
        <ContactsPanel
          contacts={contacts}
          loading={loading}
          onChange={setContacts}
          onSave={saveContacts}
        />
      )}

      {tab === "content" && (
        <ContentPanel
          locale={locale}
          section={section}
          sectionKeys={sectionKeys}
          sectionJson={sectionJson}
          loading={loading}
          onLocale={(value) => {
            setLocale(value);
          }}
          onSection={async (value) => {
            setSection(value);
            const res = await fetch(`/api/admin/content?locale=${locale}`, {
              credentials: "include",
            });
            if (!res.ok) return;
            const data = (await res.json()) as {
              content: { sections: Record<string, unknown> };
            };
            setSectionJson(JSON.stringify(data.content.sections[value] ?? {}, null, 2));
          }}
          onJson={setSectionJson}
          onSave={() => void saveSection()}
          onReset={() => void resetSection()}
        />
      )}
    </div>
  );
}

function LeadsPanel(props: {
  loading: boolean;
  leads: Lead[];
  stats: Stats | null;
  storageNote: string;
  query: string;
  status: "all" | LeadStatus;
  selected: Lead | null;
  onQuery: (v: string) => void;
  onStatus: (v: "all" | LeadStatus) => void;
  onSelect: (lead: Lead) => void;
  onRefresh: () => void;
  onUpdateStatus: (id: string, status: LeadStatus) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[#5F6F84]">{props.storageNote}</p>
        <button type="button" onClick={props.onRefresh} className="btn-outline">
          Обновить
        </button>
      </div>
      <section className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Всего" value={props.stats?.total ?? "—"} />
        <StatCard label="Новые" value={props.stats?.newCount ?? "—"} />
        <StatCard label="Сегодня" value={props.stats?.today ?? "—"} />
      </section>
      <section className="flex flex-col gap-3 sm:flex-row">
        <input
          value={props.query}
          onChange={(e) => props.onQuery(e.target.value)}
          placeholder="Поиск: имя, телефон, компания…"
          className="w-full rounded-xl border border-[#E1DACD] bg-white px-3.5 py-2.5 outline-none focus:border-[#C9A227]"
        />
        <select
          value={props.status}
          onChange={(e) => props.onStatus(e.target.value as "all" | LeadStatus)}
          className="rounded-xl border border-[#E1DACD] bg-white px-3.5 py-2.5 outline-none focus:border-[#C9A227] sm:w-48"
        >
          <option value="all">Все статусы</option>
          <option value="new">Новые</option>
          <option value="contacted">На связи</option>
          <option value="done">Закрытые</option>
          <option value="spam">Спам</option>
        </select>
      </section>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="overflow-hidden rounded-[1.25rem] border border-[rgba(12,28,56,0.08)] bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-[#F8F5EF] text-[11px] tracking-[0.12em] text-[#5F6F84] uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Когда</th>
                  <th className="px-4 py-3 font-semibold">Клиент</th>
                  <th className="px-4 py-3 font-semibold">Тема</th>
                  <th className="px-4 py-3 font-semibold">Статус</th>
                </tr>
              </thead>
              <tbody>
                {props.loading && props.leads.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-[#5F6F84]">
                      Загрузка…
                    </td>
                  </tr>
                ) : props.leads.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-[#5F6F84]">
                      Заявок пока нет.
                    </td>
                  </tr>
                ) : (
                  props.leads.map((lead) => (
                    <tr
                      key={lead.id}
                      onClick={() => props.onSelect(lead)}
                      className={`cursor-pointer border-t border-[#F0EAE0] transition hover:bg-[#FBF8F2] ${
                        props.selected?.id === lead.id ? "bg-[#FBF8F2]" : ""
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-[#5F6F84]">
                        {formatDate(lead.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{lead.name}</div>
                        <div className="text-[#5F6F84]">{lead.phone}</div>
                      </td>
                      <td className="max-w-[14rem] truncate px-4 py-3">{lead.topic || "—"}</td>
                      <td className="px-4 py-3">
                        <StatusPill status={lead.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        <aside className="rounded-[1.25rem] border border-[rgba(12,28,56,0.08)] bg-white p-5">
          {!props.selected ? (
            <p className="text-sm text-[#5F6F84]">Выберите заявку слева.</p>
          ) : (
            <div className="space-y-4">
              <h2 className="font-[family-name:var(--font-display)] text-2xl">{props.selected.name}</h2>
              <dl className="grid gap-3 text-sm">
                <Detail label="Телефон" value={props.selected.phone} href={`tel:${props.selected.phone}`} />
                <Detail
                  label="Email"
                  value={props.selected.email || "—"}
                  href={props.selected.email ? `mailto:${props.selected.email}` : undefined}
                />
                <Detail label="Компания" value={props.selected.company || "—"} />
                <Detail label="Тема" value={props.selected.topic || "—"} />
                <Detail
                  label="Дата / время"
                  value={`${props.selected.date || "—"} ${props.selected.time || ""}`.trim()}
                />
              </dl>
              <select
                value={props.selected.status}
                onChange={(e) =>
                  void props.onUpdateStatus(props.selected!.id, e.target.value as LeadStatus)
                }
                className="w-full rounded-xl border border-[#E1DACD] bg-[#F8F5EF] px-3.5 py-2.5"
              >
                {(Object.keys(STATUS_LABELS) as LeadStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {STATUS_LABELS[key]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void props.onRemove(props.selected!.id)}
                className="rounded-full border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700"
              >
                Удалить
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function ContactsPanel({
  contacts,
  loading,
  onChange,
  onSave,
}: {
  contacts: SiteContacts;
  loading: boolean;
  onChange: (value: SiteContacts) => void;
  onSave: (e: FormEvent<HTMLFormElement>) => void;
}) {
  function setField<K extends keyof SiteContacts>(key: K, value: SiteContacts[K]) {
    onChange({ ...contacts, [key]: value });
  }

  return (
    <form onSubmit={onSave} className="mt-6 space-y-5 rounded-[1.25rem] border border-[rgba(12,28,56,0.08)] bg-white p-5 sm:p-6">
      <p className="text-sm text-[#5F6F84]">
        Эти данные видны в футере, на странице контактов, в WhatsApp/WeChat кнопках.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Телефон (Алихан)" value={contacts.alikhan} onChange={(v) => setField("alikhan", v)} />
        <Field label="Телефон (налоги)" value={contacts.tax} onChange={(v) => setField("tax", v)} />
        <Field label="Телефон (Китай)" value={contacts.luoChina} onChange={(v) => setField("luoChina", v)} />
        <Field label="Телефон (Ло КЗ)" value={contacts.luoKz} onChange={(v) => setField("luoKz", v)} />
        <Field label="Email" value={contacts.email} onChange={(v) => setField("email", v)} />
        <Field label="WeChat ID" value={contacts.wechatId} onChange={(v) => setField("wechatId", v)} />
        <Field label="WhatsApp (цифры)" value={contacts.whatsapp} onChange={(v) => setField("whatsapp", v)} />
        <Field label="БИН" value={contacts.bin} onChange={(v) => setField("bin", v)} />
        <Field label="2ГИС URL" value={contacts.map2gis} onChange={(v) => setField("map2gis", v)} />
        <Field label="WeChat QR path" value={contacts.wechatQr} onChange={(v) => setField("wechatQr", v)} />
      </div>
      <div className="grid gap-4">
        <Field
          label="Адрес (KK)"
          value={contacts.address.kk}
          onChange={(v) => setField("address", { ...contacts.address, kk: v })}
        />
        <Field
          label="Адрес (RU)"
          value={contacts.address.ru}
          onChange={(v) => setField("address", { ...contacts.address, ru: v })}
        />
        <Field
          label="Адрес (EN)"
          value={contacts.address.en}
          onChange={(v) => setField("address", { ...contacts.address, en: v })}
        />
        <Field
          label="Адрес (ZH)"
          value={contacts.address.zh}
          onChange={(v) => setField("address", { ...contacts.address, zh: v })}
        />
      </div>
      <button type="submit" disabled={loading} className="btn-primary disabled:opacity-60">
        {loading ? "Сохранение…" : "Сохранить контакты"}
      </button>
    </form>
  );
}

function ContentPanel({
  locale,
  section,
  sectionKeys,
  sectionJson,
  loading,
  onLocale,
  onSection,
  onJson,
  onSave,
  onReset,
}: {
  locale: Locale;
  section: string;
  sectionKeys: string[];
  sectionJson: string;
  loading: boolean;
  onLocale: (locale: Locale) => void;
  onSection: (section: string) => void | Promise<void>;
  onJson: (value: string) => void;
  onSave: () => void;
  onReset: () => void;
}) {
  return (
    <div className="mt-6 space-y-4 rounded-[1.25rem] border border-[rgba(12,28,56,0.08)] bg-white p-5 sm:p-6">
      <p className="text-sm text-[#5F6F84]">
        Выберите язык и блок сайта. Редактируйте JSON и сохраните — изменения появятся на
        https://shengkeconsulting.kz и в опубликованном приложении после деплоя/публикации.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <select
          value={locale}
          onChange={(e) => onLocale(e.target.value as Locale)}
          className="rounded-xl border border-[#E1DACD] bg-[#F8F5EF] px-3.5 py-2.5"
        >
          {LOCALES.map((item) => (
            <option key={item} value={item}>
              {item.toUpperCase()}
            </option>
          ))}
        </select>
        <select
          value={section}
          onChange={(e) => void onSection(e.target.value)}
          className="w-full rounded-xl border border-[#E1DACD] bg-[#F8F5EF] px-3.5 py-2.5"
        >
          {sectionKeys.map((key) => (
            <option key={key} value={key}>
              {SECTION_LABELS[key] || key}
            </option>
          ))}
        </select>
      </div>
      <textarea
        value={sectionJson}
        onChange={(e) => onJson(e.target.value)}
        spellCheck={false}
        className="min-h-[420px] w-full rounded-xl border border-[#E1DACD] bg-[#FBF8F2] px-3.5 py-3 font-mono text-[13px] leading-relaxed outline-none focus:border-[#C9A227]"
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onSave} disabled={loading} className="btn-primary disabled:opacity-60">
          {loading ? "Сохранение…" : "Сохранить блок"}
        </button>
        <button type="button" onClick={onReset} className="btn-outline">
          Сбросить к исходному
        </button>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-[#E1DACD] bg-[#F8F5EF] px-3.5 py-2.5 outline-none focus:border-[#C9A227]"
      />
    </label>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-[1.15rem] border border-[rgba(12,28,56,0.08)] bg-white px-4 py-4">
      <div className="text-[11px] font-semibold tracking-[0.14em] text-[#5F6F84] uppercase">{label}</div>
      <div className="mt-2 font-[family-name:var(--font-display)] text-3xl">{value}</div>
    </div>
  );
}

function StatusPill({ status }: { status: LeadStatus }) {
  const tones: Record<LeadStatus, string> = {
    new: "bg-amber-50 text-amber-800 border-amber-200",
    contacted: "bg-sky-50 text-sky-800 border-sky-200",
    done: "bg-emerald-50 text-emerald-800 border-emerald-200",
    spam: "bg-slate-100 text-slate-600 border-slate-200",
  };
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${tones[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

function Detail({
  label,
  value,
  href,
}: {
  label: string;
  value: string;
  href?: string;
}) {
  return (
    <div>
      <dt className="text-[11px] font-semibold tracking-[0.12em] text-[#5F6F84] uppercase">{label}</dt>
      <dd className="mt-1">
        {href ? (
          <a href={href} className="font-medium text-[#1A3F8F] hover:underline">
            {value}
          </a>
        ) : (
          <span className="font-medium">{value}</span>
        )}
      </dd>
    </div>
  );
}

function formatDate(value: string) {
  try {
    return new Intl.DateTimeFormat("ru-RU", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}
