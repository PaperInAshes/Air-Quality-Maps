# Platform Pemantauan Kualitas Udara Berbasis Lokasi (LBS)

Platform Location-Based Service (LBS) dan Sistem Informasi Geografis (GIS) berbasis web murni (100% Pure Software) untuk pemantauan kualitas udara real-time menggunakan W3C Web Geolocation API, spatial sampling grid, Geohash caching SQLite, dan Open-Meteo Air Quality API.

## Fitur Utama
- Akuisisi GPS real-time & visualisasi lingkaran ketidakpastian akurasi
- Spatial sampling grid radial (17 titik) pada radius 1 km, 3 km, dan 5 km
- Rekomendasi zona aman terdekat dengan selisih AQI
- Peta interaktif Leaflet dengan heatmap IDW multi-polutan (AQI, PM2.5, PM10, CO, NO2, O3)
- Pengecekan kualitas udara koridor rute & titik tujuan (Destination Check)
- Spatial caching Geohash presisi 6 karakter (TTL 15 menit)
- Grafik time-series 24 jam historis & prediksi 12 jam
- Ekspor log telemetri GPS & pembacaan kualitas udara ke CSV dan GeoJSON

## Asumsi
1. Menggunakan data model atmosfer CAMS ENSEMBLE via Open-Meteo Air Quality API (resolusi global ~11 km hingga ~45 km).
2. PM2.5 dihitung berdasarkan tabel breakpoint US EPA standar (0–12.0 µg/m³ = Baik) sesuai spesifikasi PRD. Versi EPA 2024 menurunkan batas "Baik" menjadi 9.0 µg/m³, namun proyek ini mempertahankan standar EPA sesuai PRD.
3. Database SQLite lokal disimpan di folder `data/` dan tidak persisten pada deployment serverless tanpa persistent disk.

## Menjalankan Proyek
```bash
# Install dependencies
npm install

# Jalankan test suite
npm test

# Jalankan server development
npm run dev

# Build untuk produksi
npm run build
npm start
```
