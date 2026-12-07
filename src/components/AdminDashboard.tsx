"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type LeadStatus = "new" | "contacted" | "done" | "spam";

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

export function AdminDashboard({ initiallyAuthed }: { initiallyAuthed: boolean }) {
  const [authed, setAuthed] = useState(initiallyAuthed);
  const [token, setToken] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loading, setLoading] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | LeadStatus>("all");
  const [selected, setSelected] = useState<Lead | null>(null);
  const [message, setMessage] = useState("");

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const params = new URLSearchParams();
      if (status !== "all") params.set("status", status);
      if (query.trim()) params.set("q", query.trim());
      const res = await fetch(`/api/admin/leads?${params.toString()}`, {
        credentials: "include",
      });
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

  useEffect(() => {
    if (authed) void loadLeads();
  }, [authed, loadLeads]);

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

  const storageNote = useMemo(() => {
    if (!stats) return "";
    return stats.storage === "postgres"
      ? "Хранение: Postgres"
      : "Хранение: память процесса (для продакшена задайте DATABASE_URL)";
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
            Введите админ-токен. Публичная часть сайта его не показывает.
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
          <button
            type="submit"
            disabled={loading}
            className="btn-primary mt-5 w-full justify-center disabled:opacity-60"
          >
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
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl">Заявки на консультацию</h1>
          <p className="mt-1 text-sm text-[#5F6F84]">{storageNote}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void loadLeads()} className="btn-outline">
            Обновить
          </button>
          <button type="button" onClick={() => void onLogout()} className="btn-outline">
            Выйти
          </button>
        </div>
      </header>

      <section className="mt-6 grid gap-3 sm:grid-cols-3">
        <StatCard label="Всего" value={stats?.total ?? "—"} />
        <StatCard label="Новые" value={stats?.newCount ?? "—"} />
        <StatCard label="Сегодня" value={stats?.today ?? "—"} />
      </section>

      <section className="mt-6 flex flex-col gap-3 sm:flex-row">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Поиск: имя, телефон, компания…"
          className="w-full rounded-xl border border-[#E1DACD] bg-white px-3.5 py-2.5 outline-none focus:border-[#C9A227]"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as "all" | LeadStatus)}
          className="rounded-xl border border-[#E1DACD] bg-white px-3.5 py-2.5 outline-none focus:border-[#C9A227] sm:w-48"
        >
          <option value="all">Все статусы</option>
          <option value="new">Новые</option>
          <option value="contacted">На связи</option>
          <option value="done">Закрытые</option>
          <option value="spam">Спам</option>
        </select>
      </section>

      {message && <p className="mt-4 text-sm text-red-700">{message}</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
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
                {loading && leads.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-[#5F6F84]">
                      Загрузка…
                    </td>
                  </tr>
                ) : leads.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-[#5F6F84]">
                      Заявок пока нет.
                    </td>
                  </tr>
                ) : (
                  leads.map((lead) => (
                    <tr
                      key={lead.id}
                      onClick={() => setSelected(lead)}
                      className={`cursor-pointer border-t border-[#F0EAE0] transition hover:bg-[#FBF8F2] ${
                        selected?.id === lead.id ? "bg-[#FBF8F2]" : ""
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-[#5F6F84]">
                        {formatDate(lead.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{lead.name}</div>
                        <div className="text-[#5F6F84]">{lead.phone}</div>
                      </td>
                      <td className="px-4 py-3 max-w-[14rem] truncate">{lead.topic || "—"}</td>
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
          {!selected ? (
            <p className="text-sm text-[#5F6F84]">Выберите заявку слева, чтобы открыть детали.</p>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="text-[11px] font-semibold tracking-[0.14em] text-[#8F7130] uppercase">
                  Заявка
                </div>
                <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl">{selected.name}</h2>
                <p className="mt-1 text-sm text-[#5F6F84]">{formatDate(selected.createdAt)}</p>
              </div>

              <dl className="grid gap-3 text-sm">
                <Detail label="Телефон" value={selected.phone} href={`tel:${selected.phone}`} />
                <Detail label="Email" value={selected.email || "—"} href={selected.email ? `mailto:${selected.email}` : undefined} />
                <Detail label="Компания" value={selected.company || "—"} />
                <Detail label="Тема" value={selected.topic || "—"} />
                <Detail label="Дата / время" value={`${selected.date || "—"} ${selected.time || ""}`.trim()} />
                <Detail label="Формат" value={selected.format || "—"} />
                <Detail label="Язык" value={selected.locale || "—"} />
              </dl>

              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Статус</span>
                <select
                  value={selected.status}
                  onChange={(e) => void updateStatus(selected.id, e.target.value as LeadStatus)}
                  className="w-full rounded-xl border border-[#E1DACD] bg-[#F8F5EF] px-3.5 py-2.5 outline-none focus:border-[#C9A227]"
                >
                  {(Object.keys(STATUS_LABELS) as LeadStatus[]).map((key) => (
                    <option key={key} value={key}>
                      {STATUS_LABELS[key]}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-wrap gap-2 pt-2">
                {selected.phone && (
                  <a href={`https://wa.me/${selected.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="btn-primary !min-h-0 !py-2.5">
                    WhatsApp
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void removeLead(selected.id)}
                  className="rounded-full border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700"
                >
                  Удалить
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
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
