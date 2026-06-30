# Mahalla Usta — Backend API

Bu server Mijoz, Usta va Admin ilovalarining barchasi uchun **umumiy** ma'lumotlar bazasi va API'ni ta'minlaydi. Endi 3 ta ilova bir-biri bilan real vaqtda gaplasha oladi.

## 1-qadam: Bepul baza yarating (Supabase)

1. **supabase.com** ga kiring, bepul ro'yxatdan o'ting
2. "New Project" tugmasini bosing, nom bering (masalan `mahalla-usta`), parol o'rnating va saqlang
3. Loyiha tayyor bo'lgach, chap menyudan **SQL Editor** ni oching
4. Shu papkadagi `schema.sql` faylining ichidagi kodni nusxalab, SQL Editor'ga joylang va **Run** bosing — bu jadvallarni yaratadi
5. Chap menyudan **Project Settings → Database** ga o'ting, **Connection string** (URI shaklida) ni toping va nusxalang — bu sizning `DATABASE_URL` manzilingiz

## 2-qadam: Serverni joylashtiring (Render)

1. **render.com** ga kiring, GitHub akkountingiz bilan ro'yxatdan o'ting
2. Bu `backend` papkasini GitHub'ga yuklang (yangi repository yarating, fayllarni shu yerga tashlang)
3. Render'da **New → Web Service** tugmasini bosing, GitHub repo'ngizni tanlang
4. Sozlamalar:
   - Build Command: `npm install`
   - Start Command: `npm start`
5. **Environment Variables** bo'limiga o'ting va quyidagilarni qo'shing (`.env.example` faylidagi nomlar bilan bir xil):
   - `DATABASE_URL` — Supabase'dan olgan connection string
   - `JWT_SECRET` — istalgan uzun tasodifiy satr
   - `ADMIN_USER` — admin login (masalan `admin`)
   - `ADMIN_PASS` — admin parol (masalan `admin123`)
6. **Deploy** tugmasini bosing — 2-3 daqiqada serveringiz tayyor bo'ladi
7. Render sizga link beradi, masalan: `https://mahalla-usta-api.onrender.com`

## 3-qadam: Frontend ilovalarni ulang

Shu linkni menga yuboring — men 3 ta ilovaning kodini (Mijoz, Usta, Admin) shu serverga ulab, localStorage o'rniga haqiqiy API chaqiruvlarini ishlatadigan qilib qayta tayyorlab beraman.

## Eslatma

Render'ning bepul tarifi 15 daqiqa harakatsizlikdan keyin "uxlab qoladi" — birinchi so'rov sekinroq (5-10 soniya) javob berishi mumkin, bu normal holat. Agar bu tezlik muammo bo'lsa, kelajakda pullik tarifga ($7/oy atrofida) o'tish mumkin.

## API yo'llari (umumiy ko'rinish)

- `POST /api/auth/register` — mijoz yoki usta ro'yxatdan o'tishi
- `POST /api/auth/login` — mijoz yoki usta kirishi
- `POST /api/auth/admin-login` — admin kirishi
- `GET /api/ustalar?kasb=elektrik` — ustalar ro'yxati
- `POST /api/orders` — buyurtma yaratish (mijoz)
- `GET /api/orders/mine` — mening buyurtmalarim (mijoz)
- `GET /api/orders/feed` — yangi buyurtmalar (usta)
- `GET /api/orders/my-jobs` — mening ishlarim (usta)
- `GET /api/orders/earnings` — daromad (usta)
- `POST /api/orders/:id/accept` / `/reject` / `/finish` — usta amallari
- `GET /api/admin/stats` / `/orders` / `/ustalar` / `/mijozlar` — admin paneli
