# Jawab - AI Snippet Answer

Extension Chrome (Manifest V3) yang menjawab teks yang kamu seleksi di halaman web mana pun. Seleksi teks, klik tombol melayang, jawaban AI muncul di popup kecil tepat di posisi seleksi. Tanpa chat, tanpa sidebar, tanpa tab baru.

Terinspirasi QuestionAI, tapi dengan satu perbedaan penting: **tidak memakai trik sesi login**. Semua request memakai API resmi (API key milikmu) atau endpoint custom milikmu sendiri.

## Fitur

- Seleksi teks di halaman mana pun, tombol "?" melayang muncul di dekat kursor
- Popup jawaban di posisi seleksi: ada kolom pertanyaan opsional + chip cepat (Jelaskan / Ringkas / Jawab soal)
- Jawaban streaming, token demi token, dirender sebagai markdown
- 4 provider: Anthropic, OpenAI, Google Gemini, dan Custom (endpoint OpenAI-compatible, misalnya 9Router)
- System prompt bisa diubah dari halaman pengaturan
- API key tersimpan lokal di browser (chrome.storage.local), tidak dikirim ke mana pun selain provider yang kamu pilih
- UI popup dirender dalam Shadow DOM, jadi tidak bentrok dengan CSS halaman web

## Cara install (developer mode)

1. Buka `chrome://extensions`
2. Nyalakan **Developer mode** (pojok kanan atas)
3. Klik **Load unpacked**, pilih folder proyek ini
4. Ikon "?" muncul di toolbar

## Cara pakai

1. Klik kanan ikon extension, pilih **Options** (atau buka dari halaman `chrome://extensions`)
2. Pilih provider dan isi API key (atau isi URL endpoint custom + model)
3. Klik **Simpan**
4. Buka halaman web apa pun, seleksi teks, klik tombol "?" yang melayang
5. Tulis pertanyaan (opsional) atau langsung kirim. Jawaban mengalir di popup.

### Mode potret area (screenshot)
1. Klik tombol **gunting** yang selalu melayang di halaman (bisa digeser ke mana saja, posisinya diingat)
2. Drag untuk memilih area soal/teks yang tidak bisa diseleksi
3. Area difoto dan dikirim ke model AI yang mendukung gambar (vision), jawaban mengalir di popup beserta thumbnail area yang dipotret

Mode potret area butuh provider/model yang mendukung gambar: Gemini, OpenAI (mis. gpt-4o-mini), Anthropic, atau endpoint custom dengan model vision.

## Provider

| Provider | Auth | Keterangan |
|---|---|---|
| Custom | URL + key milikmu | Endpoint OpenAI-compatible apa pun. Default terisi URL 9Router contoh, ganti dengan milikmu |
| Google Gemini | API key | Key gratis tersedia di Google AI Studio (ada free tier) |
| OpenAI | API key | Dari platform.openai.com, bayar per pemakaian |
| Anthropic | API key | Dari console.anthropic.com, bayar per pemakaian |

Catatan jujur soal "login dengan akun ChatGPT/Claude/Gemini": tidak ada OAuth resmi yang memberi extension pihak ketiga akses ke kuota langganan akun tersebut. Extension yang mengklaim begitu umumnya menumpang cookie sesi login dan menembak API internal yang tidak didokumentasi. Itu melanggar ToS provider, rawan banned, dan sering rusak saat API internal berubah. Extension ini sengaja tidak menempuh jalur itu.

## Struktur proyek

```
manifest.json     - Manifest V3: izin, content script, service worker, halaman opsi
background.js     - Service worker: menerima request, memanggil provider (streaming), mengembalikan token
content.js        - Content script: deteksi seleksi, tombol melayang, popup jawaban (Shadow DOM)
options.html      - Halaman pengaturan
options.js        - Logika simpan pengaturan + permintaan izin host untuk endpoint custom
```

Ikon extension (wajah robot joko, `icons/`) tidak di-push ke repo karena GitHub API via MCP tidak mendukung file binary.
File ikon tersedia di zip rilis / generate lokal dengan:
`python3 -c` memakai PIL dari `workspace/avatars/avatar-*.webp` (crop wajah + background indigo).

## Privasi

- Teks yang kamu seleksi hanya dikirim ke provider AI yang kamu pilih, bersama pertanyaanmu
- API key tidak pernah di-hardcode dan tidak dikirim ke server lain
- Tidak ada analytics, tidak ada telemetri

## Pengembangan

Butuh Node.js hanya untuk cek sintaks (`node --check`). Tidak ada build step, tidak ada dependency. Edit file, lalu klik tombol refresh di `chrome://extensions`.

Rencana berikutnya: shortcut keyboard, batas panjang seleksi, mode prompt preset tambahan.
