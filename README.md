# Platform Pemantauan Kualitas Udara Berbasis Lokasi (LBS) dengan Peta Sebaran Real-Time

Platform Location-Based Service (LBS) dan Sistem Informasi Geografis (GIS) berbasis web murni (**100% Pure Software Architecture**) untuk pemantauan kualitas udara secara real-time. Dibangun menggunakan **W3C Web Geolocation API**, spatial sampling grid radial, caching spasial berbasis Geohash presisi 6 karakter pada SQLite lokal, serta agregasi data dari **Open-Meteo Air Quality API** (model CAMS ENSEMBLE).

---

## 1. Arsitektur & Tech Stack

Platform ini mengintegrasikan lapisan frontend reaktif dan backend API route handlers dalam satu kesatuan TypeScript Next.js:

- **Frontend & Backend Framework:** Next.js 15 (App Router), React 19, TypeScript 5
- **Styling & Komponen:** Tailwind CSS, Lucide React
- **Peta Interaktif & GIS:** Leaflet 1.9, React-Leaflet 5, IDW (Inverse Distance Weighting) Canvas Heatmap Overlay
- **Visualisasi Data:** Recharts (Grafik Time-Series 24 Jam Historis + 12 Jam Prakiraan)
- **Komputasi Geospasial:** Haversine Spherical Distance, Initial Bearing, Geodesic Projection, Base-32 Geohash Engine (level 6, ~1.2 km x 0.6 km)
- **Penyimpanan & Cache:** SQLite (`better-sqlite3` dengan WAL mode) di folder `data/`
- **Penyedia Data Polusi:** Open-Meteo Air Quality API (CAMS Global/Regional Forecast)
- **Test Runner:** Vitest (Node environment, 33 automated tests, 100% passing)

---

## 2. Struktur Proyek

```
.
├── docs/                                 # Salinan spesifikasi PRD & rencana implementasi
│   ├── PRD-Platform-Pemantauan-Kualitas-Udara-LBS.md
│   └── 2026-11-29-platform-pemantauan-kualitas-udara-lbs.md
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── air-quality/
│   │   │   │   ├── route-check/route.ts      # POST /api/air-quality/route-check
│   │   │   │   └── spatial-scan/route.ts     # POST /api/air-quality/spatial-scan
│   │   │   └── telemetry/
│   │   │       └── history/route.ts          # GET /api/telemetry/history
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx                          # Responsive Workspace Page
│   ├── components/
│   │   ├── dashboard/
│   │   │   └── AirQualitySidebar.tsx         # Sidebar analitik, telemetri, WHO bars, Recharts
│   │   └── map/
│   │       └── AirQualityMap.tsx             # Leaflet GIS Map, Accuracy Circle, IDW Heatmap
│   ├── hooks/
│   │   └── useGeolocationLBS.ts              # Hook W3C Geolocation, drift filter, presets
│   ├── lib/
│   │   ├── aqi-calculator.ts                 # US EPA AQI piecewise linear, WHO ratios, safe zone
│   │   ├── db.ts                             # SQLite Geohash cache (15m TTL) & telemetry log repo
│   │   ├── export.ts                         # Ekspor log ke CSV & GeoJSON FeatureCollection
│   │   ├── geodesy.ts                        # Haversine, bearing, projection, 17-point grid, Geohash
│   │   ├── gps-filter.ts                     # Sinyal GNSS classification, deadband filter, EMA
│   │   ├── idw.ts                            # Inverse Distance Weighting power 2 point & grid
│   │   └── open-meteo-client.ts              # Open-Meteo batch adapter, dedupe, null sanitizer
│   └── types/
│       └── geospatial.ts                     # TypeScript interfaces
├── tests/
│   ├── api/
│   │   ├── routes-validation.test.ts         # Test validasi input, 400 error, kontrak API
│   │   └── spatial-scan.test.ts              # Test deduplikasi Geohash, null hourly, timeout
│   ├── lib/
│   │   ├── aqi-calculator.test.ts            # Test kalkulasi US EPA AQI 113, WHO ratios, C9
│   │   ├── db.test.ts                        # Test cache hit 15m TTL, expired miss, telemetry logs
│   │   ├── export.test.ts                    # Test format CSV & GeoJSON [lon, lat]
│   │   ├── geodesy.test.ts                   # Test Haversine, bearing, Geohash encode/decode
│   │   ├── gps-filter.test.ts                # Test filter deadband, fallback bearing/speed, EMA
│   │   └── idw.test.ts                       # Test IDW sample point & 2D pixel grid
│   └── verification.test.ts                  # Test metrik PRD 8.2: geodesi <0.5%, cache >=75%
├── next.config.ts
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── vitest.config.ts
```

