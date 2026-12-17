# CHANGELOG Jawab

## v0.3.9 - 2026-12-17

- Opsi baru di Pengaturan > Potret area: **Langsung jawab soal setelah potret** (default mati). Saat aktif, capture yang berhasil langsung dikirim ke provider terpilih dengan aksi Jawab Soal; Pengaturan menjelaskan pengiriman gambar dan potensi biaya/kuota. Berlaku tanpa reload tab.
- Capture lebih ketat: tolak bila tab tidak aktif, pengguna pindah tab (termasuk bolak-balik), atau URL tab berubah selama memotret. Thumbnail dibuat sebelum penyimpanan; blob dan snippet disimpan lewat `JawabStore.addImageSnippet()` dalam satu transaksi sehingga kegagalan tidak meninggalkan data yatim.
- Batas panjang pertanyaan (4000 karakter) kini dicek di background untuk request teks dan gambar.
- Import JSON: satu transaksi atomik dengan rollback, remap ID bentrok untuk blob, validasi dataUrl/MIME/base64 lebih ketat.
- Settings: Simpan hanya menulis konfigurasi provider aktif (key provider lain tidak tersentuh), input yang belum disimpan tetap ada saat berpindah provider, tombol dinonaktifkan selama load/simpan.
- Library: panel AI memakai `<dialog>` native (Escape menghentikan request, fokus pulih), status koneksi terputus ditampilkan, operasi gagal memberi toast error.
- Aksesibilitas: target klik minimal 44px, focus indicator terlihat, label form di panel content script, `aria-live` untuk status, `prefers-reduced-motion` dihormati di halaman extension.
- Regression test: 73 kasus di `tests/run-tests.js` plus `storage-tests.js`, `options-tests.js`, `content-tests.js` (mock, tanpa API asli).

## v0.3.8 - 2026-12-17

Follow-up tanya lanjut di panel: setelah jawaban pertama selesai, muncul input "Tanya lanjut" di panel teks dan gambar. Pertanyaan lanjutan membawa konteks snippet/gambar dan jawaban sebelumnya, thread percakapan tampil di panel, dan konteks dibatasi (turn pertama plus turn terakhir) agar request tidak membengkak. Berlaku untuk semua provider (OpenAI/Custom/Anthropic streaming, Gemini non-streaming). Regression test: sanitasi history dan payload follow-up lewat port (59 test lulus).

## v0.3.7 — 2026-10-13

Tema stealth: seluruh UI extension (tombol ?/gunting, panel popup, halaman Settings & Library) lepas dari warna biru/indigo, diganti netral gelap agar menyamar di halaman mana pun. Opasitas panel kini bisa diatur (50-100%%, default 85%%) via Settings > Tampilan, berlaku langsung tanpa reload tab. Header panel tidak lagi solid berwarna; tombol aksi jadi abu gelap dengan hover terang.
## v0.3.6 — 2026-10-13

Perbaiki false positive "[Jawaban terputus sebelum selesai.]" pada provider/proxy OpenAI-compatible yang menutup SSE stream tanpa mengirim `data: [DONE]` (mis. 9Router/muse-bridge). Sekarang `finish_reason` non-null pada chunk terakhir juga dihitung sebagai terminator sah sesuai spek OpenAI. Regression test: stream dengan finish_reason tapi tanpa [DONE] tidak lagi incomplete (55 test lulus).
## v0.3.5 — 2026-10-13

- Tombol gunting kini "menyamar": gaya gelap semi-transparan yang tidak mencolok di halaman dark mode. Opasitas bisa diatur (20-100%, default 60%) via Settings > Tampilan; arahkan kursor ke tombol untuk melihatnya jelas. Perubahan berlaku langsung tanpa reload tab.
- Panel popup sedikit transparan (alpha .93) agar tidak terlalu "kotak" menutupi halaman.
- Prompt "Jawab Soal" (mode tangkapan layar) kini answer-only: hanya keluaran jawaban akhir tanpa penjelasan. Pilihan ganda = huruf opsinya saja (satu baris per nomor); esai/isian = jawaban singkat 1-2 baris.

