// Builds an A4 landscape PDF from tech pack pages, one image per page, without the print dialog.
const loadScript = src => new Promise((res, rej) => {
  if (document.querySelector(`script[src="${src}"]`)) return res();
  const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s);
});
let exporting = false;
export async function exportPdf(html, filename, btn) {
  if (exporting) return;
  exporting = true;
  const label = btn.textContent; btn.disabled = true; btn.textContent = 'Building PDF…';
  const host = document.createElement('div'); host.className = 'tp-export'; host.innerHTML = html; document.body.append(host);
  try {
    await Promise.all([loadScript('/vendor/html2canvas.min.js'), loadScript('/vendor/jspdf.umd.min.js')]);
    await Promise.all([...host.querySelectorAll('img')].filter(i => !i.complete).map(i => new Promise(res => { i.onload = i.onerror = res; })));
    const pdf = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
    const pages = [...host.querySelectorAll('.tp-page')];
    for (let i = 0; i < pages.length; i++) {
      btn.textContent = `Building PDF ${i + 1}/${pages.length}`;
      const canvas = await window.html2canvas(pages[i], { scale: 2.5, backgroundColor: '#ffffff', useCORS: true, logging: false });
      if (i) pdf.addPage('a4', 'landscape');
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
    }
    pdf.save(filename.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf');
  } catch (e) {
    console.error(e);
    alert('The PDF could not be built (' + e.message + '). You can still use Print and choose "Save as PDF", with paper size A4, landscape.');
  } finally {
    host.remove(); btn.disabled = false; btn.textContent = label; exporting = false;
  }
}
