import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL ?? "http://localhost:54321",
  import.meta.env.VITE_SUPABASE_ANON_KEY ?? "public-anon-key",
);

export type Media = { type: "video" | "image"; url: string; thumb?: string | null };

export type Ad = {
  id: string;
  platform: string;
  ad_archive_id: string;
  page_name: string | null;
  body: string | null;
  title: string | null;
  cta: string | null;
  link_url: string | null;
  format: "video" | "image" | "carousel";
  media: Media[];
  countries: string[];
  publisher_platforms: string[];
  start_date: string | null;
  end_date: string | null;
  is_active: boolean | null;
  snapshot_url: string;
  angle: string | null;
  hook: string | null;
  hook_type: string | null;
  why_it_works: string | null;
  adaptation: string | null;
  ai_score: number | null;
  ai_summary: string | null;
  score: number | null;
  variations: number | null;
  days_active: number;
  first_seen: string;
  video_analysis?: VideoAnalysis | null;
  video_status?: "pending" | "processing" | "done" | "error" | null;
  direct_sale?: boolean | null;
  video_error?: string | null;
};

/** Lo que devuelve el análisis del video completo (imagen + audio). */
export type VideoAnalysis = {
  duracion_seg: number;
  transcripcion: string;
  texto_en_pantalla: string[];
  hook_visual: string;
  hook_audio: string;
  escenas: { desde_seg: number; hasta_seg: number; descripcion: string }[];
  tipo_creativo: string;
  quien_habla: string;
  ritmo: string;
  audio: string;
  cta: string;
  por_que_funciona: string;
  como_replicarlo: string;
};

export type Client = {
  id: string;
  name: string;
  rubro: string | null;
  drive_folder_url: string | null;
  creativos_folder_url: string | null;
  logo_url: string | null;
  website: string | null;
  instagram: string | null;
  usp: string | null;
  target: string | null;
  messages: string[];
  tone: string | null;
  avoid: string | null;
  competitors: string[];
  keywords: string[];
  notes: string | null;
};

export const HOOK_TYPES = [
  "Pregunta",
  "Dolor / problema",
  "Demostración de producto",
  "Detalle / calidad",
  "Testimonio / UGC",
  "Antes y después / comparación",
  "Oferta / precio",
  "Lifestyle / aspiracional",
  "Proceso / fabricación",
  "Novedad / lanzamiento",
  "Autoridad / datos",
  "Otro",
];

export type Search = {
  id: string;
  client_id: string | null;
  rubro: string;
  keywords: string[];
  countries: string[];
  media_type: string;
  max_per_query: number;
  status: string;
  progress: string | null;
  progress_pct: number | null;
  error: string | null;
  total_found: number;
  recurring: boolean;
  created_at: string;
  event: string | null;
  max_total: number | null;
  stats?: Record<string, number> | null;
};

const STAT_LABELS: [string, string][] = [
  ["ya_en_biblioteca", "ya estaban en la biblioteca"], ["catalogo", "de catálogo"], ["sin_archivo", "sin video ni imagen"],
  ["otro_formato", "de otro formato"], ["marketplace", "de marketplaces o marcas gigantes"], ["del_cliente", "del propio cliente"],
  ["no_relevante_segun_ia", "de otro rubro"], ["no_es_venta_directa", "no eran venta directa"],
  ["misma_pieza", "la misma pieza repetida"], ["repetido", "repetidos"], ["tope_por_marca", "pasaban el tope de 3 por marca"],
];
/** Qué pasó con lo que trajo una búsqueda: cuántos trajo, cuántos guardó y por qué se descartó el resto. */
export function searchSummary(st: Record<string, number> | null | undefined): string | null {
  if (!st || !st.traidos) return null;
  const why = STAT_LABELS.filter(([k]) => st[k] > 0).sort((a, b) => st[b[0]] - st[a[0]]).map(([k, l]) => `${st[k]} ${l}`);
  return `Trajo ${st.traidos} y guardó ${st.guardados ?? 0}${st.de_marcas_competidoras ? ` (${st.de_marcas_competidoras} de marcas competidoras)` : ""}.` +
    (why.length ? ` Descartó: ${why.join(", ")}.` : "");
}

