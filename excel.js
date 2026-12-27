'use strict';
/* Pembuat file .xlsx kecil tanpa pustaka luar. IDPEL dan nomor laporan ditulis sebagai teks supaya tidak berubah menjadi 5,43E+11.
   EXCEL.buat(namaSheet, [[judul, lebar], ...], [[isi, ...], ...]) → Blob. Isi: teks, angka, atau {t: milidetik} untuk waktu (ditulis WIB). */
const EXCEL = (() => {
  const x = s => String(s ?? '').replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).slice(0, 32000);
  const huruf = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const T = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1; t[i] = c; } return t; })();
  const crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; };
  function zip(file) { // tanpa kompresi
    const E = new TextEncoder(), isi = [], daftar = []; let pos = 0, nDaftar = 0;
    const kepala = (tanda, n, w) => { const b = new Uint8Array(n), v = new DataView(b.buffer); v.setUint32(0, tanda, true); w(v); return b; };
    file.forEach(([nama, teks]) => {
      const n = E.encode(nama), d = E.encode(teks), c = crc(d), awal = pos;
      const umum = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, c, true); v.setUint32(o + 14, d.length, true); v.setUint32(o + 18, d.length, true); v.setUint16(o + 22, n.length, true); };
      isi.push(kepala(0x04034b50, 30, v => umum(v, 4)), n, d); pos += 30 + n.length + d.length;
      daftar.push(kepala(0x02014b50, 46, v => { v.setUint16(4, 20, true); umum(v, 6); v.setUint32(42, awal, true); }), n); nDaftar += 46 + n.length;
    });
    const akhir = kepala(0x06054b50, 22, v => { v.setUint16(8, file.length, true); v.setUint16(10, file.length, true); v.setUint32(12, nDaftar, true); v.setUint32(16, pos, true); });
    return new Blob([...isi, ...daftar, akhir], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function buat(nama, kolom, baris) {
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/';
    const sel = (v, k, b, gaya) => {
      const r = huruf(k) + b;
      if (v === '' || v == null) return '';
      if (typeof v === 'number') return `<c r="${r}"><v>${v}</v></c>`;
      if (v.t !== undefined) return isFinite(v.t) ? `<c r="${r}" s="2"><v>${(v.t + 252e5) / 864e5 + 25569}</v></c>` : '';
      return `<c r="${r}" s="${gaya || 3}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
    };
    const ujung = huruf(kolom.length - 1) + (baris.length + 1);
    const sheet = `${H}<worksheet xmlns="${M}"><dimension ref="A1:${ujung}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${kolom.map((k, i) => `<col min="${i + 1}" max="${i + 1}" width="${k[1]}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${kolom.map((k, i) => sel(k[0], i, 1, 1)).join('')}</row>${baris.map((b, i) => `<row r="${i + 2}">${b.map((v, k) => sel(v, k, i + 2)).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${ujung}"/></worksheet>`;
    return zip([
      ['[Content_Types].xml', `${H}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
      ['_rels/.rels', `${H}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${H}<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="${x(nama)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${H}<styleSheet xmlns="${M}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy\\ hh:mm"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF07608F"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ['xl/worksheets/sheet1.xml', sheet]
    ]);
  }
  return { buat };
})();