---

## 3. Cara Menginstal & Menjalankan

### Persyaratan Lingkungan
- Node.js versi 18 atau lebih baru (direkomendasikan Node.js 20 atau 22 LTS).
- npm versi 9 atau lebih baru.

### Langkah Instalasi

```bash
# 1. Masuk ke folder proyek
cd "/home/pxpxpxpxp/Kuliah/Semester 5/GPS"

# 2. Pasang seluruh dependensi
npm install

# 3. Jalankan seluruh rangkaian test otomatis (33 tests)
npm test

# 4. Jalankan server pengembangan lokal
npm run dev

# 5. Buka peramban di http://localhost:3000
```

### Build Produksi

```bash
# Kompilasi aplikasi untuk rilis produksi
npm run build

# Menjalankan server produksi
npm start
```

---

## 4. Daftar Asumsi

1. **Standar Breakpoint EPA PM2.5:** Perhitungan US EPA AQI menggunakan tabel resmi breakpoint EPA lama sesuai spesifikasi PRD (0–12.0 µg/m³ = "Baik"). Meskipun EPA merilis penyesuaian pada 2024 yang menurunkan ambang batas tahunan menjadi 9.0 µg/m³, proyek ini mempertahankan spesifikasi PRD agar konsisten dengan pengujian benchmark.
2. **Model Data Atmosfer CAMS:** Data polutan ($\text{PM}_{2.5}, \text{PM}_{10}, \text{CO}, \text{NO}_2, \text{O}_3$) bersumber dari model asimilasi CAMS ENSEMBLE milik Copernicus via Open-Meteo Air Quality API.
3. **Database SQLite Lokal:** Menggunakan database file SQLite `data/air_quality.sqlite`. Folder `data/` telah diabaikan (`.gitignore`) dan cocok untuk deployment lingkungan lokal, VM, atau container VPS yang memiliki persistent storage.

---

## 5. Batasan Teknis (Honest Limitations)

1. **Resolusi Spasial Model Atmosfer:**
   - Model CAMS memiliki resolusi grid makro regional (~11 km hingga 45 km di luar Eropa).
   - Selisih konsentrasi polutan antar titik dalam radius mikro (1–5 km) terkadang bernilai sangat kecil atau nol. Sistem menerapkan interpolasi spasial IDW (Inverse Distance Weighting) dan aturan mitigasi (bila $\Delta\text{AQI} < 5$, rekomendasi zona aman menampilkan: *"Tidak ada perbedaan berarti di radius ini"* alih-alih memberikan rekomendasi palsu).
2. **Konteks Keamanan HTTPS pada Perangkat Seluler:**
   - Sesuai standar W3C Geolocation API, browser memblokir akses chip GPS pada koneksi tidak aman (`http://`).
   - Akses sensor GPS nyata hanya berjalan pada `http://localhost` (saat testing di mesin lokal) atau domain dengan sertifikat SSL/TLS (`https://`).
