import type { AttributionVerdict, FetchStatus } from "./types.js";

export const VERDICT_LABELS: Record<AttributionVerdict, string> = {
  YUKSEK_ESLESME: "Güçlü bağ",
  ORTA_SUPHE: "Olası bağ",
  DUSUK_BAGIMSIZ: "Bağ yok",
  YETERSIZ_VERI: "Yetersiz veri",
};

export const STATUS_LABELS: Record<FetchStatus, string> = {
  ok: "Okundu",
  redirected: "Başka siteye yönleniyor",
  blocked: "Engellendi",
  http_error: "Sayfa hatası",
  unreachable: "Ulaşılamadı",
};
