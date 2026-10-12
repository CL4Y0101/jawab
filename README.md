# Jawab — AI Snippet Answer

Chrome Extension (Manifest V3, vanilla JS/HTML/CSS, tanpa build step) untuk:

1. **Seleksi teks/kode** di halaman web mana pun → popup kecil → **Simpan / Salin / Tanya AI**.
2. **Potret area** (tombol gunting draggable, klik ikon toolbar, atau `Alt+Shift+S`) → preview crop → **Simpan / Unduh / Proses AI** (Jelaskan, Ringkas, Terjemahkan, Ekstrak Teks, Jawab Soal, pertanyaan custom).
3. **Library lokal** (`library.html`, shortcut `Alt+Shift+L`): daftar snippet teks/kode/gambar, search, filter, favorit, edit, hapus, salin, unduh, jalankan AI pada snippet tersimpan, export/import JSON.

Tidak ada chat, tidak ada sidebar permanen, tidak ada akun, tidak ada telemetry. Setiap request AI independen.

## Instalasi

1. Download `jawab.zip` dari rilis (atau folder `jawab/` ini).
2. Buka `chrome://extensions` (atau `brave://extensions`), aktifkan **Developer mode**.
3. Klik **Load unpacked**, pilih folder hasil ekstrak (yang langsung berisi `manifest.json`).
4. Buka halaman **Extension options**, pilih provider dan isi kredensial → **Simpan**.
5. Refresh tab yang sudah terbuka sebelum extension dipasang (content script tidak masuk ke tab lama).

Catatan ikon: `manifest.json` mereferensikan `icons/*.png`. File PNG tidak ikut ter-push via GitHub API pada repo ini; ikon tersedia di dalam ZIP rilis.

## Cara pakai

- **Teks/kode**: seleksi teks (mouse atau keyboard) → tombol `?` muncul → popup menampilkan preview + tombol **Simpan**, **Salin**, dan **Tanya AI** (tidak ada request otomatis). Toggle **Teks/Kode** + bahasa bila perlu.
- **Screenshot**: klik tombol gunting ✂ (bisa digeser; posisi tersimpan), atau klik ikon Jawab di toolbar, atau tekan `Alt+Shift+S`. Seret area → preview crop → pilih **Simpan** (ke Library), **Unduh** (JPG), atau preset AI. **ESC** membatalkan.
- **Library**: buka lewat `Alt+Shift+L` atau link di halaman Pengaturan. Semua operasi (simpan, cari, edit, salin, unduh) bekerja **offline** tanpa API key. Hanya tombol **AI** yang memakai provider.

## Provider

Empat provider: **Custom** (endpoint OpenAI-compatible milikmu, mis. 9Router), **OpenAI**, **Anthropic**, **Gemini**. Yang dipakai adalah API key resmi atau endpoint milikmu sendiri.

Catatan jujur:

- Tidak ada "login dengan akun ChatGPT/Claude/Gemini" untuk extension pihak ketiga. Extension yang mengklaim itu memakai API internal tidak resmi (melanggar ToS, akun bisa kena suspend).
- **Gemini tidak streaming**: jawabannya datang sekaligus sebagai respons penuh. OpenAI/Anthropic/Custom streaming.
- **Mode screenshot butuh model vision.** Tes koneksi (teks) yang berhasil bukan bukti model bisa membaca gambar — pakai **Tes vision** di halaman Pengaturan.
- Model default (bisa diedit): OpenAI `gpt-4o-mini`, Anthropic `claude-sonnet-5`, Gemini `gemini-2.5-flash` (diverifikasi 2026-10-12; preset lama `claude-3-5-sonnet-20241022` dan `gemini-2.0-flash` sudah pensiun di API resmi).
- Tes koneksi memakai API sungguhan (bisa kena biaya/kuota).

## Permission — kenapa butuh ini

| Permission | Untuk apa |
|---|---|
| `storage` | Pengaturan provider + posisi tombol (kecil). Dibatasi ke `TRUSTED_CONTEXTS`: content script tidak bisa baca/tulis langsung. |
| `activeTab` | Screenshot tab aktif + injeksi darurat content script saat diklik dari toolbar. |
| `scripting` | Injeksi content script bila tab dibuka sebelum extension dipasang (saat ikon diklik). |
| `downloads` | Mengunduh crop gambar / backup JSON. |
| Host `api.anthropic.com`, `api.openai.com`, `generativelanguage.googleapis.com` | Request API resmi masing-masing provider. |
| Optional host `<all_urls>` (diminta hanya saat Simpan/Tes custom) | Menjangkau endpoint custom milikmu. |

Tidak ada host permission `<all_urls>` permanen. Tombol gunting di halaman bukan pemberi grant `activeTab`; bila izin screenshot belum ada, extension menampilkan instruksi klik ikon toolbar / shortcut, bukan loading selamanya.

## Batasan

- Tidak jalan di halaman sistem (`chrome://`, `brave://`, Chrome Web Store), halaman `file://`, dan PDF viewer bawaan — pembatasan Chrome, tidak di-bypass.
- Screenshot memakai koordinat CSS px yang dikonversi dari ukuran bitmap aktual (bukan asumsi DPR), divalidasi sebelum/sesudah capture. Bila tab, scroll, zoom, atau ukuran viewport berubah saat memotret, capture dibatalkan dengan pesan jelas.
- API key disimpan di `chrome.storage.local` — **bukan encrypted vault**. Siapa pun yang memegang browser bisa membacanya.
- Snippet dan gambar tersimpan di IndexedDB origin extension (bukan origin website). Tidak ada cloud sync.

## Struktur

```
manifest.json      Manifest V3
background.js      Service worker: provider, streaming SSE, capture/crop, pesan, validasi
content.js         Seleksi, tombol gunting, overlay capture, popup (Shadow DOM)
options.html/js    Pengaturan provider + tes koneksi/vision
library.html/js    Library snippet lokal + export/import
storage.js         Lapisan IndexedDB (dipakai background & library)
defaults.js        Default nonrahasia bersama
tests/             Regression test Node (mock, tanpa API asli)
```

## Lisensi

Pribadi / internal. Lihat repo untuk detail.