export type AdGroup = {
  id: string;
  client_id: string | null;
  name: string;
  ad_ids: string[];
  hook_ids: string[];
  created_at: string;
  updated_at: string;
};

export type Pedido = {
  id: string;
  slug: string;
  client_id: string | null;
  title: string;
  objective: string | null;
  notes: string | null;
  artifact_url: string | null;
  drive_url: string | null;
  created_at: string;
  kind: "aon" | "evento";
  event_name: string | null;
  event_date: string | null;
  period: string | null;
  platform: string;
  detail_level: DetailLevel;
  deadline: string | null;
  delivery_url: string | null;
  formats: string | null;
  hook_ad_ids: string[];
  intro: string | null;
  refs_note: string | null;
  hooks: { hook: string; tipo?: string; por_que?: string }[];
  specs: { titulo: string; items: string[] }[];
  before_notes: string[];
};

/** Qué tan detallado va el pedido: algunos clientes quieren solo guion y referencia, otros cómo grabarlo. */
export type DetailLevel = "guion" | "grabacion" | "completo";
export const DETAIL_LEVELS: [DetailLevel, string, string][] = [
  ["guion", "Solo guion + referencia", "Hook, desarrollo y cierre al lado de cada referencia."],
  ["grabacion", "Guion + cómo grabarlo", "Suma sugerencias de grabación: planos, lugar, ritmo, duración."],
  ["completo", "Completo (estructura madre)", "Ángulo, etapa del embudo, tipo de creativo, formato, guion, grabación, adaptaciones, hooks sugeridos y cómo se entrega."],
];

export type PedidoItem = {
  id?: string;
  pedido_id?: string;
  ad_id: string | null;
  position: number;
  piece_name: string | null;
  format: string | null;
  angle: string | null;
  script: string | null;
  notes: string | null;
  code: string | null;
  title: string | null;
  group_name: string | null;
  funnel: "fria" | "caliente" | null;
  creative_type: string | null;
  hook: string | null;
  development: string | null;
  closing: string | null;
  scene: string | null;
  headline: string | null;
  subhead: string | null;
  recording_tips: string | null;
  duration: string | null;
  adaptations: string | null;
  ref_beats: string | null;
};

export const ANGLES = [
  "Precio / promo",
  "Calidad / materiales",
  "Comodidad / calce",
  "Estilo / outfit",
  "Versatilidad",
  "Durabilidad",
  "Regalo",
  "Prueba social",
  "Fabricación / industria nacional",
  "Envío / cambios / garantía",
  "Lanzamiento / novedad",
  "Otro",
];

export const APP_NAME = "Pedido de Creativos";

export const COUNTRIES: [string, string][] = [
  ["AR", "Argentina"],
  ["UY", "Uruguay"],
  ["CL", "Chile"],
  ["PY", "Paraguay"],
  ["BO", "Bolivia"],
  ["PE", "Perú"],
  ["CO", "Colombia"],
  ["EC", "Ecuador"],
  ["MX", "México"],
  ["ES", "España"],
  ["US", "Estados Unidos"],
  ["BR", "Brasil"],
];

/** Países que se marcan por defecto: Argentina y siempre otros mercados con buen contenido */
export const DEFAULT_COUNTRIES = ["AR", "ES", "MX", "US", "CO", "CL"];

/** Para qué es la búsqueda: en los eventos se buscan solo anuncios de venta directa */
export const EVENTS = ["Black Friday", "Cyber Monday", "Hot Sale", "Navidad", "Día del Padre", "Día de la Madre", "Día del Niño", "San Valentín", "Rebajas / liquidación"];

export const PIECE_FORMATS = ["Reel 9:16", "Story 9:16", "Feed 4:5", "Feed 1:1", "Carrusel", "Estático 4:5"];

export function formatLabel(f: string) {
  return f === "video" ? "Video" : f === "carousel" ? "Carrusel" : "Imagen";
}
