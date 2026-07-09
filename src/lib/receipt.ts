import jsPDF from "jspdf";
import QRCode from "qrcode";

export interface ReceiptData {
  kind: "deposit" | "withdrawal" | "transfer" | "transaction";
  id: string;
  date: string | Date;
  amount: number;
  status: string;
  userName?: string | null;
  userPhone?: string | null;
  reference?: string | null;
  method?: string | null;
  destination?: string | null;
  description?: string | null;
  fees?: number;
  net?: number;
  newBalance?: number;
  receiptNumber?: string;
}

const ORANGE = "#FF6B35";
const GREEN = "#00D4AA";
const RED = "#EF4444";
const DARK = "#0F172A";

const fmt = (n: number) => `${Number(n || 0).toLocaleString("fr-FR")} FCFA`;

function statusColor(status: string) {
  const s = status.toLowerCase();
  if (["approved", "completed", "paid", "confirmé"].includes(s)) return GREEN;
  if (["rejected", "failed", "reversed"].includes(s)) return RED;
  return ORANGE;
}

function feePctFor(kind: ReceiptData["kind"]) {
  if (kind === "deposit") return 0.04;
  if (kind === "withdrawal") return 0.03;
  if (kind === "transfer") return 0.01;
  return 0;
}

function makeReceiptNumber(id: string) {
  // Deterministic ADS-2026-XXXXXX from id
  const hex = id.replace(/[^0-9a-f]/gi, "").slice(0, 6).toUpperCase().padEnd(6, "0");
  return `ADS-2026-${hex}`;
}

export async function generateReceipt(data: ReceiptData) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 48;
  const receiptNo = data.receiptNumber ?? makeReceiptNumber(data.id);

  // Auto-compute fees/net if not provided
  const pct = feePctFor(data.kind);
  const fees = data.fees ?? Math.round(Math.abs(data.amount) * pct);
  const net = data.net ?? Math.abs(data.amount) - fees;

  // Header
  doc.setFillColor(DARK);
  doc.rect(0, 0, W, 110, "F");
  doc.setFillColor(ORANGE);
  doc.rect(0, 110, W, 4, "F");

  doc.setTextColor("#FFFFFF").setFont("helvetica", "bold").setFontSize(22);
  doc.text("ADS PLATFORM", M, 50);
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor("#94A3B8");
  doc.text("Apprendre • Entreprendre • Gagner • Réussir", M, 68);
  doc.text("Niamey, Niger", M, 84);

  const titleMap: Record<string, string> = {
    deposit: "REÇU DE DÉPÔT",
    withdrawal: "REÇU DE RETRAIT",
    transfer: "REÇU DE TRANSFERT",
    transaction: "REÇU DE TRANSACTION",
  };
  doc.setTextColor("#FFFFFF").setFont("helvetica", "bold").setFontSize(12);
  doc.text(titleMap[data.kind] ?? "REÇU", W - M, 50, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor("#FFB88A");
  doc.text(`N° ${receiptNo}`, W - M, 68, { align: "right" });

  // Amount block
  let y = 160;
  doc.setTextColor("#64748B").setFontSize(10).setFont("helvetica", "normal");
  doc.text("MONTANT", M, y);
  doc.setTextColor(statusColor(data.status)).setFont("helvetica", "bold").setFontSize(30);
  doc.text(fmt(Math.abs(data.amount)), M, y + 32);

  // Status pill
  const sc = statusColor(data.status);
  doc.setFillColor(sc);
  doc.setTextColor("#FFFFFF").setFont("helvetica", "bold").setFontSize(9);
  const label = "CONFIRMÉ ✓";
  const pillW = doc.getTextWidth(label) + 20;
  doc.roundedRect(W - M - pillW, y + 8, pillW, 22, 11, 11, "F");
  doc.text(label, W - M - pillW / 2, y + 23, { align: "center" });

  // Fees breakdown
  y += 70;
  doc.setDrawColor("#E2E8F0");
  doc.line(M, y, W - M, y);
  y += 20;

  const rows: [string, string][] = [
    ["Date / Heure", new Date(data.date).toLocaleString("fr-FR")],
    ["Type", titleMap[data.kind] ?? "Transaction"],
  ];
  if (data.userName) rows.push(["Utilisateur", data.userName]);
  if (data.userPhone) rows.push(["Téléphone", data.userPhone]);
  if (data.method) rows.push(["Méthode", data.method]);
  if (data.destination) rows.push(["Destinataire", data.destination]);
  if (data.reference) rows.push(["Référence", data.reference]);
  rows.push(["Montant brut", fmt(Math.abs(data.amount))]);
  if (pct > 0) rows.push([`Frais (${(pct * 100).toFixed(0)} %)`, `- ${fmt(fees)}`]);
  if (pct > 0) rows.push(["Net", fmt(net)]);
  if (data.newBalance != null) rows.push(["Nouveau solde", fmt(data.newBalance)]);
  if (data.description) rows.push(["Description", data.description]);

  doc.setFontSize(10);
  for (const [k, v] of rows) {
    doc.setTextColor("#64748B").setFont("helvetica", "normal");
    doc.text(k, M, y);
    doc.setTextColor("#0F172A").setFont("helvetica", "bold");
    const lines = doc.splitTextToSize(String(v), W - M - 200);
    doc.text(lines, M + 170, y);
    y += 14 * Math.max(1, lines.length) + 4;
  }

  // QR code (verification)
  try {
    const qrPayload = `ADS|${receiptNo}|${data.id}|${Math.abs(data.amount)}`;
    const qrDataUrl = await QRCode.toDataURL(qrPayload, { margin: 0, width: 220 });
    doc.addImage(qrDataUrl, "PNG", W - M - 90, y + 10, 90, 90);
    doc.setFontSize(8).setTextColor("#64748B").setFont("helvetica", "normal");
    doc.text("Vérification", W - M - 45, y + 112, { align: "center" });
  } catch {
    // ignore QR errors
  }

  // Cachet
  doc.setDrawColor(GREEN).setLineWidth(1.5);
  doc.roundedRect(M, y + 20, 180, 60, 6, 6, "S");
  doc.setTextColor(GREEN).setFont("helvetica", "bold").setFontSize(11);
  doc.text("ADS PLATFORM", M + 90, y + 42, { align: "center" });
  doc.text("✓ VÉRIFIÉ", M + 90, y + 58, { align: "center" });
  doc.setFont("helvetica", "normal").setFontSize(7).setTextColor("#64748B");
  doc.text("Cachet numérique", M + 90, y + 72, { align: "center" });

  // Footer
  const fy = doc.internal.pageSize.getHeight() - 60;
  doc.setDrawColor("#E2E8F0").setLineWidth(0.5);
  doc.line(M, fy, W - M, fy);
  doc.setTextColor("#64748B").setFont("helvetica", "normal").setFontSize(9);
  doc.text("Merci de votre confiance. Ensemble, transformons votre téléphone en source de revenus.", M, fy + 16);
  doc.text("Support WhatsApp : +227 87 37 97 15", M, fy + 30);
  doc.setTextColor(ORANGE).setFont("helvetica", "bold");
  doc.text("ads-platform.com", W - M, fy + 30, { align: "right" });

  doc.save(`${receiptNo}.pdf`);
}
