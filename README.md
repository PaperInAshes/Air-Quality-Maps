# Platform Pemantauan Kualitas Udara Berbasis Lokasi (LBS) dengan Peta Sebaran Real-Time

Platform Location-Based Service (LBS) dan Sistem Informasi Geografis (GIS) berbasis web murni (**100% Pure Software Architecture**) untuk pemantauan kualitas udara secara real-time. Dibangun menggunakan **W3C Web Geolocation API**, spatial sampling grid radial, pindai seluruh area Indonesia, caching spasial berbasis SQLite lokal, serta agregasi data polusi & cuaca dari **Open-Meteo API** (model CAMS ENSEMBLE).

---

## 1. Arsitektur & Tech Stack

Platform ini mengintegrasikan lapisan frontend peta-penuh reaktif dan backend API route handlers dalam satu kesatuan TypeScript Next.js:

- **Frontend & Backend Framework:** Next.js 15 (App Router), React 19, TypeScript 5
- **Styling & Komponen:** Tailwind CSS, Lucide React
- **Peta Interaktif & GIS:** Leaflet 1.9, React-Leaflet 5, IDW (Inverse Distance Weighting) Canvas Heatmap Overlay
- **Visualisasi Data:** Recharts (Grafik Time-Series 24 Jam Historis + 12 Jam Prakiraan)
- **Komputasi Geospasial:** Haversine Spherical Distance, Initial Bearing, Geodesic Projection, Base-32 Geohash Engine (level 6, ~1.2 km x 0.6 km)
- **Penyimpanan & Cache:** SQLite (`better-sqlite3` dengan WAL mode) di folder `data/`
- **Penyedia Data Polusi & Cuaca:** Open-Meteo Air Quality API (CAMS Global/Regional Forecast) & Open-Meteo Forecast API
- **Test Runner:** Vitest (Node environment, 93 automated tests di 22 berkas uji, 100% passing)

---

## 2. Desain

Aplikasi memakai tampilan **peta-penuh bertema gelap tunggal** (`fixed inset-0`) dengan callout lingkaran AQI di kiri atas, garis penghubung 1 px menuju penanda terpilih, baris statistik polutan di bawah callout, panel detail geser (`DetailDrawer` / bottom sheet di mobile), dan kontrol bawah (`BottomBar`). Tanpa gradien, glow, blur, bayangan tebal, dan emoji; warna mencolok hanya digunakan untuk 6 kategori US EPA AQI.

### Token Warna (`src/app/globals.css` & `src/lib/design-tokens.ts`)

| Token | Nilai | Kegunaan |
| :--- | :--- | :--- |
| `--bg` | `#1C1C1C` | Latar halaman dan dasar kontainer peta |
| `--panel` | `#262626` | Latar panel detail, dialog lokasi, kartu hover, dan kontrol |
| `--line` | `rgba(255, 255, 255, 0.35)` | Garis pemisah utama & border panel (1 px) |
| `--line-soft` | `rgba(255, 255, 255, 0.15)` | Garis pemisah baris tabel |
| `--text` | `#F5F5F5` | Teks utama dan angka statistik |
| `--muted` | `#A3A3A3` | Label sekunder (`11 px` kapital) dan catatan kaki |
| `--ring` | `rgba(255, 255, 255, 0.65)` | Cincin penanda grid dan penanda daerah tak terpilih |
| `--basemap-filter` | `invert(1) hue-rotate(180deg) brightness(0.8) contrast(0.95) saturate(0.3)` | Filter CSS khusus `.leaflet-tile-pane` agar tile OSM gelap tanpa memengaruhi heatmap atau penanda |

### Mengganti Peta Dasar (`src/lib/basemap.ts`)

Konfigurasi tile peta dasar terpusat di konstanta `BASEMAP` pada `src/lib/basemap.ts` (`url`, `attribution`, `cssFilter`). Untuk beralih ke penyedia tile gelap bawaan (tanpa filter inversi), cukup ganti `url` dan `attribution` di `src/lib/basemap.ts`, kosongkan `cssFilter`, lalu sesuaikan `--basemap-filter` di `src/app/globals.css`. Pastikan syarat penggunaan dan atribusi penyedia tile dipatuhi sebelum dipakai.

### Kontras Otomatis Teks Callout (`src/lib/aqi-display.ts`)

Warna teks di dalam lingkaran callout AQI tidak di-hardcode putih untuk semua kategori, melainkan dipilih otomatis lewat `readableTextColor(bgHex)` menggunakan rasio kontras WCAG 2.x (`contrastRatio`):
- Kategori **Baik** (`#10B981`), **Sedang** (`#F59E0B`), **Sensitif** (`#F97316`), **Tidak Sehat** (`#EF4444`), dan **Sangat Tidak Sehat** (`#8B5CF6`) memakai teks gelap `#111111` agar kontras tetap >= 4.5:1.
- Kategori **Berbahaya** (`#7F1D1D`) memakai teks putih `#FFFFFF` dan diberi border putih 2 px karena `visibleOnDark('#7F1D1D')` mendeteksi rasio kontras marun terhadap latar `#1C1C1C` di bawah 3:1.

---

## 3. Kontrol Peta & Mode Pindai Seluruh Area

