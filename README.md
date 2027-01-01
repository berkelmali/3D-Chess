<p align="center"><b>♔ 3D Chess: Cathedral Mate</b><br/><i>3D Satranç: Katedralde Mat · Berk Elmalı imzalı sürüm</i></p>

# 3D Chess: Cathedral Mate – Masaüstü (Windows) Sürümü

**Yapımcı:** Berk Elmalı. Gotik bir katedralde geçen, Berk Elmalı'nın tasarlayıp geliştirdiği 3D satranç oyunu: 6 kademeli kendi satranç motoru, hikâye modu, maç analizi, altın/Elo sistemi, mağaza ve tematik skinler (Mısır, Viking, Japon, Maya), başarımlar, hesap sistemi ve online çok oyunculu.

**İndir:** en son exe [Releases](https://github.com/berkelmali/3D-Chess/releases) sayfasında.

Oyun tamamen çevrimdışı çalışır: API anahtarı, internet bağlantısı veya Node.js kurulumu gerekmez.
Yapay zekâ rakip oyunun kendi kodunda (yerel) çalışır.

## Oyuncular için
Releases sayfasındaki `3DChess-CathedralMate-Portable-<sürüm>.exe` dosyasını çift tıklayın. Kurulum yok.
Windows SmartScreen "Windows bilgisayarınızı korudu" derse: **Ek bilgi → Yine de çalıştır**
(exe dijital olarak imzalı olmadığı için bu uyarı normaldir).

Kısayollar: **F11** tam ekran, **H** arayüzü gizle, **F12** geliştirici konsolu (sorun giderme).

## Oyunda neler var
- Açılış ekranı: Oyna, Mağaza, Profil, Çok Oyunculu, Giriş Yap / Kayıt Ol, Ayarlar, Hakkında, Çıkış.
- 6 bot (400–2400 Elo). Botlar oyunun kendi satranç motoruyla (`src/game/chessAI.js`) arka planda düşünür.
- Şah uyarısı: şah çekildiği sürece ekranda kalır; şah çekilen şahın altı kırmızı yanıp söner.
- Tam satranç kuralları: geçerken alma (en passant), terfide vezir/kale/fil/at seçimi, mat, pat, üç kez tekrar, 50 hamle kuralı ve yetersiz taş ile beraberlik.
- v1.6: satranç saati (1 dk, 3+2, 10 dk), aynı ekranda 2 kişi, tahta koordinatları ve son hamle vurgusu, yeni sürüm bildirimi.
- v1.6: maç sonu analizi (isabet yüzdesi, hamle sınıfları, değerlendirme grafiği ve çevrimdışı Türkçe anlatıcı). İnternet veya API anahtarı gerekmez.
- v1.7: Hikâye modu "Dört Diyarın Ustası" (Mısır, Viking, Japon, Maya; 12 rakip, diyar sonunda tema ödülü), canlı değerlendirme çubuğu, sağ tıkla ok çizme ve kare işaretleme, PGN kopyalama.
- v1.8–v2.1: animasyon hızı, grafik kalitesi, tepkisel katedral, başarımlar ve rozetler, zafer kartı, müzik, günün bulmacası, Büyücü Düellosu, online saat, beraberlik teklifi ve rövanş.
- v2.2: Chess960, Sunak Hâkimiyeti (King of the Hill), Atomik ve Savaş Sisi modları; FEN/PGN'den başlama ve FEN kopyalama; açılış adları; ön hamle; 3D ipucu oku; parlak (!!) hamle; rütbeler; bot kişilikleri; Taktik Zindanı.
- v2.3: rastgele eşleşme, arkadaş listesi ve davetler, davet bağlantısı (`cathedralmate://join/KOD`), izleyici modu ve maç tekrarı, hazır mesajlar, ping göstergesi, online geri alma isteği, online Büyücü Düellosu.
- v2.4: Katedral Mührü sefer modu (rünlerle 6 maç), Buz Mabedi ve Obsidyen Mahzen mekânları, 3D ses, İngilizce arayüz.
- v2.5: Zafer Vitrayları. Klasik satrançta kazanılan her maç, hamlelerinden üretilen bir vitray olarak katedralin penceresine takılır; Vitray Galerisi'nde 24 pencere gezilir, maç yeniden izlenir, vitray PNG olarak kaydedilir.
- v2.6: Kırık Cam. Maç analizinde bulunan büyük hataların kırık cam olur; aynı konumda doğru hamleyi bulunca cam onarılır.
- v2.7: Katedral Sineması. Maç analizinden sonra maçın dönüm noktalarını sinema kamerasıyla izle, videosunu kaydet.
- v2.8: Akıcı görüntü. Oyun yavaşlarsa 3D görüntünün çözünürlüğü kendiliğinden iner; katkısı olmayan ışıklar da artık hesaplanmaz. İki ekran kartlı bilgisayarlarda güçlü olan kullanılır. Ölümsüz Maçlar: altı ünlü maçta ustanın hamlelerini bul, her maçın 3D emanetini kazan. Günün Seferi: herkese aynı 3 maç, günde bir hak.
- v2.10: Hazine Odası. 22 başarımın her biri katedralin kuzeyinde bir 3D kupadır; açılmamışlar ham taş durur, başarım açılınca metale döner.
- v2.11: Ayna Rakip. En az beş klasik maçtan sonra açılan bu bot, senin açılışlarını ve tarzını kullanır; gücü puanına en yakın botunki kadardır.
- Hamle listesi (satranç notasyonu), alınan taşlar ve malzeme farkı, İpucu, Geri Al, Teslim Ol.
- Altın ve puan (Elo): maç kazanınca altın gelir, ilk galibiyette ×2. İpucu / geri al kullanılırsa ödül yarıya iner.
- Mağaza: 11 taş seti, 10 tahta, 4 tema paketi (Mısır, Viking, Japon, Maya). Misafirde ilerleme bilgisayarda, hesapta bulutta saklanır.

## Geliştiriciler için
Gereken: Node.js 20+

    npm install
    npm start          # oyunu masaüstü penceresinde çalıştırır
    npm run dist:win   # Windows için release/ klasörüne exe üretir
    npm run dev        # tarayıcıda geliştirme sunucusu (http://localhost:3000)
    npm test

Windows'ta `npm run dist:win` hem kurulum (Setup) hem taşınabilir (Portable) exe üretir.
Linux/macOS'ta Setup hedefi için Wine gerekir; yalnızca taşınabilir sürüm için:
`npx vite build --base=./ && npx electron-builder --win portable --x64`

Yapı: `src/` oyun kodu (React + Three.js), `public/assets/glb/` 3D modeller,
`electron/main.cjs` masaüstü penceresi ve dosyaların yerel olarak sunulması.

## Online çok oyunculu (Firebase)
Ana menü > Çok Oyunculu: bir oyuncu "Oda Kur" ile 5 karakterlik kod alır, diğeri "Odaya Katıl" ile kodu yazar.
Firebase ücretsiz (Spark) plan yeterli. Bir kerelik kurulum (Firebase konsolu, proje `wizardgame-5a531`):
1. Build > Realtime Database > Create database (konum: europe-west1). Adres `src/game/online.ts` içindeki `databaseURL` ile aynı olmalı.
2. Realtime Database > Rules sekmesine `database.rules.json` içeriğini yapıştır, Publish.
3. Build > Authentication > Get started > Sign-in method > Anonymous > Enable.

## Hesaplar (v1.3)
- Açılışta Giriş / Kayıt ekranı gelir. "Misafir olarak oyna" ile hesapsız da oynanır (ilerleme yalnızca o bilgisayarda kalır).
- Kayıt: benzersiz kullanıcı adı (3-18 karakter), e-posta, en az 8 karakterli harf+rakam içeren şifre. Doğrulama e-postası gönderilir.
- Hesaplı oyuncunun altın, puan, skin ve istatistikleri Firebase'de `users/{uid}/profile` altında saklanır, her bilgisayarda aynı hesapla devam edilir.
- Hesap ekranı: kullanıcı adı değiştirme, şifre değiştirme, şifre sıfırlama e-postası, doğrulama e-postası, çıkış.
- Firebase konsolunda Authentication > Sign-in method altında **Email/Password** ve **Anonymous** açık olmalı; `database.rules.json` Realtime Database > Rules sekmesine yapıştırılıp yayınlanmalı.

## Yapımcı ve haklar
© 2026 Berk Elmalı. Tüm hakları saklıdır.
Kullanılan açık kaynak kütüphaneler: Three.js, React, Electron, Firebase JS SDK (kendi lisanslarıyla).
