/* Pemisah laporan: teks tempelan (Copy APKT / pesan grup / format bebas) → daftar laporan.
   Semua hasil tetap dicek admin sebelum menjadi WO. */
'use strict';
const PARSER = (() => {
  const WILAYAH = [ // dicari di alamat, urutan dari yang paling spesifik
    ['Ciputat Timur', /ciputat timur|cempaka putih|cireundeu|cirendeu|pisangan|legoso|pondok ranji|rempoa|\brengas\b/i],
    ['Pamulang', /pamulang|bambu apus|benda baru|pondok benda|pondok cabe|kedaung/i],
    ['Cinere/Gandul', /cinere|gandul|pangkalan jati/i],
    ['Cilandak', /cilandak|pondok labu|pd\.? labu|lebak bulus|cipete selatan|gandaria selatan/i],
    ['Ciputat', /ciputat|cipayung|jombang|s[ae]rua|sawah baru|sawah lama/i]
  ];
  const wilayah = s => (WILAYAH.find(w => w[1].test(s || '')) || [''])[0];
  const LABEL = [
    ['noLaporan', /^(?:no(?:mor|\.)?\s*(?:laporan|lapor|tiket|pengaduan)(?:\s*pln)?|id laporan)/i],
    ['waktu', /^(?:(?:waktu|tgl|tanggal|jam)\.?\s*(?:lapor(?:an)?|pengaduan|masuk)|waktu|tanggal|tgl)/i],
    ['idpel', /^(?:id\s*pel(?:anggan)?|no(?:mor|\.)?\s*(?:id\s*)?pel(?:anggan)?|id)(?:\s*\/\s*no(?:mor|\.)?\s*meter)?/i],
    ['nama', /^(?:nama(?:\s*(?:pelanggan|lengkap|plg))?|a\.?n\.?|atas nama)/i],
    ['pelapor', /^(?:nama\s*)?pelapor/i],
    ['hp', /^(?:(?:no(?:mor|\.)?\s*)?(?:hp|h\.p|telp(?:on)?|tlp|telepon|wa|whatsapp|handphone|kontak|cp)\.?(?:\s*(?:pelanggan|pelapor|aktif|\/\s*wa))*)/i],
    ['alamat', /^(?:alamat(?:\s*(?:pelanggan|pelapor|lengkap|rumah))?|almt|lokasi)/i],
    ['jenis', /^(?:jenis\s*(?:meter|kwh|to|wo)|tipe\s*meter|kwh\s*meter|meter)/i],
    ['catatan', /^(?:keterangan(?:\s*lokasi)?|ket|catatan|note|uraian|permasalahan|keluhan|isi\s*(?:laporan|keluhan)|deskripsi|detail(?:\s*(?:laporan|keluhan))?|patokan)/i]
  ];
  const JUDUL = /laporan\s+keluhan|mohon\s+(?:di\s*)?(?:informasi|info|bantu|tindak)|^\s*\[\d{1,2}[.:]\d{2}(?:[.:]\d{2})?,\s*\d{1,2}\/\d{1,2}\/\d{2,4}\]/i;
  const PENUTUP = /^[\s*_]*(?:mohon\s+tindak\s*lanjut\s+dan\s+bantuannya[\s.!]*|yth\.?|@.*)[\s*_]*$/i; // baris penutup APKT, bukan isi laporan
  const WA = /^\s*\[(\d{1,2})[.:](\d{2})(?:[.:]\d{2})?,\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})\]\s*[^:]*:\s*/;
  const ID = /(?<!\d)5\d{3}[ .-]?\d{4}[ .-]?\d{4}(?!\d)/g; // IDPEL Ciputat berawalan 5, jadi tidak tertukar dengan No. HP
  const HP = /(?<![\dA-Za-z])(?:\+?\s?62[\s-]?|0)?8\d(?:[\s.-]?\d){7,10}(?!\d)/g;
  const NOLAP = /\b[A-Z]{1,3}\d{10,14}\b/;
  const ALAMAT = /\b(?:jl|jln|jalan|gg|gang|blok|blk|rt|rw|komp|komplek|kompleks|perum|perumahan|kp|kampung|kav|kavling|residence|cluster|apartemen|kel|kec|no)\b\.?/i;
  const CEK_TAMBAHAN = 'IDPEL ini disebut di keterangan laporan yang sama. Periksa nama dan alamatnya, atau hapus kalau bukan.';
  const satu = s => String(s || '').replace(/[ \t]+/g, ' ').trim();

  function hp(s) {
    const out = [];
    for (const m of String(s || '').match(HP) || []) {
      let d = m.replace(/\D/g, '');
      if (d.startsWith('62')) d = '0' + d.slice(2); else if (d.startsWith('8')) d = '0' + d;
      if (/^08\d{8,11}$/.test(d) && !out.includes(d)) out.push(d);
    }
    return out;
  }
  const BL = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
  function waktu(s) { // selalu dibaca sebagai WIB
    s = String(s || '');
    let m = /(\d{4})-(\d{2})-(\d{2})[T ,]+(\d{1,2})[.:](\d{2})/.exec(s), a;
    if (m) a = [m[1], m[2], m[3], m[4], m[5]];
    else if ((m = /(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})[ ,]+(?:pukul |jam )?(\d{1,2})[.:](\d{2})/i.exec(s))) a = [m[3], m[2], m[1], m[4], m[5]];
    else if ((m = /(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{2,4})[ ,]+(?:pukul |jam )?(\d{1,2})[.:](\d{2})/i.exec(s)) && BL[m[2].toLowerCase()]) a = [m[3], BL[m[2].toLowerCase()], m[1], m[4], m[5]];
    if (!a) return '';
    a = a.map(Number); if (a[0] < 100) a[0] += 2000;
    if (a[1] < 1 || a[1] > 12 || a[2] < 1 || a[2] > 31 || a[3] > 23 || a[4] > 59) return '';
    const p = n => String(n).padStart(2, '0');
    return `${a[0]}-${p(a[1])}-${p(a[2])}T${p(a[3])}:${p(a[4])}:00+07:00`;
  }
  const ids = s => [...new Set((s.match(ID) || []).map(x => x.replace(/\D/g, '')))];
  function label(line) {
    const l = line.replace(/^[\s*_•\-–>\d.)]*(?=[A-Za-z])/, '').replace(/[*_]/g, '');
    for (const [k, re] of LABEL) {
      const m = re.exec(l); if (!m) continue;
      const sisa = l.slice(m[0].length), t = /^(?:\s*[:=]|\s+[-–](?=\s))\s*(.*)$/.exec(sisa);
      if (t) return [k, t[1]];
      if (!sisa.trim() && k !== 'jenis' && k !== 'pelapor') return [k, '']; // label sendirian, isinya di baris berikut
      if ((k === 'idpel' || k === 'hp') && /^[\s.]*[+\d]/.test(sisa)) return [k, sisa.trim()];
    }
    const u = /^([A-Za-z][A-Za-z ./]{1,28}?)\s*:\s*(.*)$/.exec(l);
    return u ? ['lain', u[2] ? `${u[1]}: ${u[2]}` : ''] : null;
  }

  function tabel(lines) { // tempelan dari Excel yang ada judul kolomnya: tiap baris menjadi laporan berlabel
    const out = []; let H = null;
    for (const l of lines) {
      const c = l.split('\t').map(x => x.trim());
      if (c.length < 2) { if (l.trim()) H = null; out.push(l); continue; }
      const judul = c.map(x => { const y = label(x); return y && !y[1] ? x.replace(/\s*:$/, '') : ''; });
      if (judul.filter(Boolean).length > 1 && !ids(l).length) { H = c; continue; }
      if (H) { out.push('', ...c.map((x, i) => x && `${H[i] || 'Catatan'}: ${x}`).filter(Boolean), ''); } else out.push(l);
    }
    return out;
  }
  function belah(l) { // satu baris berisi semuanya: "Idpel: 5.., Nama: .., Alamat: .." atau "idpel 5.. an Budi alamat Jl .. hp 08.."
    const re = /(?:^|[\s,;|]+)((?:id\s*pel(?:anggan)?|a\.?n\.?|atas nama|nama(?: pelanggan)?|alamat|(?:no\.?\s*)?(?:hp|telp|wa)|keluhan|keterangan|ket)\b\.?)\s*[:=]?\s+(?=\S)/gi;
    return (l.match(re) || []).length < 2 ? [l] : l.replace(re, (m, k) => `\n${k}: `).split('\n').filter(x => x.trim());
  }
  function pecah(teks) {
    const lines = tabel(teks.replace(/\r\n?/g, '\n').replace(/^[ \t]*(?:>[ \t]?)+/gm, '').replace(/：/g, ':').replace(/[\u200b-\u200f\ufeff\u202a-\u202e\u2066-\u2069]/g, '').replace(/\u00a0/g, ' ').split('\n'));
    const isi = b => ids(b.join('\n')).length || b.some(l => { const x = label(l); return x && x[0] !== 'lain'; });
    let blok = [], cur = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (JUDUL.test(l) && isi(cur) && awalLaporan(lines, i)) { blok.push(cur); cur = []; }
      cur.push(l);
    }
    blok.push(cur);
    // satu blok bisa memuat beberapa pelanggan: pisah per paragraf, atau di baris IDPEL berikutnya
    const out = [];
    for (const b of blok.flatMap(perPola)) {
      if (ids(b.join('\n')).length < 2 || satuLaporan(b)) { out.push(b); continue; }
      const para = b.join('\n').split(/\n\s*\n/).map(p => p.split('\n'));
      const kelompok = para.every(p => ids(p.join('\n')).length <= 1) && para.length > 1 ? gabungPara(para) : [b];
      for (const p of kelompok) {
        if (ids(p.join('\n')).length < 2) { out.push(p); continue; }
        let c = [], punya = '';
        for (const l of p) {
          const id = ids(l)[0];
          if (id && punya && id !== punya) { out.push(c); c = []; punya = ''; }
          if (id) punya = id;
          c.push(l);
        }
        out.push(c);
      }
    }
    return out;
  }
  function perPola(b) { // tanpa judul: label pertama (mis. Nama atau No. laporan) yang muncul lagi menandai pelanggan berikutnya
    const L = b.map(label), kunci = x => x && ['noLaporan', 'waktu', 'idpel', 'nama', 'alamat', 'hp'].includes(x[0]), awal = L.findIndex(kunci);
    if (awal < 0) return [b];
    const idDi = i => L[i] && L[i][0] === 'idpel' && /\d{4}/.test(L[i][1] || b[i + 1] || ''), titik = [];
    let punyaId = false;
    for (let i = awal; i < b.length; i++) {
      if (i > awal && punyaId && kunci(L[i]) && L[i][0] === L[awal][0] && (L[i][0] !== 'noLaporan' || /\d{6}/.test(L[i][1]))) {
        let j = i; while (j < b.length && !idDi(j) && !(j > i && kunci(L[j]) && L[j][0] === L[awal][0])) j++;
        if (j < b.length && idDi(j) && lengkap(L, j, L[awal][0])) { titik.push(i); punyaId = false; }
      }
      if (idDi(i)) punyaId = true;
    }
    return titik.length ? [0].concat(titik).map((t, n) => b.slice(t, titik[n])) : [b];
  }
  function lengkap(L, i, pola) { // baris IDPEL yang disebut sepintas di keterangan tidak diikuti data pelanggan
    if (pola !== 'idpel') return true;
    for (let j = i + 1; j < L.length; j++) if (L[j]) { if (L[j][0] === 'idpel') return false; if (['nama', 'alamat', 'hp'].includes(L[j][0])) return true; if (L[j][0] === 'catatan') return false; }
    return false;
  }
  function awalLaporan(lines, i) { // "mohon tindak lanjut" juga dipakai di isi laporan: jadi judul hanya kalau sesudahnya ada data pelanggan
    if (WA.test(lines[i])) return true;
    let j = i - 1; while (j >= 0 && !lines[j].trim()) j--;
    const atas = j >= 0 && label(lines[j]);
    if (atas && atas[0] === 'catatan' && !atas[1].trim()) return false; // tepat di bawah "Permasalahan:" atau "Keterangan:"
    for (j = i + 1; j < lines.length; j++) {
      const x = label(lines[j]);
      if (x && x[0] !== 'lain') return x[0] !== 'catatan' && x[0] !== 'jenis';
      if (JUDUL.test(lines[j])) return false;
      if (ids(lines[j]).length) return true;
    }
    return false;
  }
  function satuLaporan(b) { // satu laporan APKT yang keterangannya menyebut IDPEL lain: jangan dipotong
    let k = null, ada = false, no = 0, nama = 0, luar = false, bagian = false; const pel = new Set();
    for (const l of b) {
      if (!l.trim()) { if (ada) k = null; continue; }
      let x = label(l);
      if (x && x[0] === 'catatan' && !x[1].trim() && pel.size) bagian = true; else if (bagian) x = null;
      if (bagian && !x) k = 'catatan';
      if (x) { k = x[0]; ada = !!x[1].trim(); if (k === 'noLaporan') no++; if (k === 'nama') nama++; } else ada = true;
      const id = ids(l);
      if (k === 'idpel') id.forEach(i => pel.add(i)); else if (id.length && k !== 'catatan' && k !== 'lain') luar = true;
    }
    return (no === 1 || (!no && bagian)) && nama <= 1 && pel.size >= 1 && !luar;
  }
  function gabungPara(para) { // paragraf tanpa IDPEL ikut laporan sebelumnya
    const r = [];
    for (const p of para) { if (r.length && (!ids(p.join('\n')).length || !ids(r[r.length - 1].join('\n')).length)) r[r.length - 1].push(...p); else r.push([...p]); }
    return r;
  }

  function baca(blok) {
    const semua = blok.join('\n').replace(/\t/g, ' ');
    if (blok.filter(l => label(l)).length < 2) blok = blok.flatMap(l => l.includes('\t') ? l.split('\t') : belah(l));
    const r = { noLaporan: '', waktu: '', idpel: '', nama: '', hp: '', alamat: '', wilayah: '', catatan: '', jenis: '', lewatSistem: false, sumber: 'BEBAS', cek: [] };
    const wa = WA.exec(blok.find(l => WA.test(l)) || '');
    const f = {}, bebas = []; let k = null, n = 0, ada = false, bagian = false; // ada: label terakhir sudah berisi; bagian: sudah masuk Permasalahan/Keterangan
    for (let l of blok) {
      l = l.replace(WA, '');
      if (!l.trim()) { if (k !== 'catatan' || ada) k = null; continue; }
      if (PENUTUP.test(l)) { k = null; continue; }
      let x = label(l);
      const kosong = x && !x[1].trim();
      if (x && x[0] === 'catatan' && kosong) bagian = true;
      else if (x && x[0] !== 'catatan' && x[0] !== 'lain' && !kosong && (f[x[0]] || (bagian && f.idpel))) { // "ALAMAT : SESUAI" di keterangan tidak menimpa alamat pelanggan
        if (!f[x[0]] && x[0] !== 'pelapor' && x[0] !== 'jenis') f[x[0]] = [x[1].trim()];
        (f.catatan = f.catatan || []).push(satu(l.replace(/[*_]/g, ''))); k = 'catatan'; ada = true; continue;
      } else if (bagian && f.idpel && x && !kosong) { (f.catatan = f.catatan || []).push(satu(l.replace(/[*_]/g, ''))); k = 'catatan'; ada = true; continue; }
      ada = !x || !kosong;
      if (x) {
        if (x[0] !== 'lain') n++;
        k = x[0]; if (x[1].trim()) (f[k] = f[k] || []).push(x[1].trim());
      } else if (k !== 'catatan' && JUDUL.test(l) && l.length < 160 && !ids(l).length) k = null;
      else if (k === 'alamat' || k === 'catatan' || k === 'lain' || (k && !f[k])) (f[k] = f[k] || []).push(l.trim());
      else bebas.push(l.trim());
    }
    const g = (key, sep) => satu((f[key] || []).join(sep || ' ')).replace(/^[-–]$/, '');
    if (n >= 2) r.sumber = /laporan\s+keluhan/i.test(semua) || NOLAP.test(semua) ? 'APKT' : 'LABEL';
    r.idpel = ids(g('idpel'))[0] || (g('idpel').match(/\d[\d .-]{5,}/) || [''])[0].replace(/\D/g, '') || ids(semua)[0] || '';
    r.noLaporan = g('noLaporan').split(' ')[0] || (NOLAP.exec(semua) || [''])[0];
    r.waktu = waktu(g('waktu')) || waktu(wa ? '' : semua) || (wa ? waktu(`${wa[3]}/${wa[4]}/${wa[5]} ${wa[1]}:${wa[2]}`) : '');
    const bersih = semua.replace(ID, ' ').replace(NOLAP, ' ');
    r.hp = hp(g('hp', '\n')).concat(hp(bersih)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3).join(' / ');
    r.nama = g('nama') || g('pelapor'); r.alamat = g('alamat'); r.catatan = (f.catatan || []).concat(f.lain || []).join('\n');
    if (g('jenis') && !/^\s*(amr|ami|[13][\s-]*(ph|fas|phas))/i.test(g('jenis'))) r.catatan += (r.catatan ? '\n' : '') + 'Meter: ' + g('jenis');
    const ikut = satu(g('hp').replace(HP, ' ').replace(/^[\s\-–,;:/|.+]+|[\s\-–,;:/|]+$/g, '')); if (/[a-z]{3}/i.test(ikut)) r.catatan += (r.catatan ? '\n' : '') + ikut; // teks di belakang No. HP
    let sisa = bebas.map(l => satu(l.replace(/^\s*\d{1,2}[.)]\s/, ' ').replace(ID, ' ').replace(NOLAP, ' ').replace(HP, ' ').replace(/[*_]/g, '')).replace(/^[\s\-–,;:/|.]+|[\s\-–,;:/|]+$/g, '')).filter(Boolean);
    if (r.sumber === 'BEBAS') {
      if (sisa.length === 1 && !r.nama) { // satu baris: "Della, Bukit Cinere 142D" atau "Della Jl Durian 21"
        const s = sisa[0], p = /^(.*?)\s*[,;|–]\s*(.+)$/.exec(s) || /^(.*?)\s+-\s+(.+)$/.exec(s), a = ALAMAT.exec(s);
        if (p && !ALAMAT.test(p[1])) sisa = [p[1], p[2]]; else if (a && a.index > 2) sisa = [s.slice(0, a.index), s.slice(a.index)];
      }
      if (!r.nama) { const i = sisa.findIndex(l => !ALAMAT.test(l) && l.length <= 50 && !/\d{3}/.test(l)); if (i >= 0) r.nama = satu(sisa.splice(i, 1)[0]); }
      if (!r.alamat) { let i = sisa.findIndex(l => ALAMAT.test(l) || wilayah(l)); if (i < 0) i = 0; if (sisa[i]) r.alamat = satu(sisa.splice(i, 1)[0]); }
    }
    if (sisa.length) r.catatan += (r.catatan ? '\n' : '') + sisa.join('\n');
    r.wilayah = wilayah(r.alamat) || wilayah(semua);
    // jenis WO menurut fase: 3 Phase = AMR, 1 Phase = non-AMR. Kata AMR tanpa fase hanya dugaan, dicocokkan lagi dengan daya di data GERCEP
    if (/\b(?:3|tiga)[\s-]*(?:ph|phase|phasa|fasa|fase|pasa)\b/i.test(semua)) r.jenis = 'AMR';
    else if (/\b(?:1|satu)[\s-]*(?:ph|phase|phasa|fasa|fase|pasa)\b/i.test(semua)) r.jenis = '1PH';
    else if (/\b(?:AMR|AMI|AMICON)\b/i.test(semua)) { r.jenis = 'AMR'; r.duga = true; }
    r.shunt = /shun\s*-?t?rip|shunt\s*trip/i.test(semua);
    if (r.jenis === 'AMR' || r.shunt) r.lewatSistem = true;
    if (!/^\d{12}$/.test(r.idpel)) r.cek.push('IDPEL harus 12 digit');
    if (!r.nama) r.cek.push('Nama tidak ditemukan');
    if (!r.hp) r.cek.push('No. HP tidak ditemukan');
    if (!r.alamat) r.cek.push('Alamat tidak ditemukan');
    if (!r.waktu) r.cek.push('Waktu lapor tidak ada, dipakai waktu sekarang');
    if (r.sumber === 'BEBAS') r.cek.push('Format bebas, periksa nama dan alamat');
    return { r, ada: !!(n || r.idpel), lain: satuLaporan(blok) ? ids(semua).filter(i => i !== r.idpel) : [] };
  }
  function urai(teks) {
    const out = [], sisa = []; // sisa: teks yang tidak menjadi laporan, ditampilkan supaya tidak ada yang hilang diam-diam
    for (const b of pecah(teks)) {
      if (!b.join('').trim()) continue;
      const x = baca(b); x.r.asli = b.join('\n').trim(); if (!x.ada) { sisa.push(x.r.asli); continue; }
      out.push(x.r);
      // IDPEL lain di laporan yang sama: satu WO per IDPEL dengan nomor laporan, waktu, HP, dan keterangan yang sama
      x.lain.forEach(idpel => out.push(Object.assign({}, x.r, { idpel, tambahan: true, cek: x.r.cek.filter(c => !/IDPEL/.test(c)).concat(CEK_TAMBAHAN) })));
    }
    const punya = new Set(out.map(r => r.idpel)), hilang = ids(String(teks)).filter(i => !punya.has(i)); // pengaman: IDPEL yang tertulis tetapi tidak menjadi laporan
    return { laporan: out, abai: sisa.length, sisa, hilang };
  }
  return { urai, hp, waktu, wilayah };
})();
if (typeof module !== 'undefined') module.exports = PARSER;
