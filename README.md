# 🚗 Qarshi Car — 3D brauzer o'yini

Qarshi shahri xaritasi asosida yaratilgan 3D o'yin. Mashinada shaharni aylaning, turli ishlarni bajaring, pul ishlang va avtosalondan yangi mashina sotib oling.

## Fayllar

```
Qarshi-Car/
├── index.html   — asosiy sahifa
├── style.css    — interfeys (HUD, xarita, salon oynasi)
├── game.js      — o'yin mantiqi (3D, mashina, ishlar, salon)
└── README.md
```

## Ishga tushirish

**1-usul:** `index.html` faylini brauzerda oching (Chrome, Edge, Firefox).

**2-usul (GitHub Pages orqali onlayn):**
1. Fayllarni `shodiyor986/Qarshi-Car` repozitoriyasiga yuklang.
2. Repozitoriyada **Settings → Pages** bo'limiga kiring.
3. **Source:** `Deploy from a branch`, **Branch:** `main`, papka `/ (root)` — **Save** tugmasini bosing.
4. Bir necha daqiqadan so'ng o'yin manzili: `https://shodiyor986.github.io/Qarshi-Car/`

> Eslatma: o'yin 3D kutubxona (Three.js) ni CDN orqali yuklaydi, shuning uchun internet kerak.

## Boshqaruv

| Tugma | Vazifa |
|---|---|
| `W` / `↑` | Gaz |
| `S` / `↓` | Tormoz / orqaga yurish |
| `A` `D` / `←` `→` | Burilish |
| `Space` | Qo'l tormozi (drift uchun) |
| `E` | Avtosalonga kirish (salon yaqinida) |
| `X` | Joriy ishni bekor qilish |
| `R` | Mashinani eng yaqin yo'lga qaytarish |
| `Esc` | Oynani yopish |

## O'yin

- **Taksi** (sariq belgi): yo'lovchini oling va manziliga (yashil belgi) olib boring.
- **Yetkazib berish** (ko'k belgi): posilkani oling va belgilangan vaqt ichida mijozga yetkazing. Tez yetkazsangiz bonus olasiz.
- **Avtosalon** (qizil bino, shaharning shimoli-sharqida): Nexia 3, Cobalt, Gentra, Malibu va Sport GT mashinalarini sotib oling yoki almashtiring.
- O'yin holati (pul va mashinalar) brauzerda saqlanadi.
- Yuqori o'ng burchakdagi xaritada ish belgilari va mashinangiz ko'rinadi.

## Sozlash

- Yo'llar `game.js` faylidagi `RING_PX` va `HIGHWAY_PX` massivlari bilan belgilangan (xaritadagi piksel koordinatalari).
- Avtosalon joyi: `SALON_PX`.
- Mashinalar ro'yxati va narxlari: `CARS` massivi.
- Ish mukofotlari: `spawnJob` va `completeJob` funksiyalarida.

## Keyingi yaxshilashlar (g'oyalar)

- Telefon uchun ekrandagi tugmalar (touch boshqaruv)
- Shahar trafigi (boshqa mashinalar)
- Yangi ish turlari (politsiya, tez yordam, yo'lovchi tashish)
- Ovoz effektlari va tungi rejim