## v0.3.4 — 2026-10-12

- Panel popup (teks & tangkapan layar) bisa di-drag via header-nya. Klik tombol × tetap menutup, tidak ikut drag.

## v0.3.3 — 2026-10-12

- Dark mode di semua UI: panel popup content script, halaman Pengaturan, dan Library kini selalu gelap (sebelumnya panel popup terang, options/library mengikuti sistem).
- Pesan error izin screenshot lebih jelas: mengarahkan ke brave://extensions > Details > Site access > "On all sites" (penyebab umum tombol gunting gagal tapi toolbar bisa).

## v0.3.2 — 2026-10-12

Perbaiki bug "Gambar tidak ditemukan" saat proses AI setelah potret: `handleCapture` menyimpan blob dengan ID terpisah dari snippet, tapi content script memakai snippet id sebagai `imageId` untuk request AI sehingga `getBlob` selalu gagal. Sekarang response `capture-region` menyertakan `blobId`, dan draft content script menyimpan keduanya (`snippetId` untuk Simpan/Unduh, `imageId`/blobId untuk request AI). Regression test: handoff blobId + ask langsung image (51 test lulus).

## v0.3.1 — 2026-10-12

Hotfix regresi v0.3.0: `<style>` tidak sengaja di-append ke host (light DOM) sehingga tidak men-style isi shadow root — tombol gunting dan `?` tidak terlihat. Sekarang style kembali di dalam shadow root, host `position:fixed;pointer-events:none`, dan elemen interaktif (`.jbtn`, `.jpanel`, `.jcap`, `.jtoast`) memakai `pointer-events:auto`.

## v0.3.0 — 2026-10-12

Refactor besar berdasarkan audit independen (lihat `CATATAN_AUDIT_JAWAB.md` di arsip percakapan).

### Pipeline screenshot & state (A1–A4)
- State draft eksplisit: `hidePanel()` tidak pernah menghapus draft; `closePanel()`/`discardDraft()` terpisah. Mode image tanpa gambar valid menampilkan error, tidak fallback diam-diam ke teks.
- Capture dipisah dari request AI: potret sekali → preview crop → Simpan/Unduh/Proses. Retry, pertanyaan lanjutan, dan reuse memakai snapshot yang sama. Hanya "Potret Lagi" yang memotret ulang.
- UI Jawab disembunyikan sebelum capture dan disinkronkan dengan double `requestAnimationFrame` (bukan sleep acak).
- Hanya crop yang disimpan/dikirim; screenshot viewport penuh dibuang.
- Konversi koordinat dari ukuran bitmap aktual vs viewport tercatat (bukan asumsi DPR). Validasi tab/window sebelum dan sesudah capture; batal bila tab, scroll, zoom, atau viewport berubah.
- Capture via ikon toolbar (`action.onClicked`) dan `chrome.commands` (`Alt+Shift+S` potret, `Alt+Shift+L` library). Tidak menambah host permission `<all_urls>`.
- Whitespace dipertahankan: `trim()` hanya untuk validasi kosong. Spasi/tab/newline utuh di preview, storage, clipboard, payload AI.
- ESC saat drag: seluruh listener dilepas (idempotent), sesi ditandai batal, mouseup setelahnya tidak membuka popup/request.

### Lifecycle request (A5)
- Request ID + AbortController per request. Timeout koneksi (30 dtk), idle stream (30 dtk), dan total (3 mnt).
- Tombol Stop; tutup popup / port disconnect membatalkan request; respons basi (requestId lama) diabaikan.
- Parser SSE robust: chunk terpotong, CRLF, UTF-8 multibyte, event boundaries, komentar, `[DONE]`/`message_stop`, error event Anthropic dipropagasi (tidak lagi diabaikan).
- Stream yang berakhir tanpa terminator ditandai incomplete (bukan sukses palsu); jawaban parsial tetap bisa disalin/disimpan sebagai parsial.
- Gemini tetap non-streaming dan dinyatakan jujur di UI dan README.

