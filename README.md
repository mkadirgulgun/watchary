# Watchary

Expo SDK 58, React Native, TypeScript ve Supabase ile çalışan film ve dizi günlüğü. Misafir modunda kayıtlar cihazda tutulur.

## Kurulum

Node.js 24 ve npm kullanın. Proje klasöründe `npm ci` çalıştırın. `.env.example` dosyasını `.env` adıyla kopyalayıp kendi değerlerinizi girin. Mevcut bir `.env` varsa koruyun.

| Değişken | Kullanım |
| --- | --- |
| EXPO_PUBLIC_TMDB_TOKEN | Katalog, arama, takvim ve öneriler için TMDB okuma belirteci |
| EXPO_PUBLIC_SUPABASE_URL | Hesap ve sosyal özellikler için proje adresi |
| EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Supabase istemci anahtarı |
| EXPO_PUBLIC_OMDB_KEY | İsteğe bağlı IMDb, Rotten Tomatoes ve Metacritic puanları |

EXPO_PUBLIC değerleri uygulamaya gömülür. Yönetici veya service_role anahtarı kullanmayın.

## Veritabanı yükseltmesi

1. Mevcut kurulumda veritabanı yedeğini alın. Önce ayrı bir test projesinde doğrulayın.
2. Yeni bir veritabanı için Supabase SQL Editor'da `supabase/schema-all.sql` çalıştırın. İlk üç aşamanın kurulu olduğu projelerde bu adımı atlayın.
3. Her iki durumda da `supabase/schema-4.sql` dosyasını çalıştırın. Bu dosya değişen kayıtları yazan işlevi, hesap silmeyi, gizlilik politikalarını, engelleme, şikâyet, ortak liste ve oy tablolarını içerir. Şema güncellenene kadar uygulama kütüphaneyi sürüm denetimiyle kaydedebilir. Yeni sunucu işlevleri güncelleme gerektirir.
4. Şifre yenilemek için giriş ekranında **Şifremi unuttum** seçeneğini kullanın. Supabase’in varsayılan e-postasındaki **Reset password** bağlantısını açmadan kopyalayın. Uygulamaya yapıştırıp yeni şifrenizi girin. Özel şablonunuz `{{ .Token }}` gönderiyorsa sayısal kod da kabul edilir. [E-posta şablonları](https://supabase.com/docs/guides/auth/auth-email-templates)
5. İki test hesabıyla karşılıklı takip açın. Ortak listeye bir film ekleyin ve iki hesaptan oy verin. Gizli profil veya engelleme açıkken karşı tarafın listeyi ve profili göremediğini kontrol edin. Şikâyetler yalnızca yetkili yönetimin inceleyebileceği reports tablosuna kaydedilir.

## Çalıştırma

- Web için `npm run web` çalıştırın.
- Telefon için yeni bildirim ve paylaşım modüllerini içeren bir geliştirme derlemesi kullanın. Proje bulut derlemeleri için EAS kullanır.
- Test için `npm test`, tip kontrolü için `npm run typecheck`, statik analiz için `npm run lint` çalıştırın. Web yayını öncesinde üç kontrol de yapılır.
- GitHub Pages yayını için gerekli ortam değerlerini depo sırlarına ekleyin. master veya main dalına gönderim web yayınını tetikler.

## Kullanım

- Keşfet ekranındaki **Bu akşam ne izlesem?** bölümünde Türkiye'deki platformları seçin. Ruh hâli veya tür seçebilir, süreyi ve en düşük puanı sınırlayabilirsiniz. Öneriler geçmiş puanlarınızı ve favori türlerinizi kullanır.
- **Listem → Dizilerim** ekranında durumları süzün. Dizi sayfasındaki **Tekrar izliyorum** seçeneği önceki turu geçmişe alıp yeni bir tur açar. Ara verilen ve bırakılan diziler sıradan ve takvimden çıkar.
- **Ayarlar** ekranından spoiler korumasını, bildirimleri ve hesap tercihlerini yönetin. Telefon bildirimleri için bu cihazda izin verin. Takvimdeki zil, yayın gününün seçilen yerel saatine bir hatırlatma ekler. İlk 48 gelecek hatırlatma planlanır. Web sürümü uygulama içi listeyi gösterir.
- Platform, oyuncu ve sezon değişimleri uygulama açıkken kontrol edilir. İlk kontrol karşılaştırma için başlangıç kaydı oluşturur. Bu kontroller arka planda çalışan bir sunucuya bağlı değildir.
- Karşılıklı takip ettiğiniz kişinin profilinden ortak listeye öneri ekleyin ve oy verin. Uyum oranı diğer kişinin son 50 görünür incelemesindeki ortak yapım puanlarının ortalama farkına dayanır. Bölüm puanları bu orana girmez.
- Film sayfasından dört adede kadar filmi profilinize sabitleyin. **Profil → Watchary Wrapped** altında ay veya yıl seçin, hedef belirleyin, oyuncu ve yönetmenleri hesaplayın ve kartınızı paylaşın. Kadro sorguları isteğe bağlıdır. Süresi eksik geçmiş kayıtlarda film için 110, bölüm için 45 dakika tahmin edilir.
- **Ayarlar → Dışa aktar** altında JSON kütüphane kopyası veya CSV geçmişi oluşturun. Bu dosyalar kişisel bilgilerinizi içerebilir. İçe aktarma Letterboxd CSV biçimleri içindir.

## Eşitleme davranışı

İlk girişte misafir kayıtları için birleştirme seçeneği sunulur. Hesap profili korunur. Misafir incelemeleri kişisel kalır. Son eşitlenen sürüm ile cihaz ve sunucu kayıtları karşılaştırılır. Farklı alanlardaki düzenlemeler birleştirilir. Aynı alan eşzamanlı değişirse yerel düzenleme önceliklidir. Başarısız yazma yeniden denenir ve bekleyen kayıtlar varken çıkış tamamlanmaz.

Eski sürümlerde tutulmayan bölüm süreleri ve geçmiş izleme tarihleri geriye dönük olarak kesinleştirilemez.
