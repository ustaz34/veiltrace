import { VERSION } from "./constants.js";
import { STATUS_LABELS, VERDICT_LABELS } from "./labels.js";
import type { ClusteringResult, DomainDna, PairReport } from "./types.js";

/** 20251229235942 -> 2025-12-29 */
function formatStamp(stamp: string): string {
  return stamp.replace(/^(\d{4})(\d\d)(\d\d).*$/, "$1-$2-$3");
}

function describeProfile(p: DomainDna): string {
  const signals = Object.values(p.signals).reduce((n, list) => n + list.length, 0);
  const details = [`${signals} iz`];
  if (p.bundleScan) details.push(`${p.bundleScan.scannedUrls.length} JS paketi`);
  if (p.status === "redirected") details.push(`-> ${p.fetchedUrl}`);
  if (p.archivedAt) details.push(`arşiv kopyası ${formatStamp(p.archivedAt)}`);
  if (p.error) details.push(p.error);
  return `${STATUS_LABELS[p.status]} (${details.join(", ")})`;
}

export function formatTextReport(
  profiles: DomainDna[],
  reports: PairReport[],
  clustering?: ClusteringResult,
  title = `VeilTrace v${VERSION}`
): string {
  const lines: string[] = [title, "", "ALAN ADLARI"];

  for (const p of profiles) {
    lines.push(`  ${p.domain}: ${describeProfile(p)}`);
    for (const warning of p.warnings) lines.push(`    ! ${warning}`);
  }

  if (clustering) {
    lines.push("", `KÜMELER (eşik ${clustering.threshold})`);
    if (clustering.clusters.length === 0) lines.push("  Küme bulunamadı.");
    for (const c of clustering.clusters) {
      lines.push(
        `  #${c.id} ${c.domains.join(", ")}`,
        `     ortalama ${c.avgScore}, en yüksek ${c.maxScore}`
      );
      if (c.topSignals.length > 0) {
        lines.push(`     ${c.topSignals.join("\n     ")}`);
      }
    }
    if (clustering.isolatedDomains.length > 0) {
      lines.push(`  Bağ bulunmayan: ${clustering.isolatedDomains.join(", ")}`);
    }
    if (clustering.inconclusiveDomains.length > 0) {
      lines.push(
        `  Sonuca varılamayan (sayfa okunamadı): ${clustering.inconclusiveDomains.join(", ")}`
      );
    }
  }

  const linked = reports.filter((r) => r.evidence.length > 0);
  lines.push("", "ORTAK İZLER");
  for (const r of linked) {
    lines.push(
      `  ${r.pair[0]} <-> ${r.pair[1]}: ${r.score}/100, ${VERDICT_LABELS[r.verdict]}`
    );
    for (const ev of r.evidence) {
      const kind = ev.strength === "ownership" ? "" : " (destekleyici)";
      lines.push(
        `    +${ev.effectiveWeight} ${ev.category}${kind}: ${ev.sharedValues.join(", ")}`
      );
    }
    if (r.capped) {
      lines.push("    Yalnızca destekleyici iz var; puan eşiğin altında tutuldu.");
    }
  }
  const silent = reports.length - linked.length;
  if (silent > 0) lines.push(`  ${silent} çiftte ortak iz yok.`);

  lines.push(
    "",
    "Puan bir olasılık değildir. Ortak iz, aynı sahip kadar aynı ajans veya aynı altyapı anlamına da gelebilir."
  );
  return lines.join("\n");
}
