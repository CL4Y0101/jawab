# Jawab: Asisten Baca Web

**Bahasa Indonesia** | [English](README.en.md)

Jawab adalah Chrome Extension (Manifest V3, vanilla JS/HTML/CSS, tanpa build step) untuk membantu membaca konten web tanpa pindah tab. Seleksi teks atau potret area halaman, lalu minta Jawab menjelaskan, meringkas, menerjemahkan, atau mengekstrak teksnya. Snippet yang ingin dibaca lagi bisa disimpan ke library lokal.

Awalnya Jawab dibuat untuk membaca dokumentasi teknis, artikel, materi belajar, dan pesan error saat ngoding, supaya tidak perlu bolak-balik copy-paste ke chatbot. Jawab dirancang sebagai asisten baca yang memberi penjelasan, bukan alat untuk mengerjakan ujian atau tugas yang dinilai.

Tidak ada chat permanen, tidak ada sidebar permanen, tidak ada akun, dan tidak ada telemetry. Secara default, request AI berjalan saat kamu menekan tombol proses.

Versi saat ini: **v0.3.9**.

## Fitur

- **Seleksi teks/kode**: jelaskan, ringkas, terjemahkan, simpan, atau salin tanpa meninggalkan halaman.
- **Potret area**: ambil bagian halaman sebagai gambar, periksa pratinjaunya, lalu jelaskan, ringkas, terjemahkan, ekstrak teksnya, simpan, atau unduh. Opsional: aktifkan jawaban otomatis setelah potret di Pengaturan.
- **Pertanyaan custom**: tanyakan hal spesifik tentang teks atau gambar yang dipilih.
- **Tanya lanjut**: setelah jawaban pertama, lanjutkan percakapan di panel yang sama tanpa seleksi ulang. Konteks snippet/gambar dan jawaban sebelumnya ikut dibawa.
- **Library lokal**: simpan snippet teks, kode, dan gambar. Ada pencarian, filter, favorit, edit, hapus, salin, unduh, proses AI ulang, serta export/import JSON.
- **Bring your own key**: pakai API key resmi milikmu dari Google Gemini, OpenAI, atau Anthropic Claude. Endpoint Custom OpenAI-compatible juga didukung untuk penggunaan lanjutan.
- **Lokal**: snippet tersimpan di browser. Secara default, teks atau gambar dikirim ke provider hanya setelah kamu menekan tombol proses AI.

## Tutorial penggunaan

### 1. Instal extension

Jawab belum tersedia di Chrome Web Store, jadi instalasi saat ini memakai mode developer:

1. Unduh `jawab.zip` lalu ekstrak ke folder permanen, atau clone repository ini. Folder hasil ekstrak jangan dihapus atau dipindah setelah extension dipasang.

   ```bash
   git clone https://github.com/CL4Y0101/bacaai.git
   ```

2. Buka `chrome://extensions` di Chrome atau `brave://extensions` di Brave.
3. Aktifkan **Developer mode** di pojok kanan atas.
4. Klik **Load unpacked**, lalu pilih folder yang langsung berisi `manifest.json`.
5. Pin ikon Jawab ke toolbar lewat ikon puzzle.
6. Refresh tab yang sudah terbuka sebelum extension dipasang, karena content script tidak masuk ke tab lama.

Di macOS, tombol **Alt** pada shortcut adalah **Option**.

Untuk update ke versi baru, timpa folder lama dengan isi ZIP versi baru, klik tombol reload pada kartu Jawab di `chrome://extensions`, lalu refresh tab yang sedang terbuka.

### 2. Hubungkan provider AI

1. Klik kanan ikon Jawab, lalu pilih **Options**. Cara lain: buka `chrome://extensions`, cari Jawab, lalu klik **Details** dan **Extension options**.
2. Pilih provider. Provider bawaan Jawab adalah **Custom** dengan endpoint kosong, jadi bila kamu tidak punya endpoint sendiri, ganti ke Google Gemini, OpenAI, atau Anthropic Claude. Untuk mulai tanpa biaya, Google Gemini dari Google AI Studio biasanya paling gampang karena ada free tier.
3. Isi API key milikmu. Model bawaan boleh dipakai dulu.
4. Klik **Simpan**.
5. Klik **Tes koneksi (teks)** untuk memastikan key dan model teks bekerja.
6. Bila kamu ingin memakai potret area, klik juga **Tes vision (gambar)**. Tes teks yang berhasil belum membuktikan model bisa membaca gambar.

