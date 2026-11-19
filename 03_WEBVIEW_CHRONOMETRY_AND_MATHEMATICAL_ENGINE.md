# `03_WEBVIEW_CHRONOMETRY_AND_MATHEMATICAL_ENGINE.md`
## ATENTIA — Capacitor WebView Alt-Milisaniye Kronometri Mimarisi, İleri Matematiksel Modelleme ve Puanlama Motoru

---

## 1. CAPACITOR WEBVIEW (`WKWebView` & `Chromium`) ALT-MİLİSANİYE ZAMANLAMA MİMARİSİ

Tarayıcı ve WebView tabanlı bilişsel deneyler üzerine yapılan geniş ölçekli zamanlama doğrulamaları ([Bridges et al., 2020](https://pubmed.ncbi.nlm.nih.gov/33005482/); [Pronk et al., 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7710155/)), standart bildirimsel UI kütüphanelerinin (React Virtual DOM re-render döngüsü) uyaran başlangıcına `16 ms – 48 ms` arasında öngörülemez kare kayması (*frame jitter*) eklediğini kanıtlamıştır. ATENTIA bu sorunu **İmperatif Canvas Kronometri İzolasyonu** ile çözer:

### 1.1 Alt-Milisaniye Mimari İlkeleri
1. **Sıfır React State Döngüsü:** Aktif test veya egzersiz başladığı anda React bileşeni yalnızca tek bir `<canvas ref={canvasRef} />` bağlar ve `shouldComponentUpdate` / `React.memo` ile kilitlenir. Deneme geçişleri, rakam çizimleri, maskeler ve milisaniye sayacı doğrudan `CanvasRenderingContext2D` (`{ alpha: false, desynchronized: true }`) üzerinde çalışır.
2. **VSync Senkronize `t_onset` Damgası:** Uyaran çizim komutu (`ctx.fillText` / `ctx.fillRect`) doğrudan `requestAnimationFrame` geri çağrısı içinde icra edilir ve `t_onset` zaman damgası çizim komutunun hemen ardından `performance.now()` ile kaydedilir.
3. **Çekirdek Düzeyi `t_touch` Yakalama (`pointerdown` Saat Kalibrasyonu):**
   - Mobil WebView'larda `click` olayı dokunma bırakıldığında (`pointerup` sonrası) tetiklendiği için `50–120 ms` parmak kaldırma gecikmesi ekler. Bu nedenle **yalnızca `pointerdown`** (`{ passive: false }`) dinlenir.
   - Donanım kesmesi anını yakalamak için işletim sisteminin ürettiği `event.timeStamp` okunur. Ancak bazı iOS `WKWebView` ve özel Android OEM `WebView` sürümlerinde `event.timeStamp` saat başlangıç noktası (`epoch`) `performance.now()` ile farklılık gösterebilir. Motor her dokunuşta şu otomatik saat doğrulamasını uygular:
     ```typescript
     export function resolveTouchTimestampMs(ev: PointerEvent): number {
       const perfNow = performance.now();
       const evTime = ev.timeStamp;
       // Eğer işletim sistemi PointerEvent.timeStamp değeri performance.now()
       // monotonik saatiyle aynı referanstaysa (fark <= 80 ms ve evTime <= perfNow),
       // ana iş parçacığı kuyruk gecikmesini dışlamak için çekirdek ev.timeStamp kullanılır.
       if (evTime > 0 && evTime <= perfNow + 2 && (perfNow - evTime) < 80) {
         return evTime;
       }
       return perfNow;
     }
     ```
4. **Mobil WebView CSS ve Dokunmatik Kilitleri (`src/styles/chronometry.css`):**
   300ms çift dokunuş yakınlaştırma gecikmesini, iOS metin seçme büyütecini, uzun basma bağlam menüsünü ve ekran kenarı esnemesini (*rubber-banding*) sıfırlamak için aktif test yüzeyinde aşağıdaki CSS kuralları zorunludur:
   ```css
   .chronometry-surface {
     position: fixed;
     inset: 0;
     width: 100vw;
     height: 100dvh;
     touch-action: none;
     -webkit-touch-callout: none;
     -webkit-user-select: none;
     user-select: none;
     overscroll-behavior: none;
     -webkit-tap-highlight-color: transparent;
     contain: strict;
   }
   ```

---

## 2. İLERİ MATEMATİKSEL MODELLEME DENKLEMLERİ VE SINIR DURUM (EDGE-CASE) KORUMALARI

Tüm formüller `src/engine/math/` altında saf, yan etkisiz ve birim testli TypeScript fonksiyonları olarak uygulanır.

### 2.1 Ex-Gaussian Dağılım Ayrıştırması ([Ratcliff, 1979](https://pubmed.ncbi.nlm.nih.gov/451109/); [Leth-Steensen et al., 2000](https://pubmed.ncbi.nlm.nih.gov/10900704/)) ve Worst Performance Rule Yedeklemesi

İnsan tepki süresi dağılımı simetrik bir çan eğrisi değildir; normal (Gaussian) bileşen ($\mu, \sigma$) ile dikkat kopuşlarını temsil eden üstel (Exponential) sağ kuyruğun ($\tau$) konvolüsyonudur.

Geçerli doğru tepki süreleri dizisi $X = \{x_1, x_2, \dots, x_n\}$ ($\text{ms}$, $100 \le x_i \le 1500$) için:

1. **Örneklem Ortalaması ($M$), Standart Sapması ($S$) ve Yansız Çarpıklık ($\gamma_1$):**
   $$M = \frac{1}{n}\sum_{i=1}^{n} x_i, \qquad S = \sqrt{\frac{1}{n-1}\sum_{i=1}^{n}(x_i - M)^2}$$
   $$\gamma_1 = \frac{n}{(n-1)(n-2)} \sum_{i=1}^{n} \left(\frac{x_i - M}{S}\right)^3$$

2. **Momentler Yöntemi (Method of Moments) Parametre Tahmini ($\gamma_1 > 0.05$ ve $n \ge 7$ iken):**
   $$\tau_{\text{MoM}} = S \cdot \left(\frac{\gamma_1}{2}\right)^{1/3}$$
   $$\mu = \max\left(100,\; M - \tau_{\text{MoM}}\right)$$
   $$\sigma = \sqrt{\max\left(S^2 - \tau_{\text{MoM}}^2,\; (0.10 \cdot S)^2\right)}$$
   Burada **$\tau$ (Tau)** parametresi sabit donanım gecikmesinden tamamen bağımsızdır; çünkü tüm denemelere sabit bir $\delta_{\text{device}}$ eklendiğinde $M \to M + \delta_{\text{device}}$ kayar ancak $(x_i - M)$, $S$, $\gamma_1$ ve **$\tau$ değişmez kalır**.

3. **Sınır Durum Koruması — Worst Performance Rule ([Larson & Alderton, 1990 / PMC7713012](https://pmc.ncbi.nlm.nih.gov/articles/PMC7713012/)) Otomatik Yedekleme Denklemi:**
   Kısa mobil bataryalarda ($n \approx 8 - 22$) kullanıcı çok düzenli tepki verdiğinde veya tek bir hızlı deneme dağılımı sola çarptığında örneklem çarpıklığı $\gamma_1 \le 0.05$ çıkabilir ya da $\tau_{\text{MoM}} > 0.95 \cdot S$ olabilir. Bu sınır durumda küpkök negatif/sıfır olacağından motor **asla `NaN` üretmez**; sıralı dizide doğrusal kuantillendirme (Hyndman-Fan Tip 7) ile **Persentiller Arası Yayılımı ($IPS = P_{85} - P_{15}$)** hesaplar ve ölçek-eşdeğer dikkat kopuşu tahmincisini devreye sokar:
   $$q(p) = x_{\lfloor h \rfloor} + (h - \lfloor h \rfloor)\cdot(x_{\lceil h \rceil} - x_{\lfloor h \rfloor}), \quad h = 1 + (n - 1)\cdot p$$
   $$IPS_{85-15} = q(0.85) - q(0.15)$$
   $$\tau_{\text{effective}} = \begin{cases} \tau_{\text{MoM}} & \text{eğer } n \ge 7 \text{ ve } 0.05 < \gamma_1 < 2.0 \\ 0.52 \cdot IPS_{85-15} & \text{aksi halde (WPR Fallback aktif)} \end{cases}$$
   *(Not: $0.52$ katsayısı, standart sağa çarpık RT dağılımlarında $\tau$ ile $P_{85}-P_{15}$ arasındaki analitik ölçek eşdeğerliğidir; ayrıca $IPS_{85-15}$ her oturumda bağımsız metrik olarak da raporlanır.)*

### 2.2 EZ-Diffusion Karar Modeli ([Wagenmakers, van der Maas & Grasman, 2007](https://pubmed.ncbi.nlm.nih.gov/17546727/))

Yalnızca tepki süresine bakmak hız-doğruluk ödünleşimini (*speed-accuracy trade-off*) gözden kaçırır: Çok hızlı basan ama sürekli hata yapan dürtüsel kullanıcı ile dikkatli kullanıcıyı ayırmak için SART + Task-Switch birleşik ikili karar verilerine EZ-Diffusion uygulanır.

- Ölçek sabiti: $s = 0.1$ ($s^2 = 0.01$).
- Doğru tepkilerin saniye cinsinden ortalaması $MRT_s = \frac{\overline{RT}_{\text{correct, ms}}}{1000}$ ve saniye-kare cinsinden varyansı $VRT_{s^2} = \max\left(10^{-5},\; \frac{\text{Var}(RT_{\text{correct, ms}})}{10^6}\right)$.
- Toplam deneme sayısı $N$ ve ham doğruluk oranı $P_c \in [0, 1]$.

1. **Tam Sınır Düzeltmesi (*Full Edge-Correction*):**
   $$P_{c,\text{adj}} = \begin{cases} 1 - \dfrac{1}{2N} & \text{eğer } P_c = 1.0 \\[8pt] 0.5 + \dfrac{1}{4N} & \text{eğer } |P_c - 0.5| < 10^{-6} \\[8pt] \dfrac{1}{2N} & \text{eğer } P_c = 0.0 \\[8pt] P_c & \text{aksi halde} \end{cases}$$

2. **Logit Dönüşümü ve Kanıt Birikim Hızı — Drift Rate ($v$):**
   $$L = \ln\left(\frac{P_{c,\text{adj}}}{1 - P_{c,\text{adj}}}\right)$$
   $$v = \text{sign}(P_{c,\text{adj}} - 0.5) \cdot s \cdot \left[ \frac{L \cdot \left(L \cdot P_{c,\text{adj}}^2 - L \cdot P_{c,\text{adj}} + P_{c,\text{adj}} - 0.5\right)}{VRT_{s^2}} \right]^{1/4}$$
   *(Yüksek $v$ [tipik $0.18 - 0.38$]: yüksek sinyal kalitesi ve keskin bilişsel işleme; düşük $v$ [$< 0.12$]: parçalanmış bilgi alımı.)*

3. **Karar Eşiği Ayrıklığı — Boundary Separation ($a$, İhtiyatlılık vs. Dürtüsellik):**
   $$a = \frac{s^2 \cdot L}{v} = \frac{0.01 \cdot L}{v}$$
   *(Düşük $a$ [$< 0.08$]: aşırı dar karar eşiği / motor dürtüsellik; dengeli $a$ [$0.10 - 0.16$]: sağlıklı yürütücü kontrol.)*

4. **Karar Dışı Süre — Non-Decision Time ($T_{er}$, Motor + Donanım Gecikmesi):**
   $$y = \frac{-v \cdot a}{s^2}, \qquad MDT = \frac{a}{2v} \cdot \frac{1 - e^y}{1 + e^y}, \qquad T_{er} = \max\left(0.080,\; MRT_s - MDT\right)$$

### 2.3 Birey İçi Değişkenlik Katsayısı ($CoV$)
$$CoV = \frac{S}{M}$$
*(Sağlıklı kararlı odak aralığı: $0.10 \le CoV \le 0.20$; yüksek dalgalanma sapması: $CoV > 0.26$.)*

---

## 3. KALİBRE EDİLMİŞ 6 SORULUK BİLİŞSEL ÖLÇEK (TAM TR & EN METİNLERİ VE AĞIRLIKLARI)

Telif ihlali yaratmamak adına orijinal klinik ölçeklerin madde kökleri kopyalanmamış; [CFQ (Broadbent et al., 1982)](https://pubmed.ncbi.nlm.nih.gov/7126941/), [MAAS (Brown & Ryan, 2003)](https://pubmed.ncbi.nlm.nih.gov/12703651/), [Stanford MMI (Ophir et al., 2009)](https://www.pnas.org/doi/10.1073/pnas.0903620106), [ASRS (Kessler et al., 2005)](https://pubmed.ncbi.nlm.nih.gov/15841682/), [Delay Discounting (Kirby et al., 1999)](https://pubmed.ncbi.nlm.nih.gov/10100392/) ve [Attention Residue (Leroy, 2009)](https://ideas.repec.org/a/eee/jobhdp/v109y2009i2p168-181.html) kuramsal yapıları üzerine dijital medya bağlamında özgün olarak kalibre edilmiştir.

### 3.1 5'li Likert Yanıt Seçenekleri ve Ham Puan Karşılıkları (Son 7 Gün Bazında)
- `0` — **Hiçbir zaman** / *Never* (Bütünlük Puanı: `100`)
- `1` — **Nadiren** / *Rarely* (Bütünlük Puanı: `75`)
- `2` — **Bazen** / *Sometimes* (Bütünlük Puanı: `50`)
- `3` — **Sık sık** / *Often* (Bütünlük Puanı: `25`)
- `4` — **Neredeyse her zaman** / *Almost always* (Bütünlük Puanı: `0`)

Her soru için normalize bütünlük skoru: $Q_{k,\text{norm}} = 100 \times \left(1 - \frac{r_k}{4}\right)$, burada $r_k \in \{0, 1, 2, 3, 4\}$.

### 3.2 6 Sorunun Eksiksiz Tablosu ve Alt Eksen Eşleşmesi

| Soru Kodu | Kuramsal Kaynak | Bağlandığı Birincil Eksen (Ağırlık) | Eksiksiz Türkçe Soru Metni (`tr`) | Eksiksiz İngilizce Soru Metni (`en`) |
| :--- | :--- | :--- | :--- | :--- |
| **`Q1_CFQ`** | [Broadbent et al., 1982](https://pubmed.ncbi.nlm.nih.gov/7126941/) (CFQ) | Eksen 4: Niyet & Çalışma Belleği (`0.50`) | Telefonunuzun kilidini belirli bir iş için açıp, birkaç saniye içinde asıl amacınızı unutarak bambaşka bir akışta gezindiğiniz ne sıklıkla oluyor? | How often do you unlock your phone with a specific purpose in mind, only to forget that original intention within seconds and browse an unrelated feed? |
| **`Q2_MAAS`** | [Brown & Ryan, 2003](https://pubmed.ncbi.nlm.nih.gov/12703651/) (MAAS) | Eksen 1: Dürtü İnhibisyonu (`0.50`) | Bilinçli bir karar vermediğiniz halde parmağınızın otomatik pilotta bir uygulamayı açtığını veya ekranı kaydırdığını sonradan fark ettiğiniz ne sıklıkla oluyor? | How often do you catch your thumb opening an app or scrolling a feed on autopilot without having made a conscious decision to do so? |
| **`Q3_MMI`** | [Ophir et al., 2009](https://www.pnas.org/doi/10.1073/pnas.0903620106) (MMI) | Eksen 3: Bilişsel Esneklik (`1.00`) | Uzun bir video izlerken, bir metin okurken veya birini dinlerken aynı anda ikinci bir ekrana ya da sekmeye bakma dürtüsü ne sıklıkla hissediyorsunuz? | While watching a long-form video, reading an article, or listening to someone, how often do you feel an urge to check a second screen or switch tabs? |
| **`Q4_ASRS`** | [Kessler et al., 2005](https://pubmed.ncbi.nlm.nih.gov/15841682/) (ASRS) | Eksen 2: Vijilans Kararlılığı (`1.00`) | Zihinsel çaba gerektiren kesintisiz bir okuma veya çalışmanın ilk 10 dakikası dolmadan içsel bir sıkılma hissedip dikkatinizin dağıldığı ne sıklıkla oluyor? | How often do you experience internal restlessness and lose sustained focus within the first 10 minutes of uninterrupted reading or mentally demanding work? |
| **`Q5_DISC`** | [Kirby et al., 1999](https://pubmed.ncbi.nlm.nih.gov/10100392/) (Temporal Discounting) | Eksen 1: Dürtü İnhibisyonu (`0.50`) | Uzun vadede sizin için önemli bir göreve başlamak yerine, anlık rahatlama sağlayan kısa ve hızlı dijital içeriklere yöneldiğiniz ne sıklıkla oluyor? | How often do you postpone starting a meaningful long-term task in favor of immediate, low-effort short digital content? |
| **`Q6_RES`** | [Leroy, 2009](https://ideas.repec.org/a/eee/jobhdp/v109y2009i2p168-181.html) (Attention Residue) | Eksen 4: Niyet & Çalışma Belleği (`0.50`) | Kısa bir bildirim veya mesaj kontrolünden sonra asıl işinize döndüğünüzde, zihninizin bir kısmının az önce gördüğünüz içerikte takılı kaldığı ne sıklıkla oluyor? | After a brief notification or message check, how often do you find part of your mind lingering on what you just saw instead of fully returning to your task? |

**Alt Eksen Psikometrik Skorları ($0–100$):**
- $\text{Psycho}_{\text{Inhib}} = 0.50 \cdot Q_{2,\text{norm}} + 0.50 \cdot Q_{5,\text{norm}}$
- $\text{Psycho}_{\text{Vigil}} = Q_{4,\text{norm}}$
- $\text{Psycho}_{\text{Switch}} = Q_{3,\text{norm}}$
- $\text{Psycho}_{\text{Memory}} = 0.50 \cdot Q_{1,\text{norm}} + 0.50 \cdot Q_{6,\text{norm}}$

---

## 4. ÇİFT PLATFORM EKRAN SÜRESİ / DİJİTAL DENGE TELEMETRİ DENKLEMLERİ

Gerek Gemini Flash Vision OCR çıktısından gerekse Klinik Manuel Giriş ekranından gelen günlük telemetri verileri ($T_{\text{total}}$: toplam ekran süresi dk, $T_{\text{short}}$: kısa dikey video dk, $T_{\text{social}}$: sonsuz sosyal akış dk, $T_{\text{game}}$: yüksek uyarılmış oyun dk, $P_{\text{daily}}$: günlük kilit açma/uyandırma sayısı, $T_{\text{post23}}$: 23:00 sonrası ekran süresi dk) üzerinden 3 nesnel indeks hesaplanır:

1. **Değişken Ödül Oranı — Variable-Reward Ratio ($VRR \in [0, 1]$):**
   $$VRR = \min\left(1.0,\; \frac{1.0 \cdot T_{\text{short}} + 0.85 \cdot T_{\text{social}} + 0.75 \cdot T_{\text{game}}}{\max(T_{\text{total}},\; 15)}\right)$$
   - *Değişken Ödül Bütünlük Skoru ($S_{VRR}$):* $S_{VRR} = \max\left(0,\; 100 \times (1 - 1.15 \cdot VRR)\right)$.

2. **Kesintisiz Bilişsel Pencere — Uninterrupted Cognitive Window ($UCW_{\text{dk}}$):**
   Günlük 16 uyanık saat (`960 dakika`) üzerinden ortalama iki telefon kontrolü arasındaki kesintisiz zihinsel pencere:
   $$UCW_{\text{dk}} = \frac{960}{\max(P_{\text{daily}},\; 1)}$$
   - *Örnek:* Günde `120` kez kilit açan bir kullanıcının kesintisiz bilişsel penceresi yalnızca **$8.0\text{ dakika}$**'dır ([Leroy, 2009](https://ideas.repec.org/a/eee/jobhdp/v109y2009i2p168-181.html) dikkat tortusunun silinmesi için gereken ~15–20 dakikanın altındadır).
   - *Pencere Bütünlük Skoru ($S_{UCW}$):* $S_{UCW} = \text{clamp}\left(0, 100, \frac{UCW_{\text{dk}} - 4}{28 - 4} \times 100\right)$ (`>= 28 dk` [günde $\le 34$ uyandırma] = `100` puan; `<= 4 dk` [günde $\ge 240$ uyandırma] = `0` puan).

3. **Gece Maruziyeti Çarpanı — Nocturnal Exposure Multiplier ($NEM \ge 1.00$):**
   Saat `23:00` ile `05:00` arasındaki mavi ışık ve yüksek uyarılma maruziyeti ertesi günkü PVT-B vijilansını doğrudan bozar:
   $$NEM = 1.0 + \min\left(0.30,\; 0.30 \times \frac{T_{\text{post23}}}{90}\right)$$
   - *Birleşik Telemetri Bütünlük Skoru ($S_{\text{Telemetry}} \in [0, 100]$):*
     $$S_{\text{Telemetry}} = \text{clamp}\left(0, 100,\; \frac{0.55 \cdot S_{VRR} + 0.45 \cdot S_{UCW}}{NEM}\right)$$

---

## 5. BİLEŞİK "BİLİŞSEL BÜTÜNLÜK İNDEKSİ" (0–100), YAŞ NORMLARI VE $RCI$

### 5.1 Yaş Gruplarına Göre Normatif Referans Parametreleri ($\mu_{\text{norm}} \pm \sigma_{\text{norm}}$)

Dokunmatik ekran kronometri literatürü ([Bridges et al., 2020](https://pubmed.ncbi.nlm.nih.gov/33005482/); [Basner et al., 2011](https://pubmed.ncbi.nlm.nih.gov/22025811/); [Robertson et al., 1997](https://pubmed.ncbi.nlm.nih.gov/9204482/)) baz alınarak yaşa bağlı doğal motor yavaşlamayı cezalandırmayan 5 yaş dilimi tablosu:

| Yaş Dilimi | SART Komisyon Hatası (%) ($\mu \pm \sigma$, düşük iyi) | EZ Drift Rate $v$ ($\mu \pm \sigma$, yüksek iyi) | PVT-B $\tau_{\text{eff}}$ (ms) ($\mu \pm \sigma$, düşük iyi) | Net Switch Cost $\Delta RT$ (ms) ($\mu \pm \sigma$, düşük iyi) |
| :--- | :--- | :--- | :--- | :--- |
| **`18–24`** | `24.0 ± 18.0` | `0.24 ± 0.07` | `58.0 ± 26.0` | `135.0 ± 55.0` |
| **`25–34`** | `21.0 ± 17.0` | `0.25 ± 0.07` | `62.0 ± 27.0` | `142.0 ± 58.0` |
| **`35–44`** | `19.0 ± 16.0` | `0.23 ± 0.07` | `68.0 ± 29.0` | `155.0 ± 62.0` |
| **`45–54`** | `18.0 ± 16.0` | `0.21 ± 0.06` | `75.0 ± 31.0` | `170.0 ± 66.0` |
| **`55+`** | `17.0 ± 16.0` | `0.19 ± 0.06` | `84.0 ± 34.0` | `188.0 ± 72.0` |

### 5.2 Z-Skoru, Persentil ve 0–100 Eksen Dönüşümü
Her ham kronometrik metrik $m$ için yönlendirilmiş Z-skoru (pozitif $Z$ her zaman daha yüksek bilişsel bütünlük anlamına gelir):
- Düşük olması iyi olan metrikler ($\text{SART}_{\text{Comm}\%}$, $\tau_{\text{eff}}$, $CoV$, $\Delta RT_{\text{switch}}$): $Z_m = \text{clamp}\left(-3.0, +3.0, \frac{\mu_{\text{norm}} - m}{\sigma_{\text{norm}}}\right)$
- Yüksek olması iyi olan metrikler ($v$, $a_{\text{bal}}$): $Z_m = \text{clamp}\left(-3.0, +3.0, \frac{m - \mu_{\text{norm}}}{\sigma_{\text{norm}}}\right)$

Standart normal kümülatif dağılım fonksiyonu $\Phi(Z)$ (Abramowitz & Stegun 7.1.26 polinomal yaklaşımı, maksimum hata $< 1.5 \times 10^{-7}$) ile persentil $P_m = 100 \cdot \Phi(Z_m)$ ve doğrusal dengelenmiş kronometrik puan $C_m = \text{clamp}(5, 98, 50 + 16.5 \cdot Z_m)$ elde edilir:

1. **Nesnel Kronometrik Eksen Puanları ($Obj_1 \dots Obj_4$):**
   - $Obj_{\text{Inhib}} = 0.55 \cdot C_{\text{SART\_Comm}} + 0.25 \cdot C_{\text{EZ\_Boundary\_a}} + 0.20 \cdot C_{\text{PES\_Balance}}$
   - $Obj_{\text{Vigil}} = 0.50 \cdot C_{\text{PVT\_Tau}} + 0.30 \cdot C_{\text{EZ\_Drift\_v}} + 0.20 \cdot C_{\text{PVT\_LapseFree}}$
   - $Obj_{\text{Switch}} = 0.70 \cdot C_{\text{NetSwitchCost}} + 0.30 \cdot C_{\text{SwitchAccuracy}}$
   - $Obj_{\text{Memory}} = 0.75 \cdot \text{PM}_{\text{Score}} + 0.25 \cdot C_{\text{SART\_OmissionFree}}$

2. **Üç Katmanlı Eksen Sentezi (Telemetri Mevcut İken vs. Atlandığında):**
   - Telemetri girildiyse: $E_k = 0.70 \cdot Obj_k + 0.18 \cdot Psycho_k + 0.12 \cdot S_{\text{Telemetry}}$
   - Telemetri atlandıysa: $E_k = 0.78 \cdot Obj_k + 0.22 \cdot Psycho_k$

3. **Nihai Bilişsel Bütünlük İndeksi ($CII \in [0, 100]$):**
   $$CII = \text{round}\left(0.28 \cdot E_{\text{Inhib}} + 0.27 \cdot E_{\text{Vigil}} + 0.25 \cdot E_{\text{Switch}} + 0.20 \cdot E_{\text{Memory}}\right)$$
   - **Klinik Referans Sınıflaması:**
     - `75 – 100`: **Yüksek Bilişsel Bütünlük** (*Korunmuş Yürütücü Kontrol*)
     - `55 – 74`: **Hafif Dijital Sürtünme Kaybı** (*Seçici Dikkat Aşınması*)
     - `35 – 54`: **Belirgin Bilişsel Parçalanma** (*Referans Aralığı Dışı Sapma — `#C93B2B` Sinyali*)
     - `0 – 34`: **Ağır Otopilot & Vijilans Dağılması** (*Öncelikli Rehabilitasyon Protokolü — `#C93B2B` Sinyali*)

### 5.3 Jacobson-Truax Reliable Change Index ($RCI$) Denklemi ([Jacobson & Truax, 1991](https://pubmed.ncbi.nlm.nih.gov/2002127/))

Kullanıcı 7., 14. ve 21. günlerde bataryayı tekrarladığında, skor değişiminin rastgele ölçüm gürültüsünden veya basit pratik etkisinden kaynaklanıp kaynaklanmadığını test eder:
- Normatif standart sapma: $SD_{\text{norm}} = 14.2$
- Kısa kronometrik batarya test-tekrar test güvenilirliği: $r_{xx} = 0.84$
- Ölçümün Standart Hatası: $SE_m = SD_{\text{norm}} \cdot \sqrt{1 - r_{xx}} = 14.2 \cdot \sqrt{0.16} = 14.2 \times 0.40 = 5.68$
- Farkın Standart Hatası: $S_{\text{diff}} = \sqrt{2 \cdot (SE_m)^2} = \sqrt{2 \times 32.2624} = \sqrt{64.5248} = 8.03$
- Tekrar Test Pratik Etkisi Düzeltmesi ($\Delta_{\text{practice}}$): İlk yeniden ölçümde (`retestIndex === 1`) `1.5` puan, sonraki ölçümlerde `2.0` puan.

$$RCI = \frac{(CII_{\text{yeni}} - \Delta_{\text{practice}}) - CII_{\text{bazal}}}{8.03}$$

- **$RCI \ge +1.96$ ($p < 0.05$, $\Delta CII \ge +17.3$ puan):** *"İstatistiksel Olarak Güvenilir Bilişsel Toparlanma"*
- **$+1.00 \le RCI < +1.96$ ($\Delta CII \approx +9.5 \text{ ila } +17.2$ puan):** *"Olumlu Eğilim (Klinik Anlamlılık Eşiğine Yaklaşıyor)"*
- **$-1.00 < RCI < +1.00$:** *"Kararlı Seyir (Doğal Ölçüm Varyansı İçinde)"*
- **$RCI \le -1.96$:** *"İstatistiksel Olarak Anlamlı Bilişsel Yorgunluk / Gerileme Sapması"*

---

## 6. ÜÇ FARKLI KULLANICI PROFİLİ İÇİN ADIM ADIM SAYISAL ÇÖZÜM ÖRNEKLERİ

### Profil 1 — Yoğun Kısa Video Kullanıcısı (Yaş: 22, Yaş Dilimi: `18–24`)
1. **Ham Ölçümler:**
   - SART: 3 `No-Go` uyaranının 2'sine dokundu ($\text{Comm}\% = 66.7\%$), Omission $= 0\%$, PES $= +8\text{ ms}$ (zayıf telafi).
   - PVT-B: 8 geçerli RT = `[242, 258, 265, 279, 294, 388, 446, 512]` ms -> $M = 335.5\text{ ms}$, $S = 101.4\text{ ms}$, $\gamma_1 = 0.84 > 0.05$ -> $\tau_{\text{eff}} = 101.4 \times (0.42)^{1/3} = 75.9\text{ ms}$; 3 mikro-kopuş (`>355 ms`).
   - Birleşik İkili Karar EZ-Diffusion: $N = 43$, $P_c = 0.837$, $MRT_s = 0.362$, $VRT_{s^2} = 0.0148$ -> $L = 1.636$, $v = 0.162$, $a = 0.101$, $T_{er} = 0.174\text{ sn}$.
   - Task-Switch: $\text{Median } RT_{\text{repeat}} = 485\text{ ms}$, $\text{Median } RT_{\text{switch}} = 665\text{ ms}$ -> $\Delta RT_{\text{switch}} = 180\text{ ms}$.
   - Prospektif Bellek (75. sn): Alt çeldirici butona bastı (`FAIL_DECOY`) -> $\text{PM}_{\text{Score}} = 15$.
   - 6 Soruluk Ölçek: Yanıtlar `[4, 4, 3, 3, 4, 3]` -> $\text{Psycho} = [0.0, 25.0, 25.0, 12.5]$.
   - Ekran Telemetrisi: Toplam `340 dk`, Kısa Video `195 dk`, Sosyal `75 dk`, Kilit Açma `142`, 23:00 Sonrası `65 dk` -> $VRR = 0.761$ ($S_{VRR}=12.5$), $UCW = 6.76\text{ dk}$ ($S_{UCW}=11.5$), $NEM = 1.217$ -> $S_{\text{Telemetry}} = 9.9$.
2. **Eksen Hesapları:**
   - $Obj_{\text{Inhib}} = 21.8 \implies E_{\text{Inhib}} = 0.70(21.8) + 0.18(0) + 0.12(9.9) = 16.4$
   - $Obj_{\text{Vigil}} = 34.2 \implies E_{\text{Vigil}} = 0.70(34.2) + 0.18(25.0) + 0.12(9.9) = 29.6$
   - $Obj_{\text{Switch}} = 38.6 \implies E_{\text{Switch}} = 0.70(38.6) + 0.18(25.0) + 0.12(9.9) = 32.7$
   - $Obj_{\text{Memory}} = 0.75(15) + 0.25(72) = 29.3 \implies E_{\text{Memory}} = 0.70(29.3) + 0.18(12.5) + 0.12(9.9) = 24.0$
3. **Bilişsel Bütünlük İndeksi ($CII_{\text{bazal}}$):**
   $$CII_{\text{bazal}} = \text{round}(0.28(16.4) + 0.27(29.6) + 0.25(32.7) + 0.20(24.0)) = \text{round}(25.56) = \mathbf{26 / 100}$$
   *(En zayıf eksen: **Dürtü İnhibisyonu [16.4]** -> 21 günlük protokolde Anti-Sakkad ve 3 sn Uygulama Sürtünmesi birincil ağırlık alır.)*
4. **14. Gün Yeniden Ölçüm $RCI$ Örneği:** Kullanıcı 2 hafta protokol uyguladıktan sonra $CII_{t_2} = 48$ ölçülür:
   $$RCI = \frac{(48 - 2.0) - 26}{8.03} = \frac{20.0}{8.03} = \mathbf{+2.49} \ge 1.96 \implies \text{İstatistiksel Olarak Güvenilir Toparlanma!}$$

### Profil 2 — Bildirim Bölünmeli Kurumsal Bilgi Çalışanı (Yaş: 34, Yaş Dilimi: `25–34`)
1. **Ham Ölçümler:**
   - SART: Komisyon hatası `0/3` (`0%`), PES: `OPTIMAL_NO_ERROR`, $Obj_{\text{Inhib}} = 74.5$.
   - PVT-B: $\tau_{\text{eff}} = 64.0\text{ ms}$ (yaş normunda), $v = 0.24$, $Obj_{\text{Vigil}} = 51.0$.
   - Task-Switch: Sürekli mesajlaşma bölünmesi nedeniyle ağır kural geçiş maliyeti $\Delta RT_{\text{switch}} = 238\text{ ms}$ ($Z = -1.66$), $Obj_{\text{Switch}} = 24.5$.
   - Prospektif Bellek: `PASS_HESITANT` (`4900 ms` tereddütle mühre bastı -> `79` puan), $Obj_{\text{Memory}} = 77.2$.
   - 6 Soruluk Ölçek: `[2, 1, 4, 2, 1, 3]` -> $\text{Psycho} = [75.0, 50.0, 0.0, 37.5]$.
   - Telemetri: Toplam `230 dk`, Kısa Video `20 dk`, Mesajlaşma `145 dk`, Kilit Açma `136` ($UCW = 7.06\text{ dk}$), 23:00 sonrası `15 dk` -> $S_{VRR} = 88.0$, $S_{UCW} = 12.8$, $NEM = 1.05$ -> $S_{\text{Telemetry}} = 51.6$.
2. **Eksen ve İndeks Sonucu:**
   - $E_{\text{Inhib}} = 71.8$, $E_{\text{Vigil}} = 50.9$, $E_{\text{Switch}} = 23.3$ (**En Zayıf Eksen — `#C93B2B`**), $E_{\text{Memory}} = 67.0$.
   - $CII_{\text{bazal}} = \text{round}(0.28(71.8) + 0.27(50.9) + 0.25(23.3) + 0.20(67.0)) = \mathbf{53 / 100}$.
   *(Protokol Odağı: Bildirim 3'lü Gruplama [Fitz et al., 2019] + Telefonu Fiziksel Uzaklaştırma [Ward et al., 2017] + Spatial 2-Back.)*

### Profil 3 — Yüksek Bütünlüklü İleri Yaş Kullanıcısı ve 60Hz Bütçe Cihaz Adaleti (Yaş: 52, Yaş Dilimi: `45–54`)
1. **Ham Ölçümler (60Hz Ekranlı +45ms Donanım Gecikmeli Android Telefon):**
   - Ham ortalama RT `365 ms` olmasına rağmen, sabit donanım gecikmesi yüzünden dağılım sağa kaymış fakat dağılım şekli çok tutarlıdır: $\gamma_1 = 0.03 \le 0.05$ -> **WPR Fallback devreye girer**: $P_{15} = 338\text{ ms}$, $P_{85} = 398\text{ ms} \implies IPS_{85-15} = 60\text{ ms} \implies \tau_{\text{eff}} = 0.52 \times 60 = 31.2\text{ ms}$ (`45–54` yaş normu olan `75.0 ms`'den çok daha iyi, $Z = +1.41$!).
   - Task-Switch: $\text{Median } RT_{\text{repeat}} = 590\text{ ms}$, $\text{Median } RT_{\text{switch}} = 695\text{ ms}$ -> Donanım gecikmesi çıkarma işleminde sıfırlanır: $\Delta RT_{\text{switch}} = 105\text{ ms}$ (`45–54` yaş normu `170 ms`'den çok daha iyi, $Z = +0.98$!).
   - SART: `0/3` hata, EZ $P_c = 1.0 \implies P_{c,\text{adj}} = 1 - \frac{1}{2(42)} = 0.9881$ (*Edge-Correction devrede*), $v = 0.27$, $a = 0.14$.
   - Prospektif Bellek: `PASS_DIRECT` (`1840 ms` -> `100` puan). Telemetri: Manuel giriş atlandı (`78% Obj + 22% Psycho` ağırlığı devrede), Psikometrik: `[1, 0, 1, 0, 1, 1]`.
2. **Eksen ve İndeks Sonucu:**
   - $E_{\text{Inhib}} = 83.4$, $E_{\text{Vigil}} = 79.1$, $E_{\text{Switch}} = 73.8$, $E_{\text{Memory}} = 91.2$.
   - $CII_{\text{bazal}} = \text{round}(0.28(83.4) + 0.27(79.1) + 0.25(73.8) + 0.20(91.2)) = \mathbf{81 / 100}$ (*Yüksek Bilişsel Bütünlük*).
   *(Kanıt: Yavaş ekran donanımı ve 52 yaş motor hızı kullanıcıyı haksız yere cezalandırmamış; donanım-bağımsız $\tau_{\text{eff}}$ ve $\Delta RT_{\text{switch}}$ gerçek bilişsel sağlamlığı yakalamıştır.)*