3. **Perilaku Akurasi pada Komputer Desktop:**
   - Komputer desktop/laptop tanpa chip GNSS satelit mengandalkan estimasi IP/Wi-Fi (`IP_COARSE` dengan radius akurasi $\pm 100\text{--}1500\text{ meter}$).
   - Sistem menyediakan banner notifikasi non-intrusif dan fitur **Manual Pin Placement (Drag & Drop)** serta pilihan **Preset Lokasi Acuan (Kampus/Kota)** agar pengguna desktop tetap dapat melakukan evaluasi tanpa halangan.
4. **Penyimpanan SQLite pada Hosting Serverless:**
   - Hosting serverless murni (seperti Vercel atau AWS Lambda) memiliki filesystem bersifat ephemeral (sementara). Untuk persistensi cache dan riwayat jangka panjang pada arsitektur serverless, database dapat dimigrasikan ke PostgreSQL/PostGIS atau Turso (libSQL).

---

## 6. Checklist Pengujian Manual (Manual Verification Checklist)

Gunakan checklist ini saat mendemonstrasikan aplikasi:

- [ ] **Uji Izin GPS Ditolak / Fallback:**
  - Buka browser, pilih "Blokir / Deny" saat browser meminta izin lokasi.
  - Verifikasi: Aplikasi tidak crash, muncul notifikasi bahwa izin lokasi ditolak, peta otomatis memuat posisi preset default (Jakarta/Kampus ITB), dan badge status berubah menjadi `MANUAL_OVERRIDE`.
- [ ] **Uji Akurasi Rendah & Koreksi Posisi Manual:**
  - Pilih lokasi yang memiliki akurasi $> 100$ m atau gunakan preset.
  - Verifikasi: Muncul banner peringatan akurasi rendah. Geser marker biru pengguna ke lokasi lain atau klik peta. Verifikasi bahwa koordinat telemetri di sidebar terbarui dan pemindaian 17 titik grid langsung berjalan di titik baru.
- [ ] **Uji Radius Dinamis (1 km, 3 km, 5 km):**
  - Ganti selector radius pada kontrol peta atau sidebar.
  - Verifikasi: Lingkaran batas radius di peta berubah ukuran secara proporsional dan 16 titik sampel radial luar/dalam menyesuaikan posisinya.
- [ ] **Uji Live Tracking & Drift Filtering:**
  - Aktifkan tombol **Live Tracking**.
  - Verifikasi: Sinyal pembaruan lokasi mikro (< 15 m) ditekan dan tidak memicu refresh jaringan berlebihan. Jika marker digeser $\ge 250$ m, sistem otomatis memicu rescan grid baru.
- [ ] **Uji Destination & Route Corridor Check:**
  - Buka tab "Rute" di sidebar, klik **Aktifkan Mode Klik**.
  - Klik sembarang titik tujuan di peta.
  - Verifikasi: Tergambar garis koridor ungu yang menghubungkan Titik Awal ($A$), Titik Tengah ($M$), dan Titik Tujuan ($B$). Sidebar menampilkan perbandingan AQI, PM2.5, jarak total Haversine, dan sudut bearing perjalanan.
- [ ] **Uji Heatmap IDW Multi-Polutan:**
  - Ganti parameter heatmap di pojok kanan atas peta (AQI, PM2.5, PM10, CO, NO2, O3) dan geser slider opasitas.
  - Verifikasi: Kanvas heatmap merender gradasi warna kontinyu sesuai skala 6 warna standar US EPA dan merespons zoom/pan secara mulus.
- [ ] **Uji Ekspor Log Riwayat:**
  - Lakukan beberapa pemindaian lokasi, buka tab "Log" di sidebar.
  - Klik **Unduh CSV**: Verifikasi file `.csv` terunduh dengan header lengkap dan koordinat 6 desimal.
  - Klik **Unduh GeoJSON**: Verifikasi file `.geojson` terunduh dan valid saat dibuka di geojson.io (koordinat berurutan `[longitude, latitude]`).
