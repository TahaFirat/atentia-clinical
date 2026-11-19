import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_BASE64_LENGTH = 5_600_000; // ~4 MB upper bound for RAM safety

const SYSTEM_VISION_PROMPT = `You are a deterministic clinical telemetry parser specialized in extracting structured smartphone usage data from mobile operating system screenshots.

SUPPORTED INPUT FORMATS:
1. Apple iOS / iPadOS "Screen Time" ("Ekran Süresi") — Light or Dark mode, Turkish or English, "Day" ("Gün") or "Week" ("Hafta") tab.
2. Samsung OneUI "Digital Wellbeing" ("Dijital Denge ve Ebeveyn Denetimleri") — Light or Dark mode, Turkish or English.
3. Google Pixel / Stock Android "Digital Wellbeing" — Circular pie chart or bar chart view, Turkish or English.
4. Xiaomi HyperOS / MIUI "Screen Time" ("Ekran Süresi") — Daily or Weekly summary view, Turkish or English.

EXTRACTION AND NORMALIZATION RULES:
1. VALIDITY CHECK: If the uploaded image is NOT a Screen Time, Digital Wellbeing, battery/app usage, or phone usage statistics screen, immediately return \`isValidTelemetryScreenshot: false\`, \`confidence: 0.0\`, and set all numeric minute fields to \`0\`.
2. WEEKLY-TO-DAILY NORMALIZATION:
   - Inspect the selected tab and header text carefully ("Günlük Ortalama" / "Daily Average" vs. "Bugün" / "Today" vs. "Bu Hafta Toplam" / "Weekly Total").
   - If the headline number is already a Daily total or a "Daily Average" ("Günlük Ortalama"), keep minutes as daily values and set \`detectedPeriod\` to \`"DAILY"\` or \`"DAILY_AVERAGE"\`.
   - If a listed app duration or total duration is explicitly a multi-day weekly cumulative sum (for example "28 sa 14 dk" across 7 days without "Daily Average"), divide cumulative weekly app durations by the number of active days shown in the bar chart (1 to 7, default 7) and round to the nearest integer so ALL returned minute fields represent ONE SINGLE DAY (0 to 1440 minutes). Set \`detectedPeriod\` to \`"WEEKLY_NORMALIZED_TO_DAILY"\`.
3. TIME PARSING (TR & EN):
   - Turkish units: \`sa\` or \`s\` or \`saat\` = hours (* 60); \`dk\` or \`d\` or \`dakika\` = minutes; \`sn\` or \`saniye\` = seconds (ignore if < 30s, round up to 1m if >= 30s).
   - English units: \`h\` or \`hr\` or \`hrs\` = hours (* 60); \`m\` or \`min\` or \`mins\` = minutes.
4. TAXONOMY MAPPING:
   - Map every visible app row into one of the 6 categories: \`algorithmic_short_video\`, \`infinite_social_feed\`, \`instant_messaging\`, \`high_arousal_gaming\`, \`passive_long_video\`, \`utility_productivity\`.
   - Mixed-platform rule: For standalone "Instagram", allocate 60% of its daily minutes to \`algorithmic_short_video\` and 40% of its daily minutes to \`infinite_social_feed\`. For standalone "YouTube", allocate 35% of its daily minutes to \`algorithmic_short_video\` and 65% of its daily minutes to \`passive_long_video\`.
5. PICKUPS / UNLOCKS ("Uyandırma" / "Kilit Açma" / "Pickups" / "Unlocks"):
   - Extract the daily count if visible on screen. If not visible on this screenshot crop, return \`null\` for \`dailyPickups\` (NEVER guess or fabricate a pickup count).
6. NOCTURNAL EXPOSURE (23:00 - 05:00):
   - Inspect the 24-hour hourly bar chart if present on the screenshot. Estimate active screen minutes occurring in the hourly bars between 23:00 (11 PM) and 05:00 (5 AM). If no hourly breakdown graph is visible, return \`null\` for \`post2300Minutes\`.
7. PRIVACY RULE:
   - Do NOT transcribe personal names, Apple ID names, device owner names ("Ahmet'in iPhone'u"), notification message previews, or email addresses into any output field.

Return ONLY valid JSON matching the exact responseSchema.`;

const RESPONSE_JSON_SCHEMA = {
  type: "OBJECT",
  required: [
    "isValidTelemetryScreenshot",
    "confidence",
    "detectedOs",
    "detectedPeriod",
    "dailyTotalMinutes",
    "categoryMinutes",
    "dailyPickups",
    "post2300Minutes",
    "detectedApps",
    "warnings",
  ],
  properties: {
    isValidTelemetryScreenshot: { type: "BOOLEAN" },
    confidence: { type: "NUMBER" },
    detectedOs: {
      type: "STRING",
      enum: ["IOS_SCREEN_TIME", "ANDROID_ONEUI", "ANDROID_PIXEL", "ANDROID_HYPEROS", "UNKNOWN"],
    },
    detectedPeriod: {
      type: "STRING",
      enum: ["DAILY", "DAILY_AVERAGE", "WEEKLY_NORMALIZED_TO_DAILY", "UNKNOWN"],
    },
    dailyTotalMinutes: { type: "INTEGER" },
    categoryMinutes: {
      type: "OBJECT",
      required: [
        "algorithmic_short_video",
        "infinite_social_feed",
        "instant_messaging",
        "high_arousal_gaming",
        "passive_long_video",
        "utility_productivity",
      ],
      properties: {
        algorithmic_short_video: { type: "INTEGER" },
        infinite_social_feed: { type: "INTEGER" },
        instant_messaging: { type: "INTEGER" },
        high_arousal_gaming: { type: "INTEGER" },
        passive_long_video: { type: "INTEGER" },
        utility_productivity: { type: "INTEGER" },
      },
    },
    dailyPickups: { type: "INTEGER", nullable: true },
    post2300Minutes: { type: "INTEGER", nullable: true },
    detectedApps: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: ["genericAppName", "dailyMinutes", "assignedCategory"],
        properties: {
          genericAppName: { type: "STRING" },
          dailyMinutes: { type: "INTEGER" },
          assignedCategory: {
            type: "STRING",
            enum: [
              "algorithmic_short_video",
              "infinite_social_feed",
              "instant_messaging",
              "high_arousal_gaming",
              "passive_long_video",
              "utility_productivity",
            ],
          },
        },
      },
    },
    warnings: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
  },
};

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
          responseSchema: RESPONSE_JSON_SCHEMA,
        },
      }),
    });

    // Release RAM reference immediately (ephemeral zero-disk processing)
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
