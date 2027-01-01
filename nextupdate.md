# 3D Chess: Cathedral Mate: sonraki güncellemeler

Bu liste iki kaynağın birleşimidir: v1.5'te hazırlanan özellik önerileri ve modern satranç oyunları üzerine yapılan araştırma (Chess.com, Lichess, Chess Ultra, Battle Chess, indie satranç oyunları, online mimari).

**İşaretler:**
- **+** işaretli maddeler yapıldı. Sondaki parantez hangi sürümde geldiğini söyler.
- İşaretsiz maddeler henüz yapılmadı.
- **~** işaretli maddeler kısmen yapıldı ya da başka bir yolla çözüldü.

Son güncelleme: v2.8.0 (29 Aralık 2026)

---

## 1. Satranç kuralları ve motor

- **+** Geçerken alma (en passant) (v1.6)
- **+** Terfide vezir, kale, fil veya at seçimi (v1.6)
- **+** Üç kez tekrar, 50 hamle kuralı ve yetersiz taş ile beraberlik (v1.1)
- **+** Mat ve pat (v1.0)
- **~** Gerçek rakip motoru: Stockfish yerine kendi motorumuz kullanılıyor (`src/game/chessAI.js`; alfa-beta, Web Worker içinde, 400–2400 Elo, 6 seviye) (v1.1). Stockfish WASM, GPL lisans yükü nedeniyle şimdilik eklenmedi.
- **+** PGN: maç PGN olarak panoya kopyalanabiliyor (v1.7). FEN veya PGN yapıştırıp o pozisyondan bota ya da arkadaşına karşı devam edilir; PGN'e başlangıç FEN'i eklenir (v2.2)
- **+** FEN ile pozisyon yükleme ve paylaşma: maç sonunda "FEN Kopyala" (v2.2)
- **+** Bot kişilikleri: her botun kendi açılış repertuvarı ve saldırganlık ayarı (Kaan Şah Gambiti oynar, Arda Caro-Kann ile savunur, Selin tuzak kurar, Malakar Dragon'a girer). Bot kartında oyun tarzı yazar. (v2.2)
- Motoru modüllere bölmek (kurallar, yapay zekâ, ses, 3D sahne, React HUD). `cathedralMateEngine.js` hâlâ yaklaşık 5.000 satır.

## 2. Analiz ve koçluk

- **+** Maç sonu analizi: iki tarafın isabet yüzdesi ve değerlendirme grafiği (v1.6)
- **+** Hamle sınıfları: En iyi, Mükemmel, İyi, Açılış, Kusurlu (?!), Hata (?), Büyük hata (??) (v1.6)
- **+** Çevrimdışı "Katedral Anlatıcısı": kırılma anını, hataları ve daha iyi hamleyi Türkçe anlatır (v1.6)
- **+** Canlı değerlendirme çubuğu. Ayarlardan açılıp kapatılır. (v1.7)
- **+** İpucu: önerilen taş ve hedef kare tahtada vurgulanıyor (v1.1)
- **+** İpucu için tahta üzerinde süzülen, parlayan turkuaz 3D ok (v2.2)
- **+** `!!` Parlak hamle sınıfı (iyi taş fedası): maç analizinde ve oyun sırasında canlı; tahtada altın/turkuaz rün patlaması, yeni başarım Parlak Zihin (v2.2)
- **+** ECO açılış sözlüğü: oynanan açılışın adı ve kodu üst barda (Lichess CC0 veri seti, 3.864 açılış, sık ailelerin Türkçe adları) (v2.2)
- Gemini ile yapay zekâ anlatıcısı ve koçu: **reddedildi**, çünkü exe'de API anahtarı olmaması kuralını bozar. Yerine çevrimdışı anlatıcı yapıldı.

## 3. Tahta ve kullanım kolaylığı

- **+** Tahta kenarında a–h ve 1–8 koordinatları. Ayarlardan açılıp kapatılır. (v1.6)
- **+** Son hamle vurgusu (v1.6)
- **+** Şahta kalıcı uyarı ve şahın altında kırmızı halka (v1.1)
- **+** Sağ tıkla kare işaretleme, sağ sürükleyerek ok çizme (v1.7)
- **+** Satranç saati: 1+0, 3+2, 10+0 ve süresiz (v1.6)
- **+** Hamle listesi, geri alma, yenen taş ikonları ve malzeme farkı (v1.1)
- **+** Terfi seçim penceresi (v1.6)
- **+** Animasyon hızı: Sinematik, Hızlı ve Anlık seçenekleri (v1.8)
- **+** Premove: rakip düşünürken sıradaki hamleyi sıraya alma (mor kareler); sıra gelince oynanır, oynanamıyorsa iptal olur, sağ tıkla iptal (v2.2)
- **+** Grafik kalitesi ayarı: Yüksek, Orta, Düşük (v1.8)
- **+** İngilizce arayüz: Ayarlar > Dil / Language (v2.4)
- **+** Akıcı görüntü: oyun yavaşlarsa 3D çözünürlük kendiliğinden iner, hızlanınca yükselir; ayarlardan kapatılır (v2.8)

## 4. Oyun modları

- **+** 6 bot, kişilikleri ve sözleriyle (v1.1)
- **+** Aynı ekranda 2 kişi (v1.6)
- **+** Hikâye modu "Dört Diyarın Ustası": Mısır, Viking, Japon ve Maya diyarları, 12 rakip, diyar sonunda tema ödülü (v1.7)
- **+** **Büyücü Düellosu:** her hamle mana verir, taş almak bir mana daha (en fazla 7). Hamleden önce bir büyü: Kraliyet Kalkanı (2), Buz Mührü (3), Diriliş (4). Botlar da büyü kullanır. Büyüyle mat ya da pat yapılamaz, öyle bir büyü bozulur. Bota karşı ve aynı ekranda 2 kişi oynanır, satranç puanını etkilemez. Yeni başarım: Büyü Ustası. (v2.0)
- **+** Online Büyücü Düellosu: oda kurarken seçilir, büyüler hamleyle birlikte gönderilir (v2.3)
- **+** **Katedral Mührü (roguelike sefer):** beyazla 6 botu sırayla yenme yolu; her maçtan önce 3 ründen biri seçilir (Gölge Piyonu, Yedek At, Yedek Fil, Kule Burcu, Donmuş Kule, Sersemlik Büyüsü, Kâhin Gözü, Altın Mühür), rünler birikir. Yenilgi, beraberlik ya da maçtan çıkmak seferi bitirir; sefer maçında geri alma ve "Yeni" kapalıdır (v2.4.1). Yeni başarım: Mühür Kırıcı. (v2.4)
- **+** Savaş Sisi (Fog of War): yalnızca kendi taşlarının gördüğü kareler aydınlık, rakip taşlar sisin içinde gizli (v2.2)
- **+** Atomik satranç: taş alınca 3×3 alan patlar (piyonlar hariç), rakip şahı patlatan kazanır; parçalanma efekti, ışık patlaması ve patlama sesi (v2.2)
- **+** Sunak Hâkimiyeti (King of the Hill): şahı ortadaki dört altın kareye çıkaran kazanır (v2.2)
- **+** Chess960 (Fischer Random): 960 dizilimden biri, rok için şah kendi kalesine tıklanır (v2.2)
- **+** Taktik Zindanı (Puzzle Rush): 3 dakika ve 3 can, her doğru bulmacada zorluk artar; en iyi skor, altın ve Zindan Fatihi başarımı (v2.2)
- **+** Günlük bulmaca ve seri takibi: Lichess CC0 veritabanından seçilmiş 1.326 bulmaca, pazartesi kolaydan pazar ustaya zorluk, günlük seri ve son 7 gün takvimi, altın ödülü, 3 yeni başarım, sınırsız alıştırma bulmacası (v1.9)
- **+** Ölümsüz Maçlar: ünlü bir maçta ustanın hamlesini bul, 3D emanet kazan. İlk maç Opera Maçı (Morphy, 1858), emaneti altın opera dürbünü (v2.8); Ölümsüz Oyun, Her Dem Yeşil, Yüzyılın Oyunu, Viyana Minyatürü ve Şahın Yürüyüşü eklendi (v2.9)
- **+** Hazine Odası: 22 başarım katedralde 3D kupa olarak durur, tek tek gezilir (v2.10)
- **+** Ayna Rakip: son 40 klasik maç arşivlenir, bot oyuncunun açılışlarını ve saldırganlığını bunlardan alır (v2.11)

## 5. Ses ve atmosfer

- **+** Ses efektleri: hamle, taş alma, rok, şah, terfi, kazanma ve kaybetme (v1.1)
- **+** Temalı taş ve tahta setleri: Mısır, Viking, Japon, Maya ve diğer skinler (v1.4)
- **+** Müzik ve her temaya özel ambiyans: dosyasız, çalışırken üretilen müzik (katedral orgu ve çanı, Mısır udu ve defi, Viking boruları ve davulu, Japon kotosu ve flütü, Maya marimbası ve kuşları). Şahta kalp atışı, maç sonunda kısılır. Ayarlardan açılıp kapatılır, ayrı ses düzeyi var. (v1.9)
- **+** Tepkisel katedral: şahta meşaleler kızıla döner, oyun sonunda ışık kısılır ve sis koyulaşır. Ayarlardan kapatılabilir. (v1.8)
- **+** Mekânlar: Katedral, Buz Mabedi (mavi alevler, kar) ve Obsidyen Mahzen (kızıl alevler, uçuşan korlar). Ayarlardan seçilir. (v2.4)
- **+** 3D ses: taş sesleri tahtadaki yerinden (sağ/sol) gelir; mermer sürtünmesi, kılıç çarpışması, gotik çan ve meşale çıtırtısı dosyasız üretilir. Ayarlardan kapatılabilir. (v2.4)
- Sesli hamle komutu ("At f3", "kısa rok"): **ertelendi**. Electron'da tarayıcının konuşma tanıma özelliği çalışmıyor. Çevrimdışı alternatif Vosk, yaklaşık 50 MB model ekler.

## 6. İlerleme ve ödüller

- **+** Altın, Elo puanı ve istatistikler (v1.1)
- **+** Mağaza: skinler ve tema paketleri (v1.1, v1.4)
- **+** Hesap sistemi: e-posta ve şifreyle giriş, bulutta profil (v1.3)
- **+** Bulut okunamadan profilin üzerine yazılmaz; iki cihazda ayrı ayrı kazanılan skin, başarım ve hikâye ilerlemesi birleşir (v2.4.2)
- **+** "Berk Elmalı" mührü ve Hakkında ekranı (v1.5)
- **+** Başarımlar: 14 başarım, altın ödüllü; her birinin bronz, gümüş, altın veya efsane rozeti var. Profilde 3 rozetlik vitrin, ana menüde ve zafer kartında görünür. (v1.8)
- **+** Berk Elmalı mühürlü, paylaşılabilir zafer kartı: PNG kaydet veya panoya kopyala (v1.8)
- **+** Büyücü rütbeleri: Çırak, Kâhin, Şövalye, Katedral Muhafızı, Başbüyücü (puana göre; üst barda, menüde ve profilde) (v2.2)
- **+** Zafer Vitrayları: klasik satrançta kazanılan maçın hamleleri katedralin penceresinde vitraya dönüşür (kenardaki her cam bir hamle, içteki kesikler kilit hamleler, madalyon bitiren taş). Zafer töreni, 24 pencereli Vitray Galerisi, maçı yeniden izleme, PNG kaydetme. Tören ayarlardan kapatılır. (v2.5)
- **+** Kırık Cam: maç analizinden sonra oyuncunun büyük hataları (maç başına en fazla 3) kırık cam olur; o konuma dönüp doğru hamleyi bulunca cam altın dikişle onarılır. Birbirine denk en fazla 3 hamle kabul edilir, motorun emin olmadığı konum sorulmaz. (v2.6)
- **+** Katedral Sineması: maç analizinden sonra maçın dönüm noktaları (en fazla 4 an ve son hamle) sinema kamerası ve düello sahneleriyle film olarak oynar; yazılı ve sesli videosu kaydedilir. (v2.7)
- **+** Günün Seferi: herkese aynı üç rakip, hediye rün ve teklifler; günde bir hak, kopyalanabilir sonuç (v2.9)
- Diğer fikirler: Ordu Kurma, El ve Akıl (iki kişi bir taraf).

## 7. Online

- **+** Oda koduyla online maç (Firebase Realtime Database; eski kırık `/api/rooms` taslağının yerine) (v1.2)
- **+** Online maçta teslim olma (v1.2)
- **+** Bağlantı kopunca 60 saniye bekleme, dönmezse maçın kazanılması (v1.2)
- **+** Online maçta terfi taşının da gönderilmesi (v1.6)
- **~** Uzaktan gelen hamleler istemcide kurallara göre kontrol ediliyor, uymayan hamle uyarı veriyor (v1.2). Sunucu taraflı hakem doğrulaması yok.
- **+** Online satranç saati: oda kurarken 1 dk, 3+2 ya da 10 dk seçilir. Süreler hamlelerin sunucu zamanından hesaplanır, iki oyuncuda aynı görünür; süresi biten kaybeder. (v2.1)
- **+** Online beraberlik teklifi: kabul et / reddet, hamle yapmak teklifi reddetmek sayılır (v2.1)
- **+** Online geri alma isteği: rakip izin verirse son hamle geri alınır (v2.3)
- **+** Tek tıkla rövanş: iki oyuncu da isteyince renkleri değişmiş yeni oda kendiliğinden kurulur, aynı süreyle (v2.1)
- **+** Davet bağlantısı (cathedralmate://join/KOD): tıklayınca oyun açılır ve odaya katılır (v2.3)
- **+** Rastgele rakip bulma: aynı süre ayarını seçen iki oyuncu eşleşir (v2.3). Büyücü Düellosu işaretliyse yalnızca düello arayanlarla eşleşir (v2.4.1)
- **+** Arkadaş listesi: kullanıcı adıyla ekleme, çevrimiçi durumu, tek tıkla maç daveti (hesap gerekir) (v2.3)
- **+** Hazır mesajlar: 10 kalıp mesaj, baloncuk olarak görünür, serbest yazı yok (v2.3)
- **+** Ping ve bağlantı göstergesi (v2.3)
- **+** İzleyici modu: oda koduyla üçüncü kişi maçı canlı izler, oyunculara izleyici sayısı görünür (v2.3)
- **+** Geri alma, izleyicide henüz oynatılmamış hamleler varken onaylansa da izleyicinin tahtası oyuncularla aynı kalır (v2.4.1)
- Bas-konuş sesli sohbet (WebRTC): **bekletiliyor**, güvenilir bağlantı için TURN sunucusu gerekir
- **+** Maç tekrarı: biten bir maçın kodu "İzle / Tekrar" ile girilince maç baştan oynatılır (v2.3)
- Liderlik tablosu, maç arşivi ve dereceli maçlar: **bekletiliyor** (Berk'in kararı, 18 Aralık 2026). Sunucu taraflı doğrulama için Firebase Blaze (ücretli) plan gerekir.
- Hile koruması: sunucu taraflı kural ve zaman doğrulaması. Liderlik tablosundan önce yapılmalı. **Bekletiliyor** (Blaze planı gerekir).
- **+** Online'da sinematik düello sahnesi kapalı, animasyon süreden yemez (v2.3)

## 8. Dağıtım

- **+** API anahtarsız, tek dosya Windows exe (taşınabilir) (v1.0)
- **+** Yeni sürüm bildirimi: GitHub Releases'ten kontrol ediliyor (v1.6)
- Tam otomatik güncelleme: **ertelendi**, çünkü electron-updater taşınabilir exe'yi desteklemiyor
- Kod imzalama: SmartScreen uyarısını kaldırır, ancak ücretli
