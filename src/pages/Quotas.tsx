import { useEffect, useState } from "react";
import { supabase } from "../lib.ts";

export type ProviderQuota = {
  key: string;
  name: string;
  enabled: boolean;
  unit: "usd" | "calls";
  free_per_cycle: number;
  used: number;
  remaining: number;
  ads_left: number;
  renews_at: string;
  priority: number;
  notes: string | null;
};

const fmt = (q: ProviderQuota, n: number) => (q.unit === "usd" ? `USD ${Number(n).toFixed(2)}` : `${Math.floor(Number(n))} consultas`);
const day = (d: string) => new Date(d).toLocaleDateString("es-AR", { day: "numeric", month: "short" });

/**
 * Cupo gratis de cada herramienta de scraping en su ciclo del mes. Las búsquedas usan sola
 * la primera (en este orden) que esté activa y tenga cupo; cuando se le acaba, pasan a la siguiente.
 */
export default function Quotas({ compact }: { compact?: boolean }) {
  const [rows, setRows] = useState<ProviderQuota[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    supabase.from("provider_usage").select("*").order("priority").then(({ data }) => setRows((data ?? []) as ProviderQuota[]));
  }, []);
  if (rows.length === 0) return null;
  const active = rows.filter((q) => q.enabled);
  const next = active.find((q) => q.ads_left >= 30);
  const total = active.reduce((n, q) => n + Number(q.ads_left), 0);
  return (
    <div className="quotas-wrap">
      <button type="button" className="quotas-toggle small" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "Ocultar créditos de scraping" : "Ver créditos de scraping"}
      </button>
      {open && (
    <div className={`quotas small${compact ? " compact" : ""}`}>
      <b>Scraping gratis de este mes</b> · quedan unos {total.toLocaleString("es-AR")} anuncios
      {next ? <> · ahora se usa <b>{next.name}</b></> : <> · <span className="warn">no queda cupo en ninguna</span></>}
      <ul>
        {(compact ? active : rows).map((q) => {
          const pct = q.free_per_cycle > 0 ? Math.min(100, (Number(q.remaining) / Number(q.free_per_cycle)) * 100) : 0;
          return (
            <li key={q.key} className={q.enabled ? "" : "muted"}>
              <span className="q-name">{q.name}</span>
              {q.enabled ? (
                <>
                  <span className="q-bar"><i style={{ width: `${pct}%` }} /></span>
                  <span>
                    quedan {fmt(q, q.remaining)} de {fmt(q, q.free_per_cycle)} (≈ {Number(q.ads_left).toLocaleString("es-AR")} anuncios) · se renueva el {day(q.renews_at)}
                  </span>
                </>
              ) : (
                <span>todavía no está activa</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
      )}
    </div>
  );
}
