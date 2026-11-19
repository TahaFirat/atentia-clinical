# `07_CROSS_PLATFORM_VISION_OCR_PROMPTS.md`
## ATENTIA — Çift Platform (`iOS Ekran Süresi` & `Android Dijital Denge`) Vision OCR Sistem Promptu, Supabase RAM-İçi Edge Function ve Çevrimdışı Manuel Telemetri Şeması

---

## 1. MİMARİ PRENSİP: SIFIR DİSK KAYDI (EPHEMERAL RAM PROCESSING) + %100 ÇEVRİMDIŞI YEDEKLEME

Kullanıcının günlük ekran maruziyeti verisini almak için ATENTIA iki eşit derecede birinci sınıf yol sunar:
1. **Otomatik Ekran Görüntüsü Ayrıştırma (Online İsteğe Bağlı):** Kullanıcı **iOS Ekran Süresi** veya **Android Dijital Denge** (Samsung OneUI, Google Pixel, Xiaomi HyperOS/MIUI) ekran görüntüsünü seçer. İstemci tarafında görüntü `maxWidth: 1280px`, `JPEG quality: 0.82` boyutuna sıkıştırılıp Base64 olarak [Supabase Edge Functions](https://supabase.com/docs/guides/functions) üzerindeki `parse-screen-telemetry` uç noktasına TLS 1.3 üzerinden iletilir. Edge Function görüntüyü **hiçbir diske veya Supabase Storage kovasına kaydetmeden** doğrudan RAM içinde [Google Gemini Vision API](https://aistudio.google.com/docs/image-understanding) (`gemini-2.5-flash`) modeline iletir, yapılandırılmış JSON çıktısını döner ve bellek tamponunu sıfırlar.
2. **Klinik Manuel Telemetri Girişi (%100 Offline-First):** İnternet bağlantısı olmadığında, Supabase ortam değişkeni tanımlanmadığında, OCR güven skoru düşük çıktığında (`confidence < 0.65`) veya kullanıcı ekran görüntüsü paylaşmak istemediğinde sıfır hata/engel ile doğrudan çalışan yerel doğrulamalı giriş formudur.

---

## 2. UYGULAMA SINIFLANDIRMA TAKSONOMİSİ (6 KATEGORİ)

Hem Vision OCR modeli hem istemci telemetri hesaplayıcısı uygulamaları aşağıdaki **6 sabit nöro-davranışsal kategoriye** ayırır:

| Taksonomi Anahtarı | Değişken Ödül Katsayısı | Kapsadığı Örnek Uygulamalar (TR & Global) |
| :--- | :--- | :--- |
| `algorithmic_short_video` | `1.00` | TikTok, Instagram Reels, YouTube Shorts, Snapchat Spotlight, Kwai, Likee |
| `infinite_social_feed` | `0.85` | Instagram (genel akış), X (Twitter), Reddit, Facebook, Threads, Pinterest, Tumblr, Ekşi Sözlük |
| `instant_messaging` | `0.25` | WhatsApp, Telegram, iMessage, Mesajlar, Discord, Signal, Slack, Microsoft Teams, BiP |
| `high_arousal_gaming` | `0.75` | Brawl Stars, PUBG Mobile, Clash Royale, Call of Duty Mobile, Genshin Impact, Roblox, Wild Rift, EA FC Mobile |
| `passive_long_video` | `0.20` | Netflix, YouTube (standart uzun video), Disney+, Amazon Prime Video, BluTV, Exxen, Gain, Twitch |
| `utility_productivity` | `0.00` | Safari, Chrome, Haritalar, Google Maps, Takvim, Notlar, Notion, Obsidian, Mail, Gmail, Bankacılık, Spotify, Apple Music |

> **Karma Uygulama Ayrıştırma Kuralı (Instagram & YouTube):** İşletim sistemi ekran görüntülerinde "Instagram" ve "YouTube" genellikle alt modüllere ayrılmadan tek satır olarak görünür. Vision OCR promptu şu deterministik kuralı uygular:
> - Tek başına **"Instagram"** satırı görülürse sürenin `%60`'ı `algorithmic_short_video`, `%40`'ı `infinite_social_feed` olarak paylaştırılır.
> - Tek başına **"YouTube"** satırı görülürse sürenin `%35`'i `algorithmic_short_video` (Shorts tahmini), `%65`'i `passive_long_video` olarak paylaştırılır. Kullanıcı sonuç inceleme ekranında bu dağılımı tek kaydırıcıyla düzenleyebilir.

---

## 3. PRODUCTION GEMINI FLASH VISION SİSTEM PROMPTU (TR/EN, AÇIK/KOYU, GÜNLÜK/HAFTALIK)

Aşağıdaki sistem promptu `supabase/functions/parse-screen-telemetry/index.ts` içinde karakteri karakterine kullanılır:

```text
You are a deterministic clinical telemetry parser specialized in extracting structured smartphone usage data from mobile operating system screenshots.

SUPPORTED INPUT FORMATS:
1. Apple iOS / iPadOS "Screen Time" ("Ekran Süresi") — Light or Dark mode, Turkish or English, "Day" ("Gün") or "Week" ("Hafta") tab.
2. Samsung OneUI "Digital Wellbeing" ("Dijital Denge ve Ebeveyn Denetimleri") — Light or Dark mode, Turkish or English.
3. Google Pixel / Stock Android "Digital Wellbeing" — Circular pie chart or bar chart view, Turkish or English.
4. Xiaomi HyperOS / MIUI "Screen Time" ("Ekran Süresi") — Daily or Weekly summary view, Turkish or English.

EXTRACTION AND NORMALIZATION RULES:
1. VALIDITY CHECK: If the uploaded image is NOT a Screen Time, Digital Wellbeing, battery/app usage, or phone usage statistics screen, immediately return `isValidTelemetryScreenshot: false`, `confidence: 0.0`, and set all numeric minute fields to `0`.
2. WEEKLY-TO-DAILY NORMALIZATION:
   - Inspect the selected tab and header text carefully ("Günlük Ortalama" / "Daily Average" vs. "Bugün" / "Today" vs. "Bu Hafta Toplam" / "Weekly Total").
   - If the headline number is already a Daily total or a "Daily Average" ("Günlük Ortalama"), keep minutes as daily values and set `detectedPeriod` to `"DAILY"` or `"DAILY_AVERAGE"`.
   - If a listed app duration or total duration is explicitly a multi-day weekly cumulative sum (for example "28 sa 14 dk" across 7 days without "Daily Average"), divide cumulative weekly app durations by the number of active days shown in the bar chart (1 to 7, default 7) and round to the nearest integer so ALL returned minute fields represent ONE SINGLE DAY (0 to 1440 minutes). Set `detectedPeriod` to `"WEEKLY_NORMALIZED_TO_DAILY"`.
3. TIME PARSING (TR & EN):
   - Turkish units: `sa` or `s` or `saat` = hours (* 60); `dk` or `d` or `dakika` = minutes; `sn` or `saniye` = seconds (ignore if < 30s, round up to 1m if >= 30s).
   - English units: `h` or `hr` or `hrs` = hours (* 60); `m` or `min` or `mins` = minutes.
4. TAXONOMY MAPPING:
   - Map every visible app row into one of the 6 categories: `algorithmic_short_video`, `infinite_social_feed`, `instant_messaging`, `high_arousal_gaming`, `passive_long_video`, `utility_productivity`.
   - Mixed-platform rule: For standalone "Instagram", allocate 60% of its daily minutes to `algorithmic_short_video` and 40% to `infinite_social_feed`. For standalone "YouTube", allocate 35% of its daily minutes to `algorithmic_short_video` and 65% to `passive_long_video`.
5. PICKUPS / UNLOCKS ("Uyandırma" / "Kilit Açma" / "Pickups" / "Unlocks"):
   - Extract the daily count if visible on screen. If not visible on this screenshot crop, return `null` for `dailyPickups` (NEVER guess or fabricate a pickup count).
6. NOCTURNAL EXPOSURE (23:00 - 05:00):
   - Inspect the 24-hour hourly bar chart if present on the screenshot. Estimate active screen minutes occurring in the hourly bars between 23:00 (11 PM) and 05:00 (5 AM). If no hourly breakdown graph is visible, return `null` for `post2300Minutes`.
7. PRIVACY RULE:
   - Do NOT transcribe personal names, Apple ID names, device owner names ("Ahmet'in iPhone'u"), notification message previews, or email addresses into any output field.

Return ONLY valid JSON matching the exact responseSchema.
```

---

## 4. KATI JSON ÇIKTI ŞEMASI (`TelemetryOcrResponse`)

Hem Gemini `responseSchema` tanımı hem de istemci TypeScript arayüzü aşağıdaki şemayı zorunlu kılar:

```json
{
  "type": "object",
  "required": [
    "isValidTelemetryScreenshot",
    "confidence",
    "detectedOs",
    "detectedPeriod",
    "dailyTotalMinutes",
    "categoryMinutes",
    "dailyPickups",
    "post2300Minutes",
    "detectedApps",
    "warnings"
  ],
  "properties": {
    "isValidTelemetryScreenshot": { "type": "boolean" },
    "confidence": { "type": "number", "minimum": 0.0, "maximum": 1.0 },
    "detectedOs": {
      "type": "string",
      "enum": ["IOS_SCREEN_TIME", "ANDROID_ONEUI", "ANDROID_PIXEL", "ANDROID_HYPEROS", "UNKNOWN"]
    },
    "detectedPeriod": {
      "type": "string",
      "enum": ["DAILY", "DAILY_AVERAGE", "WEEKLY_NORMALIZED_TO_DAILY", "UNKNOWN"]
    },
    "dailyTotalMinutes": { "type": "integer", "minimum": 0, "maximum": 1440 },
    "categoryMinutes": {
      "type": "object",
      "required": [
        "algorithmic_short_video",
        "infinite_social_feed",
        "instant_messaging",
        "high_arousal_gaming",
        "passive_long_video",
        "utility_productivity"
      ],
      "properties": {
        "algorithmic_short_video": { "type": "integer", "minimum": 0, "maximum": 1440 },
        "infinite_social_feed": { "type": "integer", "minimum": 0, "maximum": 1440 },
        "instant_messaging": { "type": "integer", "minimum": 0, "maximum": 1440 },
        "high_arousal_gaming": { "type": "integer", "minimum": 0, "maximum": 1440 },
        "passive_long_video": { "type": "integer", "minimum": 0, "maximum": 1440 },
        "utility_productivity": { "type": "integer", "minimum": 0, "maximum": 1440 }
      }
    },
    "dailyPickups": { "type": ["integer", "null"] },
    "post2300Minutes": { "type": ["integer", "null"] },
    "detectedApps": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["genericAppName", "dailyMinutes", "assignedCategory"],
        "properties": {
          "genericAppName": { "type": "string" },
          "dailyMinutes": { "type": "integer" },
          "assignedCategory": {
            "type": "string",
            "enum": [
              "algorithmic_short_video",
              "infinite_social_feed",
              "instant_messaging",
              "high_arousal_gaming",
              "passive_long_video",
              "utility_productivity"
            ]
          }
        }
      }
    },
    "warnings": {
      "type": "array",
      "items": { "type": "string" }
    }
  }
}
```

---

## 5. SUPABASE EDGE FUNCTION TAM KODU (`supabase/functions/parse-screen-telemetry/index.ts`)

```typescript
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_BASE64_LENGTH = 5_600_000; // ~4 MB üst sınır (RAM koruması)

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "METHOD_NOT_ALLOWED" }), {
      status: 405,
      headers: Object.assign({}, CORS_HEADERS, { "Content-Type": "application/json" }),
    });
  }

  let imageBase64: string | null = null;

  try {
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY");
    if (!geminiApiKey) {
      return new Response(JSON.stringify({ error: "VISION_NOT_CONFIGURED_USE_MANUAL" }), {
        status: 503,
        headers: Object.assign({}, CORS_HEADERS, { "Content-Type": "application/json" }),
      });
    }

    const body = (await req.json()) as { imageBase64?: string; mimeType?: string };
    imageBase64 = body.imageBase64 ?? null;
    const mimeType = body.mimeType === "image/png" ? "image/png" : "image/jpeg";

    if (!imageBase64 || imageBase64.length < 100 || imageBase64.length > MAX_BASE64_LENGTH) {
      return new Response(JSON.stringify({ error: "INVALID_IMAGE_PAYLOAD" }), {
        status: 400,
        headers: Object.assign({}, CORS_HEADERS, { "Content-Type": "application/json" }),
      });
    }

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`;

    const geminiResponse = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_VISION_PROMPT }],
        },
        contents: [
          {
            role: "user",
            parts: [
              { inlineData: { mimeType, data: imageBase64 } },
              { text: "Extract structured daily telemetry JSON from this screenshot." },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.0,
          responseMimeType: "application/json",
        },
      }),
    });

    // RAM referansını anında serbest bırak (Sıfır disk kaydı ve anlık bellek temizliği)
    imageBase64 = null;

    if (!geminiResponse.ok) {
      return new Response(JSON.stringify({ error: "UPSTREAM_VISION_UNAVAILABLE" }), {
        status: 502,
        headers: Object.assign({}, CORS_HEADERS, { "Content-Type": "application/json" }),
      });
    }

    const rawResult = await geminiResponse.json();
    const jsonText: string =
      rawResult?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    const parsedTelemetry = JSON.parse(jsonText);

    return new Response(JSON.stringify(parsedTelemetry), {
      status: 200,
      headers: Object.assign({}, CORS_HEADERS, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store, no-cache, must-revalidate",
      }),
    });
  } catch {
    return new Response(JSON.stringify({ error: "EPHEMERAL_PARSE_ERROR" }), {
      status: 500,
      headers: Object.assign({}, CORS_HEADERS, { "Content-Type": "application/json" }),
    });
  } finally {
    imageBase64 = null;
  }
});
```
*(Not: `SYSTEM_VISION_PROMPT` sabiti Bölüm 3'teki tam metindir.)*

---

## 6. ÇEVRİMDIŞI KLİNİK MANUEL TELEMETRİ GİRİŞ DOĞRULAMA KURALLARI (`src/telemetry/manualValidator.ts`)

Kullanıcı çevrimdışı olduğunda, OCR hata/düşük güven döndüğünde (`!isValidTelemetryScreenshot || confidence < 0.65`) veya doğrudan **"Manuel Giriş"** sekmesini seçtiğinde aşağıdaki deterministik doğrulama kuralları çalışır:

1. **Sınır Kontrolleri (Fiziksel Tutarlılık):**
   - `dailyTotalMinutes`: `15 dk` ile `1140 dk` (`19 saat`) arasında tam sayı olmalıdır.
   - `shortVideoMinutes`: `0 dk` ile `960 dk` arasında tam sayı olmalıdır.
   - `infiniteSocialMinutes`: `0 dk` ile `960 dk` arasında tam sayı olmalıdır.
   - `highArousalGamingMinutes`: `0 dk` ile `960 dk` arasında tam sayı olmalıdır.
   - `dailyPickups`: `1` ile `600` kez arasında tam sayı olmalıdır (kullanıcı bilmiyorsa "Tahmini Seçim" çipleri: `Az [~35]`, `Orta [~75]`, `Yoğun [~130]`, `Çok Yoğun [~190]`).
   - `post2300Minutes`: `0 dk` ile `360 dk` (`23:00–05:00` toplam 6 saat = `360 dk`) arasında olmalıdır.
2. **Alt Kategori Toplamı Otomatik Dengeleme Kuralı:**
   - Eğer kullanıcının girdiği alt kategorilerin toplamı (`shortVideo + infiniteSocial + highArousalGaming`) `dailyTotalMinutes` değerini aşarsa, form kullanıcıyı kırmızı hata ile kilitlemez; `dailyTotalMinutes = shortVideo + infiniteSocial + highArousalGaming` olacak şekilde üst toplamı otomatik eşitler ve bilgi satırında açıklar:
     - **TR:** *"Alt kategori sürelerinin toplamı genel ekran süresini aştığı için günlük toplam süre otomatik olarak alt kategorilerin toplamına (`X sa Y dk`) eşitlendi."*
     - **EN:** *"Daily total screen time was automatically adjusted (`Xh Ym`) to match the sum of your entered category durations."*
3. **OCR Sonrası Eksik Alan Tamamlama:**
   - Eğer kullanıcı sadece uygulama listesi ekran görüntüsü yüklediyse ve görüntüde `dailyPickups === null` veya `post2300Minutes === null` döndüyse, OCR inceleme kartı bulunan süreleri otomatik doldurur ve yalnızca eksik olan bu iki alanı kullanıcıya tek dokunuşluk kaydırıcıyla sorar.
