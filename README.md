# Qarshi Car — 3D Open World

Qarshi va uning atroflarida avtomobil boshqarish uchun brauzer o‘yini.

## Ishga tushirish
1. GitHub Pages'ni yoqing: Settings → Pages → Deploy from a branch → main → /(root).
2. Sayt: https://shodiyor986.github.io/Qarshi-Car/
3. O‘yin xaritasi uchun internet aloqasi zarur.

## Hozirgi prototip
- Three.js asosidagi 3D sahna va avtomobil boshqaruvi.
- Uchinchi shaxs va salon kamerasi (C).
- Telefon uchun sensorli boshqaruv tugmalari.
- OSM Overpass orqali yo‘llar, binolar va suv yo‘llarini yuklash.
- Taksi, yetkazib berish va yuk tashish vazifalari.
- Pul, yoqilg‘i, mashina sotib olish va brauzerda saqlash.
- E — avtosalon, R — eng yaqin yo‘lga qaytish, Esc — oynani yopish.

## Boshqaruv
| Tugma | Vazifa |
|---|---|
| W / ↑ | Gaz |
| S / ↓ | Tormoz / orqaga |
| A / ← va D / → | Burilish |
| Space | Qo‘l tormozi |
| Shift | Tormoz |
| C | Kamera rejimini almashtirish |
| E | Avtosalon (yaqinida) |
| R | Eng yaqin yo‘lga qaytish |

## Xarita va chegaralar — muhim
Xarita ma'lumotlari OpenStreetMap'dan keladi. © OpenStreetMap contributors, ODbL 1.0.
Hozirgi build'da hududning vaqtinchalik to‘rtburchak geofence'i ishlatiladi. Foydalanuvchi yuborgan Google Maps skrinshotidagi qora chiziqlar bir nechta uzilgan bo‘laklardan iborat; ular o‘z-o‘zidan bitta yopiq poligon hosil qilmaydi. Shuning uchun bu build hali skrinshotdagi chegara trace'ini yakuniy ko‘rinishda bajarmaydi. Keyingi xarita bosqichida tasdiqlangan yopiq poligon bo‘yicha aniq geofence, yo‘l/ko‘prik/suv obyektlari va hududiy optimizatsiya qilinadi.

## Texnik eslatma
- O‘yin Three.js CDN va OpenStreetMap Overpass xizmatiga ulanadi.
- Overpass serverlari band bo‘lsa, xarita yuklanishi sekinlashishi yoki qayta urinish talab qilishi mumkin.
- OSM qamrovi joylarga qarab farq qiladi; xaritadagi barcha yo‘llar, daraxtlar yoki ko‘priklar to‘liq bo‘lishi kafolatlanmaydi.
- OSM ma'lumotlarini qayta tarqatishda ODbL shartlari va attribution talablariga rioya qiling: https://www.openstreetmap.org/copyright