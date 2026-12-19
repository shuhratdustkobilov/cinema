# ART TV zaxirasi va tiklash tartibi

## Qayerda saqlanadi

* `shuhratdustkobilov/cinema` ichidagi `.github/workflows/backup-d1.yml` tiklashni sinaydi, barqaror commitni belgilaydi va yopiq repozitoridan chaqiriladi.
* Yagona jadval [cinema-backups](https://github.com/shuhratdustkobilov/cinema-backups/actions) ichida. Har kuni 21:30 UTC, ya’ni keyingi kun 02:30 Toshkent vaqti. GitHub ishni kech boshlashi mumkin. Qo‘lda ishga tushirish uchun **ART TV private backups → Run workflow → main** tanlang. Faqat Git nusxasi kerak bo‘lsa, **Only verify and save Git history** ni belgilang.
* [Yopiq Releases](https://github.com/shuhratdustkobilov/cinema-backups/releases) ichidagi `source-*` faqat ochiq kod va uning tarixi. `recovery-*` ichida `art-tv.enc` bo‘ladi. Shu run uchun yuklab olingan faylni qayta tiklash bosqichi ham yashil bo‘lsin. Arxivlar avtomatik o‘chmaydi. Kamida oxirgi 30 kunni va oxirgi tekshirilgan nusxani saqlang. Joy va Actions sarfini har oy tekshiring.
* Har yangi barqaror versiyani belgilash uchun cinema → Actions → ART TV backup and recovery → Run workflow orqali main dagi to‘liq commit SHA ni kiriting. Ikkala tekshiruvdan o‘tgan commitga `backup-YYYYMMDD-<sha>` tegi qo‘yiladi. Mavjud teglar ko‘chirilmaydi.
* Yopiq repozitorini ochiq qilmang. Ishga tushgan zaxiralash muvaffaqiyatsiz tugasa, egasiga yopiq Issue ochiladi. GitHub bildirishnomalarini yoqing. Ish umuman boshlanmagan bo‘lsa, Issue yaratilmasligi mumkin. Eng yangi yashil run vaqtini ham kuzating.

## Kirish va kalitlar

Yopiq repozitorining **Settings → Secrets and variables → Actions** bo‘limida uchta repository secret kerak.

| Nomi | Qayerdan olinadi |
|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | Workers & Pages → Account details |
| `CLOUDFLARE_API_TOKEN` | Faqat loyiha akkauntiga D1 Read, Workers Scripts Read va Pages Read |
| `BACKUP_ENCRYPTION_KEY` | Parol menejerida yaratilgan 64 belgili tasodifiy maxfiy satr |

Kalitning alohida nusxasini parol menejerida saqlang. Kalit almashsa, eski nusxalarning kalitini ham saqlang. Ochilgan arxiv, ma’lumotlar, kalitlar va diagnostika jurnallarini commit qilmang. Tokenni o‘zgartirish uchun eski tokenni bekor qilishdan avval yangi token bilan muvaffaqiyatli nusxa oling. Ishlayotgan tizimdagi boshqa secretlar parol menejeridan alohida tiklanadi.

Yopiq chaqiruvda workflow manzili va `revision` bir xil, tekshirilgan to‘liq cinema SHA ga bog‘langan bo‘lsin. Yangi versiyaga o‘tishda ikkala joyni yangilang. Tiklash kodini o‘sha versiyadan va arxivning alohida shifrlangan nusxasini GitHub’dan tashqarida ham saqlang. GitHub hisobiga kirish butunlay yo‘qolganida bu juda muhim.

## Nusxani xavfsiz tekshirish

Haqiqiy arxivlarni faqat ishonchli, shifrlangan diskda oching. Linux uchun Git, Python 3.11+ va Python cryptography paketi kerak. Quyidagi buyruqlarni cinema ildizida Bash orqali bajaring. Oldindan mavjud bo‘lmagan chiqish papkasini tanlang.

```bash
umask 077
read -rs -p 'Arxiv kaliti ' BACKUP_ENCRYPTION_KEY
export BACKUP_ENCRYPTION_KEY
python3 ops/backup/recovery.py restore /secure/art-tv.enc /secure/art-restore
unset BACKUP_ENCRYPTION_KEY
```

Dastur kalitni scrypt orqali tayyorlaydi, AES-256-GCM va fayllarning SHA-256 qiymatlarini tekshiradi. Ikkala SQLite nusxasini alohida ochadi, SQL orqali yangi lokal bazalarga qayta yuklaydi. Qatorlar, jadvallar, indekslar, integrity_check va foreign_key_check tekshiriladi. Kutilgan natija chiqmasa arxivni ishlatmang. Tiklash buyrug‘i Cloudflare’ga ulanmaydi. Kichik sun’iy sinovni `python3 ops/backup/test_recovery.py` bilan bajaring.

## Kod yoki deploymentni qaytarish

1. GitHub mavjud bo‘lsa, oxirgi noto‘g‘ri o‘zgarish uchun alohida revert PR oching. Boshqa commitlarga tegmang. Tezkor qaytarish uchun Pages → shuhart → Deployments → oldingi muvaffaqiyatli production → Rollback. Worker versiyasi ham o‘zgargan bo‘lsa, uning Deployments bo‘limidan mos versiyani alohida tanlang. Bu holatda D1 ni qaytarmang.
2. Kod o‘chgan bo‘lsa, `source-*` dan `cinema.bundle` ni oling yoki arxivdan tiklang. Alohida bo‘sh katalogda tekshiring.

```bash
git clone --mirror /secure/art-restore/cinema.bundle /secure/recovered.git
git -C /secure/recovered.git fsck --full
git -C /secure/recovered.git show-ref --heads --tags
```

3. Yangi, bo‘sh, avvaliga yopiq repozitorini tanlang. Faqat egasi tasdiqlagach `git -C /secure/recovered.git push "$NEW_EMPTY_REMOTE" 'refs/heads/*:refs/heads/*' 'refs/tags/*:refs/tags/*'` bilan yuboring. Force push qilmang. Main, Actions, GitHub App ruxsatlari va deployment integratsiyalarini qayta tekshiring. Git bundle ichida Issues, GitHub Secrets, Actions tarixi va Git LFS obyektlari bo‘lmaydi.

## Cloudflare konfiguratsiyasi

* `pages.json` orqali `shuhart`, production `main`, `npm run build`, `dist`, moslik parametrlari va `VYLA_WORKER` → `vplay-api` bog‘lanishini solishtiring. Koddagi eski Pages nomi bilan ishlab turgan loyihani almashtirmang.
* Worker uchun `<nom>.json` da binding, o‘zgaruvchi turi va nomi, cron va moslik parametrlari bor. `<nom>.script` Cloudflare qaytargan asl fayl. Multipart bo‘lsa JSON dagi Content-Type chegarasi orqali modullarga ajrating. Kodni avval yangi sinov Worker’ida tekshiring. `vplay-api` uchun asosiy manba `worker/`, deploy buyrug‘i `npx wrangler deploy`. `imdb-ratings-import` cronini qayta yoqmang.
* `AUTH_DB` → `shuhart-auth`, `IMDB_DB` → `shuhart-imdb`. Qayta yaratilgan resurslarga yangi ID beriladi. Avval test loyihasiga bog‘lang. Sirlarning qiymatini egasi Dashboard’dan tiklaydi. DNS, akkaunt siyosati va Git integratsiyasi avtorizatsiyasi qo‘lda tekshiriladi.

## D1 yoki foydalanuvchi yozuvlari yo‘qolsa

1. To‘g‘ri vaqt oralig‘ini tanlang. Mavjud D1 uchun Time Travel oynasi va joriy bookmarkni tekshiring. Production ustiga Restore tugmasini bosmang. O‘chgan baza uchun mustaqil arxivdan foydalaning.
2. `shuhart-auth.sqlite` va `shuhart-imdb.sqlite` fayllari hamda mos `.schema.json` hisobotini tekshiring. `worker/migrations` Git nusxasida bor. To‘liq tiklangan sxemaga migratsiyalarni ikkinchi marta qo‘llamang.
3. Yangi, alohida test D1 kerak bo‘lsa, egasi tasdiqlaganidan so‘ng bo‘sh baza yarating. Faqat shu yangi ID ni alohida Wrangler konfiguratsiyasiga kiriting. Lokal SQLite dumpda BEGIN/COMMIT satrlarini olib tashlang, jadvallar bog‘lanishi va katta SQL satrlarini D1 cheklovlari uchun tekshiring. Ishchi bazaning bindingini sinov uchun ishlatmang. Zaxiralash tokeni yozish uchun ishlatilmaydi.
4. Faqat ayrim foydalanuvchilar yo‘qolgan bo‘lsa, yo‘qolgan yozuvlargina solishtiriladi. Yangi yozuvlar ustiga eski to‘liq dump yuklanmaydi. Eski sessiyalarni qayta faollashtirmang. Egasi tasdiqlaganidan keyingina ko‘chirish va bindingni almashtirish mumkin. Eski bazani saqlang.
5. Test muhitida login, katalog va reytinglarni tekshiring. Production uchun alohida tasdiq oling. Brauzer localStorage dagi Watchlist, Watched va ko‘rish tarixi, pCloud video fayllari D1 nusxasiga kirmaydi.
