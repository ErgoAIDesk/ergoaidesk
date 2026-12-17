"""Laporan PDF sesi. Tidak menyertakan foto. Semua teks dari data pengguna di-escape untuk Paragraph."""
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .models import AnalysisSession

STATUS = {"sesuai": "Sesuai", "perlu_diperhatikan": "Perlu diperhatikan", "belum_dapat_dinilai": "Belum dapat dinilai"}
BASIS = {"terdeteksi": "Terdeteksi", "perkiraan": "Perkiraan", "dilaporkan": "Dilaporkan pengguna", "tidak_dapat_dinilai": "Tidak dapat dinilai"}
DISCLAIMER = ("Hasil ini adalah skrining awal yang bersifat perkiraan dan umum. Hasil dipengaruhi sudut kamera, pencahayaan, pakaian, "
              "bentuk tubuh, jenis kursi, dan kualitas model. Aplikasi tidak memberikan diagnosis dan tidak menggantikan evaluasi oleh "
              "ergonom atau petugas K3. Rentang awal dapat dikonfigurasi dan belum tentu telah ditinjau ahli.")


def _p(text, style):
    return Paragraph(escape(str(text)), style)


def build_pdf(s: AnalysisSession) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm,
                            title="Laporan Ergo AI Desk", author="Ergo AI Desk")
    ss = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=ss["Title"], fontSize=18, textColor=colors.HexColor("#0b3954"), alignment=0)
    h2 = ParagraphStyle("h2", parent=ss["Heading2"], fontSize=12, textColor=colors.HexColor("#0b3954"), spaceBefore=10)
    body = ParagraphStyle("b", parent=ss["BodyText"], fontSize=9.5, leading=13)
    small = ParagraphStyle("s", parent=body, fontSize=8, textColor=colors.HexColor("#475569"))
    cell = ParagraphStyle("c", parent=body, fontSize=8.5, leading=11)

    el = [_p("Laporan skrining awal workstation", h1)]
    if s.is_demo:
        el.append(_p("DATA SIMULASI - bukan hasil pengguna sungguhan", ParagraphStyle("d", parent=body, textColor=colors.HexColor("#b45309"))))
    when = s.created_at.strftime("%d-%m-%Y %H:%M UTC") if s.created_at else "-"
    view_txt = "Tampak atas (superior)" if getattr(s, "view", "lateral") == "superior" else "Tampak samping (lateral)"
    el += [_p(f"Waktu analisis: {when}  |  Sumber: {s.source}  |  {view_txt}", body),
           _p(f"Model: {s.model_name} ({s.model_version})  |  Versi ambang: {s.thresholds_version}", small),
           Spacer(1, 4), _p(s.overall.get("text", ""), body), _p("Aspek yang dinilai", h2)]

    rows = [[_p(x, cell) for x in ("Aspek", "Nilai", "Status", "Dasar", "Keyakinan")]]
    for m in s.metrics:
        v = m.get("value")
        v = int(v) if isinstance(v, float) and v.is_integer() else v
        val = "-" if v is None else f"{v}{m.get('unit') or ''}"
        conf = "-" if m.get("confidence") is None or m.get("basis") == "dilaporkan" else f"{round(m['confidence'] * 100)}%"
        rows.append([_p(m.get("label", ""), cell), _p(val, cell), _p(STATUS.get(m.get("status"), "-"), cell), _p(BASIS.get(m.get("basis"), "-"), cell), _p(conf, cell)])
    t = Table(rows, colWidths=[56 * mm, 22 * mm, 36 * mm, 34 * mm, 26 * mm], repeatRows=1)
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e2eef0")), ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#94a3b8")),
                           ("VALIGN", (0, 0), (-1, -1), "TOP"), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")])]))
    el.append(t)

    el.append(_p("Alasan setiap status", h2))
    for m in s.metrics:
        el.append(_p(f"{m.get('label', '')}: {m.get('reason', '')}", body))

    recos = []
    for m in s.metrics:
        r = m.get("recommendation")
        if r and r not in recos:
            recos.append(r)
    el.append(_p("Rekomendasi penyesuaian", h2))
    el += [_p(f"{i}. {r}", body) for i, r in enumerate(recos, 1)] or [_p("Tidak ada penyesuaian yang ditandai dari aspek yang dapat dinilai.", body)]

    na = [m for m in s.metrics if m.get("status") == "belum_dapat_dinilai"]
    if na:
        el.append(_p("Belum dapat dinilai", h2))
        el += [_p(f"{m.get('label', '')}: {m.get('reason', '')}", body) for m in na]

    cov = getattr(s, "coverage", None) or {}
    cells = cov.get("cells") or []
    bad = [c for c in cells if c.get("state") in ("none", "partial")]
    if cells:
        sm = cov.get("summary") or {}
        el.append(_p("Bagian tubuh yang tidak dapat dianalisis", h2))
        el.append(_p(f"Dari {sm.get('total', len(cells))} bagian yang dinilai pada tampak ini: {sm.get('ok', 0)} jelas, "
                     f"{sm.get('partial', 0)} kurang jelas, {sm.get('none', 0)} tidak terlihat.", body))
        for c in bad:
            tag = "Tidak terlihat" if c.get("state") == "none" else "Kurang jelas"
            aff = c.get("affects") or []
            extra = f" Aspek terdampak: {', '.join(aff)}." if aff else ""
            el.append(_p(f"{c.get('label', '')} ({tag}): {c.get('reason', '')}{extra}", body))
        for n in cov.get("notApplicable") or []:
            el.append(_p(f"Tidak dinilai pada tampak ini - {n.get('label', '')}: {n.get('reason', '')}", small))

    el += [_p("Keterbatasan", h2), _p(DISCLAIMER, body), Spacer(1, 6),
           _p("Laporan ini tidak memuat foto atau video. Hanya angka hasil analisis.", small)]
    doc.build(el)
    return buf.getvalue()
