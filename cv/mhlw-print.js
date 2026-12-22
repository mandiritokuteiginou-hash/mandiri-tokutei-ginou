/* PDF 履歴書 (MHLW): tata letak HTML sendiri, langsung dari data kandidat.
 * Tidak menggambar ulang sel XLSX, sehingga teks panjang membungkus (tidak terpotong). */
(function (global) {
'use strict';

var BARIS_HAL1 = 16;

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
/* Huruf mengecil bila teks panjang, agar tetap di dalam kotaknya. */
function ukuran(teks, batas, dasar, min) {
  var n = String(teks || '').length;
  return n <= batas ? dasar : Math.max(min, Math.round(dasar * Math.sqrt(batas / n) * 10) / 10);
}
function urut(a, b) {
  function k(l) { return l.ym ? l.ym.y * 100 + (l.ym.m || 0) : 999999; }
  return k(a) - k(b);
}
function barisRiwayat(p, R) {
  var rows = [{ t: '学歴', c: 'tengah' }];
  var edu = [];
  (p.pendidikan || []).forEach(function (e) { var l = R.eduLines([e]); if (l.length) edu.push(l); });
  edu.sort(function (a, b) { return urut(a[0], b[0]); });
  edu.forEach(function (blok) { blok.forEach(function (l) { rows.push({ ym: l.ym, t: l.text }); }); });
  rows.push({ t: '職歴', c: 'tengah' });
  var kerja = [];
  (p.pekerjaan || []).forEach(function (j) { var l = R.jobLines([j]); if (l.length) kerja.push(l); });
  kerja.sort(function (a, b) { return urut(a[0], b[0]); });
  if (!kerja.length) rows.push({ t: 'なし' });
  kerja.forEach(function (blok) { blok.forEach(function (l) { rows.push({ ym: l.ym, t: l.text }); }); });
  rows.push({ t: '以上', c: 'kanan' });
  return rows;
}
function tabel(judul, rows, minimal) {
  var h = '<table class="riwayat"><colgroup><col style="width:22mm"><col style="width:12mm"><col></colgroup>'
    + '<tr class="kepala"><td>年</td><td>月</td><td>' + judul + '</td></tr>';
  for (var i = 0; i < Math.max(rows.length, minimal); i++) {
    var r = rows[i] || {};
    var y = r.ym ? r.ym.y : (r.y || '');
    var m = r.ym ? (r.ym.m || '') : (r.m || '');
    h += '<tr><td class="tengah">' + esc(y) + '</td><td class="tengah">' + esc(m) + '</td>'
      + '<td class="' + (r.c || '') + '" style="font-size:' + ukuran(r.t, 44, 11, 8) + 'pt">' + esc(r.t || '') + '</td></tr>';
  }
  return h + '</table>';
}

/* Mengembalikan { html, peringatan } — dipisah dari print() agar bisa diuji. */
function susun(p, fotoUrl, sekarang) {
  var R = global.CVRender._internals;
  var now = sekarang || new Date();
  var b = R.bersih;
  var tgl = String(p.tanggal_lahir || '').split('-');
  var lahir = tgl.length === 3
    ? tgl[0] + '年 ' + (+tgl[1]) + '月 ' + (+tgl[2]) + '日生　（満' + R.umurDari(p.tanggal_lahir, now) + '歳）' : '';
  var alamat = R.alamatGenjo(p);
  var telp = b(p.telepon_jp) || R.cleanPhone(p.wa);
  var diJepang = p.cabang === 'jepang' && p.alamat_jp && b(p.alamat_jp.alamat) && b(p.alamat);
  var kontak = diJepang ? b(p.alamat) : (alamat ? '同上' : '');
  var telpKontak = diJepang ? R.cleanPhone(p.wa) : '';
  var riwayat = barisRiwayat(p, R);
  var lanjutan = riwayat.slice(BARIS_HAL1);
  var kualifikasi = R.buildQuals(p, 'jpc').map(function (q) { return { y: q.y, m: q.m, t: q.text }; });
  var motivasi = R.susunMotivasi(p);
  var kibou = R.susunKibou(p);

  var peringatan = [];
  (p.pekerjaan || []).forEach(function (j) {
    if (b(j.perusahaan) && !b(j.mulai)) peringatan.push('tahun/bulan masuk kerja di ' + b(j.perusahaan) + ' kosong');
  });
  if (/[A-Za-z]{4,}/.test(motivasi)) peringatan.push('志望の動機 masih berbahasa Indonesia/Inggris');
  if (!b(p.katakana)) peringatan.push('nama katakana kosong');

  var h1 = '<section class="hal">'
    + '<div class="atas"><div class="judul">履　歴　書</div><div class="tanggal">'
    + now.getFullYear() + '年 ' + (now.getMonth() + 1) + '月 ' + now.getDate() + '日現在</div></div>'
    + '<div class="identitas"><table><colgroup><col style="width:24mm"><col><col style="width:28mm"></colgroup>'
    + '<tr class="furi"><td>ふりがな</td><td colspan="2">' + esc(b(p.katakana)) + '</td></tr>'
    + '<tr class="nama"><td class="label">氏　名</td><td colspan="2" style="font-size:' + ukuran(p.nama, 24, 20, 11) + 'pt">' + esc(b(p.nama)) + '</td></tr>'
    + '<tr class="lahir"><td colspan="2" class="tengah">' + esc(lahir) + '</td><td>※性別　' + esc(R.genderJP(p.gender)) + '</td></tr>'
    + '</table><div class="foto">' + (fotoUrl ? '<img src="' + esc(fotoUrl) + '" alt="">' : '写真をはる位置<br>縦 36〜40mm<br>横 24〜30mm') + '</div></div>'
    + '<table class="alamat"><colgroup><col style="width:24mm"><col><col style="width:52mm"></colgroup>'
    + '<tr class="furi"><td>ふりがな</td><td>' + esc(b(p.alamat_jp && p.alamat_jp.furigana)) + '</td><td class="telp">電話　' + esc(telp)
    + '</td></tr>'
    + '<tr class="isi"><td class="label">現住所' + (alamat.charAt(0) === '〒' ? '' : ' 〒') + '</td><td style="font-size:' + ukuran(alamat, 110, 11, 8) + 'pt">' + esc(alamat) + '</td><td class="telp">E-mail<div style="font-size:' + ukuran(p.email, 24, 9.5, 7) + 'pt">' + esc(b(p.email)) + '</div></td></tr>'
    + '<tr class="furi"><td>ふりがな</td><td></td><td class="telp">電話　' + esc(telpKontak) + '</td></tr>'
    + '<tr class="isi"><td class="label">連絡先 〒</td><td><div class="catatan">（現住所以外に連絡を希望する場合のみ記入）</div>'
    + '<div style="font-size:' + ukuran(kontak, 110, 11, 8) + 'pt">' + esc(kontak) + '</div></td><td class="telp">E-mail</td></tr></table>'
    + tabel('学　歴・職　歴（各別にまとめて書く）', riwayat.slice(0, BARIS_HAL1), BARIS_HAL1)
    + '</section>';

  var h2 = '<section class="hal dua">'
    + (lanjutan.length ? tabel('学　歴・職　歴（各別にまとめて書く）', lanjutan, lanjutan.length + 1) : '')
    + tabel('免　許・資　格', kualifikasi, 8)
    + '<div class="kotak motivasi"><div class="kt">志望の動機、特技、好きな学科、アピールポイントなど</div>'
    + '<div class="ki" style="font-size:' + ukuran(motivasi, 420, 11, 7.5) + 'pt">' + esc(motivasi) + '</div></div>'
    + '<div class="kotak kibou"><div class="kt">本人希望記入欄（特に給料・職種・勤務時間・勤務地・その他についての希望などがあれば記入）</div>'
    + '<div class="ki" style="font-size:' + ukuran(kibou, 400, 11, 8) + 'pt">' + esc(kibou) + '</div></div>'
    + '</section>';

  return { html: h1 + h2, peringatan: peringatan };
}

var GARIS = '.identitas table,.alamat,.riwayat,.dua>table,.kotak{border:1.8px solid #000}'
  + '.furi td{border-bottom:1px dashed #000}.furi+tr td{border-top:1px dashed #000}.furi td.telp{border-bottom:1px solid #000}'
  + '.riwayat td:first-child{border-right:1px dashed #000}.riwayat td:nth-child(2){border-left:1px dashed #000}';

var CSS = '@page{size:A4 portrait;margin:0}html,body{margin:0;padding:0;background:#fff;color:#000}'
  + '*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
  + 'body{font-family:"Hiragino Mincho ProN","Yu Mincho","MS PMincho",serif}'
  + '.hal{width:210mm;height:296mm;padding:12mm 15mm;overflow:hidden;break-after:page;page-break-after:always}'
  + '.hal:last-child{break-after:auto;page-break-after:auto}'
  + 'table{width:100%;border-collapse:collapse;table-layout:fixed}'
  + 'td{border:1px solid #000;padding:0.6mm 2mm;vertical-align:middle;line-height:1.3;overflow-wrap:anywhere;font-size:10.5pt}'
  + '.atas{display:flex;justify-content:space-between;align-items:flex-end;height:13mm;padding-bottom:2mm}'
  + '.judul{font-size:20pt;font-weight:700}.tanggal{font-size:10pt;margin-right:37mm}'
  + '.identitas{display:flex;gap:4mm;align-items:flex-start}.identitas table{flex:1;width:auto}'
  + '.foto{width:30mm;height:40mm;flex:none;margin-top:-7mm;border:1px dashed #555;display:flex;align-items:center;justify-content:center;text-align:center;font-size:7.5pt;line-height:1.6}'
  + '.foto img{width:100%;height:100%;object-fit:cover}.foto:has(img){border:0}'
  + '.furi td{height:5.5mm;font-size:8.5pt}.nama td{height:20mm}.lahir td{height:8mm}'
  + '.nama td+td{text-align:center}'
  + '.alamat{margin-top:1mm}.alamat .isi td{height:17mm}.label{font-size:9.5pt}'
  + '.telp{vertical-align:top;font-size:8.5pt}.telp div{font-size:10pt;text-align:center;margin-top:1mm}'
  + '.catatan{font-size:7pt;text-align:right}'
  + '.riwayat{margin-top:3mm}.riwayat td{height:8mm}.riwayat .kepala td{height:6.5mm;text-align:center;font-size:9.5pt}'
  + 'td.tengah{text-align:center}td.kanan{text-align:right;padding-right:8mm}'
  + '.kotak{border:1px solid #000;margin-top:4mm}.kt{font-size:9pt;border-bottom:1px solid #000;padding:1mm 2mm}'
  + '.ki{padding:2mm 3mm;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;overflow:hidden}'
  + '.dua{display:flex;flex-direction:column}.dua>table{flex:none}'
  + '.kotak{display:flex;flex-direction:column;min-height:0}.kt{flex:none}.ki{flex:1;min-height:0}.motivasi{flex:4}.kibou{flex:3}';

async function printPdf(payload, foto) {
  var url = foto ? URL.createObjectURL(new Blob([foto.data], { type: foto.ext === 'png' ? 'image/png' : 'image/jpeg' })) : null;
  var hasil = susun(payload, url);
  var iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;';
  document.body.appendChild(iframe);
  var doc = iframe.contentDocument;
  doc.open();
  doc.write('<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><style>' + CSS + '</style></head><body>' + hasil.html + '</body></html>');
  doc.close();
  try {
    await Promise.all(Array.prototype.map.call(doc.querySelectorAll('img'), function (im) {
      return im.complete ? Promise.resolve() : new Promise(function (res) { im.onload = res; im.onerror = res; });
    }));
    if (doc.fonts && doc.fonts.ready) { try { await doc.fonts.ready; } catch (e) {} }
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
  } finally {
    setTimeout(function () { iframe.remove(); if (url) URL.revokeObjectURL(url); }, 60000);
  }
  return { peringatan: hasil.peringatan };
}

CSS += GARIS;

global.CVMhlwPdf = { barisRiwayat: barisRiwayat, susun: susun, printPdf: printPdf, CSS: CSS };
})(typeof window !== 'undefined' ? window : globalThis);