### Kontrol Peta Baru (`src/components/map/MapInteractions.tsx`)
- **Klik kiri (< 5 px):** Memindahkan titik pindaian ke koordinat tersebut (jika Live Tracking aktif, otomatis dimatikan dengan notifikasi singkat). Saat mode Rute aktif, klik kiri memilih titik tujuan.
- **Tahan klik kanan + seret:** Menggeser peta (menu konteks browser hanya dimatikan di dalam area peta).
- **Seret klik kiri:** Tidak menggeser peta (mencegah geseran tak sengaja).
- **Scroll:** Zoom in / zoom out (atau tombol `+` / `−` `44x44 px` di kanan atas).
- **Layar sentuh:** Seret satu jari untuk menggeser peta, ketuk untuk memindahkan titik pindaian, cubit dua jari (pinch) untuk zoom.

### Mode Pindai Seluruh Area (`POST /api/air-quality/region-scan`)
1. Zoom out peta hingga level zoom `<= 9`. Tombol **Pindai seluruh area** muncul di sisi kiri `BottomBar`.
2. Tekan tombol tersebut untuk memindai seluruh daerah Indonesia yang berada dalam batas peta terlihat (maksimum 120 titik).
3. Peta menampilkan heatmap IDW (jarak maksimum 120 km dari titik sampel agar tidak menutupi laut jauh) serta penanda daerah berbentuk cincin.
4. **Hover** (desktop) atau **ketuk** (sentuh) penanda untuk melihat `RegionCard` berisi polutan, rasio WHO, cuaca, sumber umum polutan, dan konteks cuaca.
5. **Klik penanda daerah** atau pilih baris pada tab **Daerah** di `DetailDrawer` untuk memindahkan subjek `AqiCallout`, baris statistik, judul atas, dan garis penghubung ke daerah tersebut.
6. Daerah yang gagal diambil datanya (dan tidak memiliki cache lama) ditandai **Data tidak tersedia** tanpa data simulasi.
7. Tekan **Kembali ke titik lokal** di `BottomBar` untuk kembali ke mode pemantauan titik lokal.

---

## 4. Sumber Dataset Daerah & Kuota Open-Meteo

- **Dataset Daerah (`src/data/indonesia-regions.ts`):** Berisi **70 titik statis** di Indonesia, terdiri atas **38 ibu kota provinsi** (termasuk 4 provinsi baru di Papua: Papua Tengah, Papua Pegunungan, Papua Selatan, Papua Barat Daya) ditambah 32 kota besar prioritas. Koordinat merupakan titik pusat kota pendekatan (bukan batas administratif poligon) dan divalidasi oleh `tests/data/indonesia-regions.test.ts` berada di kotak batas Indonesia (`-11.1 < lat < 6.1`, `94.9 < lon < 141.1`).
- **Pengelolaan Kuota Open-Meteo:**
  - Permintaan multi-koordinat digabung dan dipecah maksimal **50 koordinat per panggilan HTTP** dengan concurrency maksimal 3 dan timeout 5.000 ms.
  - Hasil polutan (`spatial_air_cache`) dan cuaca (`region_weather_cache`) disimpan di SQLite dengan TTL **15 menit**, ditambah cache sisi klien pada `useRegionScan` berbasis kunci bounds yang dibulatkan per `0.25°`.
  - Permintaan bersamaan untuk daftar daerah yang identik digabung melalui in-flight deduplication (`inFlightRequests`).

---

## 5. Cara Menginstal & Menjalankan

### Persyaratan Lingkungan
- Node.js versi 18 atau lebih baru (direkomendasikan Node.js 20 atau 22 LTS).
- npm versi 9 atau lebih baru.

```bash
# 1. Masuk ke folder proyek
cd "/home/pxpxpxpxp/Kuliah/Semester 5/GPS"

# 2. Pasang seluruh dependensi
npm install

# 3. Jalankan seluruh rangkaian test otomatis (93 tests)
npm test

# 4. Jalankan server pengembangan lokal
npm run dev

# 5. Buka peramban di http://localhost:3000
```

### Build Produksi

```bash
npm run build
npm start
```

---

## 6. Daftar Asumsi & Batasan Teknis

1. **Standar Breakpoint EPA PM2.5:** Perhitungan US EPA AQI memakai tabel breakpoint `0–12.0 µg/m³ = Baik` sesuai PRD awal, dengan pemotongan desimal EPA agar nilai di celah desimal (mis. `12.05`) tidak turun ke 0.
2. **Model Data Atmosfer CAMS:** Data polutan berasal dari model asimilasi CAMS ENSEMBLE via Open-Meteo dengan resolusi grid regional ~11–45 km di luar Eropa; hasil bersifat estimasi sel model, bukan pengukuran sensor lokal.
3. **Kejujuran Penjelasan Polutan:** Informasi sumber polutan pada `RegionCard` bersumber dari daftar umum literatur (bukan deteksi sumber spesifik di lokasi) dan konteks cuaca aktual.
4. **HTTPS untuk Geolocation Mobile & SQLite Non-Serverless:** Akses sensor GNSS browser memerlukan `https://` atau `http://localhost`, dan penyimpanan SQLite memerlukan persistent filesystem (bukan hosting serverless ephemeral).