Tes koneksi memakai API sungguhan, jadi bisa memakai kuota atau biaya provider.

### 3. Jelaskan teks yang diseleksi

1. Buka artikel, dokumentasi, atau halaman lain yang ingin dibaca.
2. Seleksi teks atau kode yang membingungkan.
3. Klik tombol **?** yang muncul di dekat seleksi.
4. Pilih **Jelaskan**, **Ringkas**, atau **Terjemahkan**. Kamu juga bisa menulis pertanyaan sendiri, misalnya "jelaskan dengan contoh sederhana" atau "bagian mana yang paling penting".
5. Baca hasilnya di panel kecil. Hasil bisa disalin bila perlu.
6. Mau nanya lagi? Isi kolom **Tanya lanjut** di bawah jawaban, misalnya "contohnya gimana" atau "bagian itu maksudnya apa", lalu tekan Enter. Kamu tidak perlu seleksi ulang, konteksnya ikut dibawa.

Untuk kode, gunakan mode kode dan isi bahasanya bila Jawab belum mengenalinya, misalnya `js`, `python`, atau `php`.

### 4. Potret area halaman

Fitur ini berguna untuk diagram, tabel, pesan error, slide, atau bagian halaman yang tidak bisa diseleksi sebagai teks.

1. Klik tombol gunting melayang, klik ikon Jawab di toolbar, atau tekan `Alt+Shift+S`.
2. Seret kotak mengelilingi area yang ingin dibaca.
3. Periksa pratinjau hasil potret. Bila salah area, batalkan dengan **ESC** dan ulangi.
4. Pilih **Jelaskan**, **Ringkas**, **Terjemahkan**, atau **Ekstrak Teks**. Kamu juga bisa menulis pertanyaan custom tentang gambarnya.
5. Pilih **Simpan** bila potretnya ingin masuk library, atau **Unduh** bila ingin menyimpannya sebagai file JPG.

Mode ini membutuhkan model yang mendukung input gambar (vision). Secara default, potret hanya ditampilkan dulu. Di Pengaturan > Potret area, kamu bisa mengaktifkan **Langsung jawab soal setelah potret**. Saat aktif, gambar otomatis dikirim ke provider terpilih, sehingga dapat memakai kuota atau menimbulkan biaya.

### 5. Simpan dan baca lagi di Library

1. Saat panel seleksi atau pratinjau potret terbuka, beri judul bila perlu, lalu klik **Simpan**.
2. Buka Library dengan `Alt+Shift+L` atau tautan di halaman Pengaturan.
3. Cari snippet berdasarkan kata kunci, filter berdasarkan jenisnya, atau tandai yang penting sebagai favorit.
4. Snippet tersimpan bisa diedit, disalin, diunduh, dihapus, atau diproses lagi dengan AI.
5. Gunakan export JSON untuk backup. Import JSON bisa dipakai untuk memindahkan library ke browser lain.

Operasi simpan, cari, edit, salin, dan unduh bekerja offline tanpa API key. Hanya tombol proses AI yang memakai provider.

### 6. Atur tampilan

Buka Pengaturan bagian **Tampilan** bila kamu ingin mengubah cara Jawab muncul di halaman:

- **Tombol gunting melayang** bisa digeser ke posisi yang nyaman, dan posisinya tersimpan.
- **Opasitas tombol gunting dan panel** bisa diatur untuk kenyamanan visual.

## Provider yang didukung

- **Google Gemini**, API key dari Google AI Studio.
- **OpenAI**, API key dari platform.openai.com.
- **Anthropic Claude**, API key dari console.anthropic.com.
- **Custom**, endpoint OpenAI-compatible milikmu sendiri untuk penggunaan lanjutan.

Yang dipakai adalah API key resmi masing-masing provider atau endpoint milikmu sendiri. Jawab tidak memakai login akun ChatGPT, Claude, atau Gemini, dan tidak memakai API internal tidak resmi.

