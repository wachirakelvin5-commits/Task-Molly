import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

/** The task history download, for clients and providers: a heading, one row per task and a total. */
export function buildHistoryPdf(opts: { title: string; name: string; columns: string[]; rows: string[][]; total: string }): jsPDF {
  const pdf = new jsPDF();
  pdf.setFontSize(16);
  pdf.text(opts.title, 14, 18);
  pdf.setFontSize(9);
  pdf.text(`${opts.name} • Generated ${new Date().toLocaleString()}`, 14, 25);
  let end = 32;
  autoTable(pdf, {
    startY: end,
    head: [opts.columns],
    body: opts.rows,
    headStyles: { fillColor: [26, 29, 32] },
    styles: { fontSize: 8 },
    didDrawPage: (page) => { end = page.cursor?.y ?? end; },
  });
  // Start a new page when the table filled the last one.
  if (end + 10 > pdf.internal.pageSize.getHeight() - 10) {
    pdf.addPage();
    end = 10;
  }
  pdf.text(opts.total, 14, end + 10);
  return pdf;
}