### Settings & provider (A6)
- Default disatukan di `defaults.js` (background + options konsisten).
- Model default diperbarui ke ID resmi yang masih berlaku: `gpt-4o-mini`, `claude-sonnet-5`, `gemini-2.5-flash` (preset lama sudah pensiun).
- Default URL custom dikosongkan untuk distribusi baru; konfigurasi custom pengguna yang sudah tersimpan dipertahankan.
- Alur Simpan/Tes: validasi → peringatan HTTP eksplisit (dengan persetujuan) → izin origin via user gesture → simpan/panggil. Error permission tidak ditelan; tidak ada sukses palsu.
- Tidak mengirim header `Authorization` kosong bila custom endpoint tidak memakai key.
- Tes koneksi (teks) dipisah dari Tes vision (gambar). Target provider/model ditampilkan; ada peringatan pemakaian API sungguhan.

### Library & reuse (B)
- `library.html`: daftar snippet teks/kode/gambar + thumbnail, search judul/isi/tag, filter jenis & favorit, edit judul/tag/bahasa/isi, hapus dengan konfirmasi, favorit, salin persis, unduh gambar, buka sumber http(s) tervalidasi, jalankan AI pada snippet tersimpan, simpan hasil AI terkait snippet.
- Storage IndexedDB di origin extension (record + blob), skema v1 dengan `schemaVersion`, migrasi non-destruktif, cleanup blob yatim, cleanup draft (TTL 7 hari).
- Export/import JSON bervalidasi: gambar disertakan sebagai dataUrl hanya saat export; konflik ID di-remap (tidak menimpa diam-diam); tidak ada key/settings di export; tidak mengeksekusi konten import.
- Aksi teks: Simpan, Salin, Tanya AI (tidak ada request otomatis). Aksi screenshot: Simpan, Unduh, Jelaskan, Ringkas, Terjemahkan, Ekstrak Teks, Jawab Soal, pertanyaan custom. Ekstrak Teks memakai model vision dan menandai bagian tak terbaca, bukan mengarang.
- Semua operasi library bekerja offline tanpa API key. Tidak ada tombol placeholder.

### Keamanan (C)
- `chrome.storage.local` dibatasi ke `TRUSTED_CONTEXTS`; posisi tombol diakses content script via pesan allowlist (bukan seluruh settings).
- Validasi sender, nama port, tipe pesan, requestId, koordinat, dan ID snippet/blob. Pesan tak dikenal ditolak; tidak ada arbitrary-fetch proxy.
- Renderer markdown tetap escape HTML; dukungan fenced code tanpa melemahkan sanitasi. Tidak ada eval, inline handler, atau CDN.
- Key lokal dinyatakan jujur bukan encrypted vault; ada cara hapus key (kosongkan + Simpan).

### Tes
- 45 regression test Node (mock provider, tanpa API asli): SSE, timeout, abort, crop, whitespace, validasi import, alur port, capture pipeline, allowlist prefs. Lihat `TESTING.md`.

## v0.2.1 — 2026-10-12
- Timeout 60 dtk semua request + 20 dtk screenshot (tidak loading selamanya).
- Pesan error respons kosong; tombol Salin jawaban & Potret lagi; prompt jawaban terstruktur.

## v0.2.0 — 2026-10-12
- Mode screenshot: tombol gunting draggable, drag area, crop di service worker, kirim ke model vision, thumbnail di popup.

## v0.1.1 — 2026-10-12
- Desain ulang halaman pengaturan (provider cards, dark mode, tes koneksi), ikon robot ungu.