Gemini mengembalikan jawaban sekaligus. OpenAI, Anthropic, dan Custom mendukung streaming bila endpointnya mendukung.

Model bawaan saat ini: OpenAI `gpt-4o-mini`, Anthropic `claude-sonnet-5`, dan Gemini `gemini-2.5-flash`. Nama model bisa diedit di Pengaturan.

## Privasi dan permission

- Snippet dan gambar tersimpan lokal di IndexedDB origin extension. Tidak ada cloud sync dari Jawab.
- Secara default, teks atau gambar dikirim ke provider pilihanmu saat kamu menekan tombol proses AI. Jika opsi jawaban otomatis setelah potret diaktifkan, gambar dikirim segera setelah capture berhasil. Ini bisa memakai kuota atau menimbulkan biaya.
- API key disimpan di `chrome.storage.local`. Ini bukan encrypted vault, jadi siapa pun yang memegang browser dan profilnya bisa membacanya. Jangan pasang Jawab dengan key pribadi di komputer bersama.
- Permission `storage` dipakai untuk pengaturan dan preferensi tampilan, dibatasi ke konteks tepercaya extension.
- Permission `activeTab` dan `scripting` dipakai untuk potret area dan injeksi content script saat extension diaktifkan dari toolbar.
- Permission `downloads` dipakai untuk mengunduh potret gambar dan backup JSON.
- Host permission permanen hanya untuk API resmi Anthropic, OpenAI, dan Google. Endpoint Custom meminta izin origin secara terpisah saat kamu menyimpan atau menguji pengaturannya.

## Troubleshooting

- **Tombol ? atau tombol gunting tidak muncul**: refresh tab-nya. Tab yang dibuka sebelum extension dipasang belum memiliki content script Jawab. Pastikan juga folder yang dipilih saat Load unpacked adalah folder yang langsung berisi `manifest.json`, bukan folder pembungkusnya.
- **Izin screenshot belum aktif**: klik ikon Jawab di toolbar atau pakai `Alt+Shift+S`. Bila masih gagal, buka `chrome://extensions`, klik **Details** pada Jawab, lalu atur **Site access** ke **On all sites**.
- **Tes koneksi gagal**: periksa API key, nama model, kuota provider, dan koneksi internet. Untuk endpoint Custom, periksa juga base URL dan izin originnya. Provider bawaan Custom memang kosong, jadi isi endpointnya atau ganti provider dulu.
- **Potret area gagal diproses**: pastikan model yang dipilih mendukung vision, lalu jalankan **Tes vision (gambar)** di Pengaturan.
- **Extension tidak jalan di halaman tertentu**: halaman sistem seperti `chrome://`, `brave://`, Chrome Web Store, halaman `file://`, dan PDF viewer bawaan memang dibatasi Chrome. Jawab tidak membypass batasan itu.
- **Capture dibatalkan sendiri**: tab, scroll, zoom, atau ukuran viewport berubah saat memotret. Ulangi potret tanpa menggeser halaman.

## Batasan

- Hasil AI bisa keliru. Periksa kembali penjelasan, ringkasan, dan terjemahan sebelum dipakai untuk keputusan penting.
- Jawab membaca teks atau area yang kamu pilih. Jawab tidak membaca seluruh halaman secara otomatis.
- API key dan biaya pemakaian adalah tanggung jawab pengguna.

## Pengembangan

```text
manifest.json      Manifest V3
background.js      Service worker: provider, streaming, capture, validasi pesan
content.js         Seleksi teks, potret area, panel popup
options.html/js    Pengaturan provider dan tampilan
library.html/js    Library snippet lokal dan export/import
storage.js         Lapisan IndexedDB
defaults.js        Default nonrahasia bersama
tests/             Regression test Node dengan mock, tanpa API asli
```

Jalankan test:

```bash
node tests/run-tests.js
```

## Status dan lisensi

Jawab saat ini masih versi personal dan lisensinya belum dibuka untuk publik. Untuk versi publik yang sudah open source dengan lisensi MIT, lihat [BacaAI](https://github.com/CL4Y0101/bacaai).
