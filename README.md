# Qarshi Car — 3D Open World

Qarshi shahri ruhidagi brauzerda ishlaydigan 3D haydash prototipi.

## Ishga tushirish
GitHub Pages: Settings → Pages → Deploy from a branch → main → /(root).
Sayt: https://shodiyor986.github.io/Qarshi-Car/

## Boshqaruv
- W / ↑: gaz yoki piyoda oldinga yurish
- S / ↓: tormoz/orqaga yurish
- A / ←, D / →: burilish
- Space: qo‘l tormozi
- Shift: tormoz
- C: uchinchi shaxs / salon kamerasi
- F: mashinadan tushish yoki qayta o‘tirish
- E: avtosalon yonida salonni ochish
- R: eng yaqin yo‘lga qaytish

## Qo‘shilgan imkoniyatlar
- Three.js 3D avtomobil, shaffof oynalar, salon ichki elementlari.
- Shahar markazida protsedurali yo‘l tarmog‘i, yo‘l chiziqlari, binolar, daraxtlar va ko‘cha chiroqlari.
- OpenStreetMap Overpass orqali haqiqiy yo‘l va bino geometriyasini yuklashga urinish.
- Harakatlanadigan transport va piyodalar.
- Svetoforlar va qizil chiroqdan o‘tganda 50 000 so‘m jarima.
- Mashinadan tushib piyoda yurish va qayta mashinaga o‘tirish.
- Avtosalon oldida ko‘rgazma avtomobillari, sotib olish va tanlash.
- Taksi, yetkazib berish va yuk tashish vazifalari.
- Tezlashtirilgan o‘yin vaqti, kun/tun yoritilishi.
- 10-dekabr–10-yanvar mavsumida qor, yangi yil bezaklari ruhidagi bayram, tungi salyutlar va paqildoq effektlari; o‘yin taqvimida 31-dekabr 00:00 da maxsus salyut.
- Pul, mashina va yoqilg‘i brauzer xotirasida saqlanadi.

## Xarita haqida
Xarita chegarasi hozircha vaqtinchalik geografik to‘rtburchak. Oldin yuborilgan Google Maps tasviridagi qora yo‘llar/chegara chiziqlari hali yagona aniq poligon qilib raqamlashtirilmagan. OSM qamrovi va Overpass serverining ishlashiga qarab haqiqiy yo‘llar, binolar farq qilishi mumkin. Protsedurali shahar markazi xarita serveri ishlamagan paytda ham yo‘l va shahar ko‘rinishini beradi.

OSM ma'lumotlari: © OpenStreetMap contributors, ODbL. https://www.openstreetmap.org/copyright

## Eslatma
Bu hali to‘liq fotorealistik GTA darajasidagi o‘yin emas, balki yangi shahar hayoti tizimlari qo‘shilgan ishlaydigan prototip. Keyingi bosqichlarda aniq Qarshi xarita poligoni, ko‘priklar/suv havzalari, batafsil 3D avtomobil modellari, ovozlar va optimallashtirish qo‘shiladi.


## Haqiqiy 3D avtomobil modellari (GLB)

O‘yin avtomobillari Three.js GLTFLoader orqali tashqi GLB manbalaridan yuklanadi. Modellar CC0 1.0 litsenziyasida berilgan; teksturalari GLB faylining ichida saqlangan.

- Damas uchun kuzovi balandroq minivan modeli: [Small Camper Minivan](https://mint.gg/free-3d-models/small-camper-minivan) — [GLB](https://cdn.mint.gg/owned-artifacts/beac1d17f8d07ceb874b8255778b36dfd1faed303fea0b430b7b2ac3fbebce0c).
- Matiz va Leaf uchun ixcham hatchback modeli: [Teal Compact Hatchback](https://mint.gg/free-3d-models/teal-compact-hatchback) — [GLB](https://cdn.mint.gg/owned-artifacts/dad48eff30179579d60783af77430167b8331effeb817a29acf9330d67e6f2c1).
- Nexia 3, Lacetti, Prius, BYD Seal va Tesla Model 3 uchun sedan sinfidagi model: [Realistic Modern Car](https://mint.gg/free-3d-models/realistic-modern-car) — [GLB](https://cdn.mint.gg/owned-artifacts/a60a5a2cef62fb81063937cdadca51d8dce06bd6f2336c466f22bbfd9282a922).

**Muhim:** bu bepul CC0 modellar avtomobil sinfiga mos umumiy 3D kuzovlardir; ular Damas, Matiz, Nexia, Lacetti, Prius, BYD yoki Tesla zavodining aynan original CAD modellari emas. Aniq marka/kuzov nusxasi topilganda MODEL_URLS xaritasiga alohida GLB URL qo‘shib almashtirish mumkin. Modellar tashqi CDN’dan yuklangani uchun o‘yin ishlayotganda internet aloqasi kerak.

GLB yuklanmasa, o‘yin to‘xtab qolmasligi uchun avvalgi yengil fallback model ko‘rsatiladi.

## 3D shahar aktivlari

O‘yin shahar muhitida quyidagi tashqi GLB/GLTF modellarni yuklaydi:

- Uylar: Kenney City Kit Commercial (CC0) — Screenrove GLB.
- Daraxtlar: Kenney Nature Kit — Verdagris GLB.
- Ko‘cha chiroqlari: Polyfork Street-lamp.
- Svetoforlar: Polyfork Traffic-light; qizil/sariq/yashil chiroqlar o‘yin ichida navbat bilan yonadi.
- Zapravka nasoslari: Polyfork Gas-pump.
- Yo‘l belgilari: Polyfork Road Sign Post.
- Piyodalar: Polyfork Man Walking (skelet va yurish animatsiyasi mavjud).
- Osmon: gradient sky dome, harakatlanuvchi 3D bulutlar.
- Qor: kamera atrofida yangilanadigan zarracha tizimi.
- Yo‘llar: asfalt, chet chiziqlari va uzilgan markaziy chiziqlar.

Tashqi modellar internet orqali yuklanadi. Model yuklanmasa, o‘yin zaxira geometriyani ko‘rsatadi. Birinchi yuklanishda ayrim obyektlar kechroq paydo bo‘lishi mumkin. GLB manbalari va litsenziyalarini manba sahifalarida tekshiring.

Mashina GLB modellari ichidagi old-orqa yo‘nalish tuzatildi: modelning burni harakat yo‘nalishiga qaraydi, kamera esa orqadan ergashadi.
