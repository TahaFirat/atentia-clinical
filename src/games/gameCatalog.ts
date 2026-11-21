import type { ArenaCategoryKey, ArenaGameId } from '../types/protocol';
import type { AppLocale, CognitiveAxisKey } from '../types/scoring';

export type DailyMentalState = 'SCATTERED' | 'TIRED' | 'FOCUSED';

export interface GameMetadata {
  id: ArenaGameId;
  category: Exclude<ArenaCategoryKey, 'ALL'>;
  accentHex: string;
  softBgClass: string;
  textColorClass: string;
  title: Record<AppLocale, string>;
  tagline: Record<AppLocale, string>;
  neuralTarget: Record<AppLocale, string>;
  realWorldBenefit: Record<AppLocale, string>;
  howToPlay: Record<AppLocale, string>;
  mutatorBadges: Record<AppLocale, readonly string[]>;
  citation: string;
  durationLabel: Record<AppLocale, string>;
}

export const ARENA_GAMES: readonly GameMetadata[] = [
  {
    id: 'SCHULTE_GRID',
    category: 'ATTENTION',
    accentHex: '#4F46E5',
    softBgClass: 'bg-indigo-500/12',
    textColorClass: 'text-indigo-600 dark:text-indigo-400',
    title: { tr: 'Schulte Hız Tablosu', en: 'Schulte Speed Grid' },
    tagline: {
      tr: 'Göz tarama hızını ve çevresel görüş alanını genişlet',
      en: 'Expand peripheral vision and visual scanning speed',
    },
    neuralTarget: {
      tr: 'Görsel Korteks & Okülomotor Tarama',
      en: 'Visual Cortex & Oculomotor Scan',
    },
    realWorldBenefit: {
      tr: 'Kitap, makale ve belgeleri satır atlamadan çok daha hızlı okumanı sağlar.',
      en: 'Helps you read pages and documents faster without losing your place.',
    },
    howToPlay: {
      tr: 'Tablodaki sayıları veya harfleri üstte yazan sırayla en hızlı şekilde tek tek bulup dokun.',
      en: 'Tap the numbers or letters in the exact sequence shown at the top as fast as you can.',
    },
    mutatorBadges: {
      tr: ['1→16 Düz Sıra', '16→1 Ters Sıra', 'Çift Sayılar', 'Harf Zinciri A→P'],
      en: ['1→16 Forward', '16→1 Reverse', 'Even Numbers', 'Alphabet A→P'],
    },
    citation: 'Schulte & Treisman (1980)',
    durationLabel: { tr: '~45 sn', en: '~45s' },
  },
  {
    id: 'STROOP_CLASH',
    category: 'ATTENTION',
    accentHex: '#E11D48',
    softBgClass: 'bg-rose-500/12',
    textColorClass: 'text-rose-600 dark:text-rose-400',
    title: { tr: 'Renk Tuzakları', en: 'Color Clash (Stroop)' },
    tagline: {
      tr: 'Otomatik okuma dürtüsünü yen, çeldiricilere kapılma',
      en: 'Override automatic reading impulses under color conflict',
    },
    neuralTarget: {
      tr: 'Anterior Singulat & Çatışma Kontrolü',
      en: 'Anterior Cingulate Conflict Control',
    },
    realWorldBenefit: {
      tr: 'Bildirim veya gürültü anında ilk dürtüye kapılmadan asıl işinde kalmanı güçlendirir.',
      en: 'Trains you to resist automatic distractions when notifications pop up.',
    },
    howToPlay: {
      tr: 'Üstteki kurala dikkat et: Kelimenin ne yazdığına değil, YAZILDIĞI MÜREKKEP RENGİNE dokun (veya eşleşme modunda Evet/Hayır seç)!',
      en: 'Watch the prompt: tap the INK COLOR of the word rather than what the text says (or Yes/No in duel mode)!',
    },
    mutatorBadges: {
      tr: ['Mürekkep Rengi', 'Kart Düellosu (Evet/Hayır)', 'Karma Kural Geçişi'],
      en: ['Ink Color Pick', 'Card Duel (Yes/No)', 'Mixed Rule Shift'],
    },
    citation: 'Stroop (1935) · MacLeod (1991)',
    durationLabel: { tr: '45 sn', en: '45s' },
  },
  {
    id: 'MEMORY_MATRIX',
    category: 'MEMORY',
    accentHex: '#059669',
    softBgClass: 'bg-emerald-500/12',
    textColorClass: 'text-emerald-600 dark:text-emerald-400',
    title: { tr: 'Hafıza Matrisi', en: 'Memory Matrix' },
    tagline: {
      tr: 'Kısa süreli görsel hafıza kapasiteni adım adım büyüt',
      en: 'Expand visual working memory span tile by tile',
    },
    neuralTarget: {
      tr: 'Görsel-Mekânsal Çalışma Belleği',
      en: 'Visuospatial Working Memory',
    },
    realWorldBenefit: {
      tr: 'Not almadan karmaşık detayları ve görsel planları aklında tutmanı kolaylaştırır.',
      en: 'Strengthens holding visual layouts and details in mind without notes.',
    },
    howToPlay: {
      tr: 'Parlayan karelerin yerini aklında tut. Söndüklerinde hepsini eksiksiz işaretle!',
      en: 'Memorize the glowing tiles, then tap all their positions once they hide!',
    },
    mutatorBadges: {
      tr: ['3×3 → 5×5 Izgara', 'Kırmızı Tuzak Kareler', 'Artan Desen Boyutu'],
      en: ['3×3 → 5×5 Grid', 'Red Decoy Cells', 'Adaptive Span'],
    },
    citation: 'Corsi (1972) · Klingberg (2010)',
    durationLabel: { tr: '5 Tur', en: '5 Waves' },
  },
  {
    id: 'SEQUENCE_TRAIL',
    category: 'MEMORY',
    accentHex: '#0EA5E9',
    softBgClass: 'bg-sky-500/12',
    textColorClass: 'text-sky-600 dark:text-sky-400',
    title: { tr: 'Sıralı İz Takibi', en: 'Sequence Trail' },
    tagline: {
      tr: 'Adım sırasını zihninde tut ve hatasız tekrar et',
      en: 'Hold ordered spatial sequences in active memory',
    },
    neuralTarget: {
      tr: 'Dorsolateral Prefrontal Sıralama',
      en: 'Prefrontal Sequential Memory',
    },
    realWorldBenefit: {
      tr: 'Çok adımlı bir işi sırasını karıştırmadan ve yarım bırakmadan tamamlamanı sağlar.',
      en: 'Helps you follow multi-step instructions without losing track mid-task.',
    },
    howToPlay: {
      tr: 'Kareler tek tek sırayla yanacak. Bittikten sonra aynı sırayla (Ters Modda sondan başa!) dokun.',
      en: 'Tiles light up one by one. Tap them back in the exact order (or reverse order on Challenge waves)!',
    },
    mutatorBadges: {
      tr: ['İleri Sıra', 'Ters Sıra (Sondan Başa)', 'Hızlı Tempo'],
      en: ['Forward Order', 'Reverse Order', 'Fast Tempo'],
    },
    citation: 'Baddeley (2003)',
    durationLabel: { tr: '5 Tur', en: '5 Waves' },
  },
  {
    id: 'FLANKER_SWARM',
    category: 'ATTENTION',
    accentHex: '#7C3AED',
    softBgClass: 'bg-violet-500/12',
    textColorClass: 'text-violet-600 dark:text-violet-400',
    title: { tr: 'Ok Sürüsü', en: 'Arrow Swarm (Flanker)' },
    tagline: {
      tr: 'Yanlardaki kafa karıştırıcı okları filtrele, hedefe kilitlen',
      en: 'Filter out surrounding distractors and lock onto the target',
    },
    neuralTarget: {
      tr: 'Seçici Dikkat & Çeldirici Baskılama',
      en: 'Selective Attention Filtering',
    },
    realWorldBenefit: {
      tr: 'Kalabalık ve gürültülü ortamlarda tek bir konuşmaya veya işe odaklanmanı kolaylaştırır.',
      en: 'Sharpens staying locked onto one speaker or task in noisy environments.',
    },
    howToPlay: {
      tr: 'Kenardaki okları boş ver; sadece ORTADAKİ VURGULU OKUN baktığı yönü seç!',
      en: 'Ignore the surrounding arrows and tap ONLY the direction of the highlighted center arrow!',
    },
    mutatorBadges: {
      tr: ['Yatay Sürü', 'Dikey & Artı Dizilim', 'Ters Yön Modu'],
      en: ['Horizontal Flock', 'Cross Formation', 'Opposite Mode'],
    },
    citation: 'Eriksen & Eriksen (1974)',
    durationLabel: { tr: '45 sn', en: '45s' },
  },
  {
    id: 'ODD_ONE_OUT',
    category: 'ATTENTION',
    accentHex: '#D97706',
    softBgClass: 'bg-amber-500/12',
    textColorClass: 'text-amber-600 dark:text-amber-400',
    title: { tr: 'Farklıyı Yakala', en: 'Odd One Out' },
    tagline: {
      tr: 'İnce detayları ve gizli farkları saliseler içinde saptama',
      en: 'Spot subtle visual anomalies under time pressure',
    },
    neuralTarget: {
      tr: 'Görsel Ayrıştırma & Detay Keskinliği',
      en: 'Visual Discrimination Acuity',
    },
    realWorldBenefit: {
      tr: 'Yazım hatalarını, kod veya metin içindeki küçük ayrıntıları ilk bakışta fark etmeni sağlar.',
      en: 'Helps you catch subtle errors and critical details on the first pass.',
    },
    howToPlay: {
      tr: 'Birbirine çok benzeyen semboller arasındaki TEK FARKLI kutucuğu bul ve dokun!',
      en: 'Find and tap the single subtly different tile hidden among lookalikes!',
    },
    mutatorBadges: {
      tr: ['Harf Benzerliği (O/Q)', 'Şekil & Açı Farkı', 'Ton Farkı'],
      en: ['Letter Lookalikes', 'Shape & Angle', 'Shade Precision'],
    },
    citation: 'Treisman & Gelade (1980)',
    durationLabel: { tr: '45 sn', en: '45s' },
  },
  {
    id: 'SYMBOL_SNAP',
    category: 'SPEED',
    accentHex: '#2563EB',
    softBgClass: 'bg-blue-500/12',
    textColorClass: 'text-blue-600 dark:text-blue-400',
    title: { tr: 'Hızlı Sembol Eşleme', en: 'Symbol Snap (Speed)' },
    tagline: {
      tr: 'Zihinsel işleme hızını ve anlık kıyaslama çevikliğini artır',
      en: 'Boost mental processing speed and rapid comparison',
    },
    neuralTarget: {
      tr: 'Algısal İşleme Hızı & Karar Çevikliği',
      en: 'Perceptual Processing Speed',
    },
    realWorldBenefit: {
      tr: 'Zihinsel tutukluğu azaltır; hızlı karar vermen gereken anlarda netliği artırır.',
      en: 'Reduces mental sluggishness and speeds up everyday decision-making.',
    },
    howToPlay: {
      tr: 'Şu anki sembol, bir önceki sembolle AYNI mı yoksa FARKLI mı? Hemen seç!',
      en: 'Is the symbol on screen the SAME or DIFFERENT compared to the previous card? Decide fast!',
    },
    mutatorBadges: {
      tr: ['1 Önceki Kart', '2 Önceki Kart', 'Renk + Şekil'],
      en: ['1-Step Back', '2-Steps Back', 'Color + Shape'],
    },
    citation: 'Salthouse (1996)',
    durationLabel: { tr: '45 sn', en: '45s' },
  },
  {
    id: 'IMPULSE_SHIELD',
    category: 'SPEED',
    accentHex: '#10B981',
    softBgClass: 'bg-teal-500/12',
    textColorClass: 'text-teal-600 dark:text-teal-400',
    title: { tr: 'Refleks Kalkanı', en: 'Impulse Shield' },
    tagline: {
      tr: 'Hızlı hedefleri yakala, kırmızı tuzaklarda parmağını durdur',
      en: 'Catch green targets fast while braking on red decoys',
    },
    neuralTarget: {
      tr: 'Sağ İnferior Frontal Dürtü Freni',
      en: 'Response Inhibition & Impulse Brake',
    },
    realWorldBenefit: {
      tr: 'Sosyal medya uygulamalarına elinin otomatik pilotta gitme alışkanlığını doğrudan kırar.',
      en: 'Directly curbs autopilot thumb taps toward distracting social feeds.',
    },
    howToPlay: {
      tr: 'Yeşil yıldızlara kaybolmadan hızla dokun! Kırmızı kalkan çıkarsa SAKIN DOKUNMA, bekle geçsin!',
      en: 'Tap green stars before they vanish! If a red shield pops up, DO NOT TAP—let it pass!',
    },
    mutatorBadges: {
      tr: ['9 Bölgeli Arena', 'Çiftli Hedef Dalgaları', 'Hızlanan Refleks'],
      en: ['9-Pad Arena', 'Double Target Waves', 'Speed Surge'],
    },
    citation: 'Robertson et al. (1997)',
    durationLabel: { tr: '45 sn', en: '45s' },
  },
  {
    id: 'TWIN_FINDER',
    category: 'SPEED',
    accentHex: '#EC4899',
    softBgClass: 'bg-pink-500/12',
    textColorClass: 'text-pink-600 dark:text-pink-400',
    title: { tr: 'İkiz Avı', en: 'Twin Finder' },
    tagline: {
      tr: 'Kalabalık kartlar arasındaki tek birebir eşi anında yakala',
      en: 'Scan complex symbols to pair identical twins fast',
    },
    neuralTarget: {
      tr: 'Paralel Görsel Eşleştirme Ağı',
      en: 'Parallel Visual Pattern Matching',
    },
    realWorldBenefit: {
      tr: 'Kalabalık ekranlarda veya listelerde aradığın bilgiyi saniyeler içinde bulmanı sağlar.',
      en: 'Helps you locate key items across dense screens or lists in seconds.',
    },
    howToPlay: {
      tr: 'Tablodaki kartlardan sadece İKİSİ birebir aynı! İkisini peş peşe seçerek yeni tura geç.',
      en: 'Only TWO cards on the board are 100% identical! Tap both matching twins to clear the wave.',
    },
    mutatorBadges: {
      tr: ['6 → 16 Kart', 'Çoklu Renk & Sembol', 'Hızlı Görsel Tarama'],
      en: ['6 → 16 Cards', 'Multi-Attribute Icons', 'Rapid Visual Scan'],
    },
    citation: 'Wolfe (1994) Guided Search',
    durationLabel: { tr: '45 sn', en: '45s' },
  },
  {
    id: 'MIND_SCALE',
    category: 'AGILITY',
    accentHex: '#F97316',
    softBgClass: 'bg-orange-500/12',
    textColorClass: 'text-orange-600 dark:text-orange-400',
    title: { tr: 'Zihin Tartısı', en: 'Mind Scale (Math Agility)' },
    tagline: {
      tr: 'Hızlı zihinsel hesaplama ve büyüklük kıyaslama çevikliği',
      en: 'Sharpen rapid mental calculation and numerical comparison',
    },
    neuralTarget: {
      tr: 'İntraparietal Sayısal Muhakeme',
      en: 'Parietal Quantitative Reasoning',
    },
    realWorldBenefit: {
      tr: 'Günlük hesaplamalarda, bütçe ve zaman tahminlerinde zihinsel pratikliği güçlendirir.',
      en: 'Keeps mental arithmetic, budgeting, and quick estimates sharp.',
    },
    howToPlay: {
      tr: 'Sol ve sağ karttaki işlemleri zihninden hesapla; hangisi DAHA BÜYÜKSE ona (eşitse EŞİT’e) dokun!',
      en: 'Compare the left and right expressions in your head—tap whichever side is GREATER (or EQUAL)!',
    },
    mutatorBadges: {
      tr: ['Toplama & Çıkarma', 'Çarpma Karışımı', 'Üçlü Kıyaslama'],
      en: ['Add & Subtract', 'Multiplication Mix', 'Fast Comparisons'],
    },
    citation: 'Dehaene (1997) Number Sense',
    durationLabel: { tr: '45 sn', en: '45s' },
  },
  {
    id: 'RULE_SHIFTER',
    category: 'AGILITY',
    accentHex: '#6366F1',
    softBgClass: 'bg-indigo-500/12',
    textColorClass: 'text-indigo-600 dark:text-indigo-400',
    title: { tr: 'Kural Bukalemunu', en: 'Rule Chameleon' },
    tagline: {
      tr: 'Değişen kurallara takılmadan saniyesinde uyum sağla',
      en: 'Adapt smoothly as sorting rules mutate mid-flight',
    },
    neuralTarget: {
      tr: 'Bilişsel Esneklik & Görev Geçişi',
      en: 'Cognitive Set-Shifting Network',
    },
    realWorldBenefit: {
      tr: 'Bir işten diğerine geçerken yaşanan zihinsel kopukluk süresini kısaltır.',
      en: 'Reduces mental lag when switching between meetings, study, and deep work.',
    },
    howToPlay: {
      tr: 'Üstteki kural "RENK", "ŞEKİL" veya "SAYI" der. Ortadaki kartı o özelliğe uyan alt kutuyla eşleştir!',
      en: 'The rule badge says COLOR, SHAPE, or COUNT. Match the center card to the bin sharing that trait!',
    },
    mutatorBadges: {
      tr: ['Renge Göre', 'Şekle Göre', 'Adede Göre Dinamik Geçiş'],
      en: ['Match by Color', 'Match by Shape', 'Match by Count'],
    },
    citation: 'Monsell (2003) · Grant & Berg (1948)',
    durationLabel: { tr: '45 sn', en: '45s' },
  },
  {
    id: 'PATH_FINDER',
    category: 'AGILITY',
    accentHex: '#0891B2',
    softBgClass: 'bg-cyan-500/12',
    textColorClass: 'text-cyan-600 dark:text-cyan-400',
    title: { tr: 'Yol Çizici: İz Bağlantısı', en: 'Path Finder: Trail Link' },
    tagline: {
      tr: 'Engellere çarpmadan hedefleri sırayla kesintisiz bağla',
      en: 'Connect numbered waypoints in order without hitting walls',
    },
    neuralTarget: {
      tr: 'Yürütücü Planlama & Mekânsal Rota',
      en: 'Executive Planning & Spatial Routing',
    },
    realWorldBenefit: {
      tr: 'İleriye dönük düşünme ve karmaşık işleri adım adım planlama becerisini geliştirir.',
      en: 'Builds look-ahead planning and structured problem-solving.',
    },
    howToPlay: {
      tr: '1 numaralı noktadan başla; komşu karelere adım adım dokunarak duvarlara (#) ve kendi izine çarpmadan tüm sayıları sırayla birleştir!',
      en: 'Start at waypoint 1 and tap adjacent tiles step by step to link all numbers in order without hitting walls (#) or crossing your own trail!',
    },
    mutatorBadges: {
      tr: ['4×4 → 5×5 Harita', 'Kilitli Duvarlar (#)', '1→5 Sıralı Rota'],
      en: ['4×4 → 5×5 Grid', 'Blocked Walls (#)', '1→5 Ordered Trail'],
    },
    citation: 'Reitan (1958) · Spatial Trail Planning',
    durationLabel: { tr: '5 Tur', en: '5 Waves' },
  },
  {
    id: 'COLOR_CASCADE',
    category: 'SPEED',
    accentHex: '#DB2777',
    softBgClass: 'bg-fuchsia-500/12',
    textColorClass: 'text-fuchsia-600 dark:text-fuchsia-400',
    title: { tr: 'Hızlı Ayıklama Şelalesi', en: 'Cascade Sort (Speed)' },
    tagline: {
      tr: 'Akan sembolleri doğru sepete saliseler içinde ayıkla',
      en: 'Sort cascading icons into dynamic target bins at top speed',
    },
    neuralTarget: {
      tr: 'Motor Tepki Hızı & Kategorizasyon',
      en: 'Rapid Motor Categorization',
    },
    realWorldBenefit: {
      tr: 'Yoğun bilgi akışı altında önemli olanla önemsizi hızla ayırmanı sağlar.',
      en: 'Helps you triage incoming tasks and messages rapidly without hesitation.',
    },
    howToPlay: {
      tr: 'Banttan inen en öndeki nesneye bak; ait olduğu SOL SEPET veya SAĞ SEPET düğmesine hızla dokun. Sepetler yer değiştirdiğinde dikkatli ol!',
      en: 'Check the front item on the conveyor chute and tap LEFT BIN or RIGHT BIN fast—stay sharp when bins swap sides!',
    },
    mutatorBadges: {
      tr: ['Hızlı Çift Sepet', 'Dinamik Sepet Takası', '6 Sembollü Şelale'],
      en: ['Rapid Dual-Bin Sort', 'Dynamic Bin Swaps', '6-Icon Cascade'],
    },
    citation: 'Monsell (2003) · Rapid Categorization',
    durationLabel: { tr: '45 sn', en: '45s' },
  },
  {
    id: 'DIGIT_SPAN',
    category: 'MEMORY',
    accentHex: '#8B5CF6',
    softBgClass: 'bg-purple-500/12',
    textColorClass: 'text-purple-600 dark:text-purple-400',
    title: { tr: 'Şifre Kasası: Sayı Hafızası', en: 'Vault Code (Digit Span)' },
    tagline: {
      tr: '4–8 haneli şifreyi zihninde tut, ters çevir veya sırala',
      en: 'Hold, reverse, or sort 4–8 digit vault codes in working memory',
    },
    neuralTarget: {
      tr: 'Fonolojik Döngü & Aktif Bellek Manipülasyonu',
      en: 'Active Working Memory Manipulation',
    },
    realWorldBenefit: {
      tr: 'Söylenen isimleri, sayıları ve doğrulama kodlarını tek seferde aklında tutmanı güçlendirir.',
      en: 'Lets you retain numbers, names, and spoken details effortlessly.',
    },
    howToPlay: {
      tr: '1.6 saniye parlayan kasa şifresini ezberle! Aktif kurala göre düz sırayla, sondan başa (ters) veya küçükten büyüğe sıralayarak tuşla.',
      en: 'Memorize the vault code flashed for 1.6s, then enter it forward, in reverse (last to first), or sorted smallest to largest!',
    },
    mutatorBadges: {
      tr: ['Düz Sırayla Gir', 'Ters Sıra (Sondan Başa)', 'Küçükten Büyüğe Sırala'],
      en: ['Forward Span', 'Reverse Span', 'Ascending Sort'],
    },
    citation: 'Wechsler (2008) · Baddeley Working Memory',
    durationLabel: { tr: '5 Tur', en: '5 Waves' },
  },
  {
    id: 'PERIPHERAL_RADAR',
    category: 'ATTENTION',
    accentHex: '#0284C7',
    softBgClass: 'bg-sky-500/12',
    textColorClass: 'text-sky-600 dark:text-sky-400',
    title: { tr: 'Çevresel Radar (UFOV)', en: 'Peripheral Radar (UFOV)' },
    tagline: {
      tr: 'Merkezi ve 8 dış radar bölgesini aynı anda yakala',
      en: 'Capture center symbol and outer radar ping simultaneously',
    },
    neuralTarget: {
      tr: 'Bölünmüş Görsel Dikkat Alanı (UFOV)',
      en: 'Useful Field of View (UFOV)',
    },
    realWorldBenefit: {
      tr: 'Trafikte, sporda ve günlük hayatta çevresel farkındalığını ve refleks alanını genişletir.',
      en: 'Expands situational awareness in driving, sports, and fast-paced tasks.',
    },
    howToPlay: {
      tr: 'Gözünü merkezde tut! 350 ms boyunca hem merkezde bir sembol (★ veya ◆) hem de 8 dış bölgeden birinde uydu sinyali parlayacak; önce bölgeyi, sonra sembolü seç.',
      en: 'Fixate on the center! Both a center symbol (★ or ◆) and an outer ping in 1 of 8 radar sectors flash for 350ms—tap the sector first, then the symbol!',
    },
    mutatorBadges: {
      tr: ['350ms Çift Odak', '8 Yönlü Uydu Radarı', 'Çeldirici Parazit Modu'],
      en: ['350ms Dual Flash', '8-Sector Radar', 'Clutter Distractors'],
    },
    citation: 'Ball & Owsley (1993) · UFOV Paradigm',
    durationLabel: { tr: '8 Tarama', en: '8 Sweeps' },
  },
  {
    id: 'FOCUS_STUDIO',
    category: 'FOCUS_RESET',
    accentHex: '#0D9488',
    softBgClass: 'bg-teal-500/12',
    textColorClass: 'text-teal-600 dark:text-teal-400',
    title: { tr: 'Derin Odak & Nefes Stüdyosu', en: 'Deep Focus & Breath Studio' },
    tagline: {
      tr: 'Zihinsel aşırı uyarılmayı yatıştıran klinik nefes ve odak sayacı',
      en: 'Distraction-free focus timer & 3 autonomic breathing modes',
    },
    neuralTarget: {
      tr: 'Otonom Sinir Sistemi & Vagal Denge',
      en: 'Autonomic Calm & Vagal Regulation',
    },
    realWorldBenefit: {
      tr: 'Yoğun ekran sonrası zihinsel yorgunluğu ve içsel huzursuzluğu 2 dakikada yatıştırır.',
      en: 'Settles screen-induced restlessness in 2 minutes before deep work or sleep.',
    },
    howToPlay: {
      tr: 'İster 4-2-6 / Kutu Nefesi ile zihnini 2 dakikada sakinleştir, ister 20-25 dakikalık Kesintisiz Odak Zamanlayıcısı başlat.',
      en: 'Calm your mind in 2 minutes with Box / 4-2-6 Breathing, or start a 20-25 min Deep Focus Timer.',
    },
    mutatorBadges: {
      tr: ['4-2-6 Sakinlik', '4-4-4-4 Kutu Nefesi', '25 dk Derin Odak Sayacı'],
      en: ['4-2-6 Calm', '4-4-4-4 Box Breath', '25m Deep Focus Timer'],
    },
    citation: 'Lehrer et al. (2000)',
    durationLabel: { tr: '2 – 25 dk', en: '2 – 25 min' },
  },
  {
    id: 'N_BACK_STREAM',
    category: 'MEMORY',
    accentHex: '#2563EB',
    softBgClass: 'bg-blue-500/12',
    textColorClass: 'text-blue-600 dark:text-blue-400',
    title: { tr: 'Akış Hafızası (N-Geri)', en: 'N-Back Stream' },
    tagline: {
      tr: 'Akan sembolleri zihninde canlı tutarak N adım öncesiyle kıyasla',
      en: 'Continuously update working memory across N-step symbol streams',
    },
    neuralTarget: {
      tr: 'Frontoparietal Çalışma Belleği Güncelleme',
      en: 'Frontoparietal Memory Updating',
    },
    realWorldBenefit: {
      tr: 'Uzun toplantılarda ve derslerde kopmadan konunun bütününü takip etmeni güçlendirir.',
      en: 'Helps you track complex conversations and lectures without losing the thread.',
    },
    howToPlay: {
      tr: 'Ekrana gelen her sembolü aklında tut ve N adım önceki sembolle AYNI ise "AYNI", değilse "FARKLI" düğmesine dokun.',
      en: 'Watch each symbol in the stream and tap MATCH if it matches the symbol from N steps ago, or DIFFERENT otherwise.',
    },
    mutatorBadges: {
      tr: ['1-Adım Geri Akış', '2-Adım Geri Terapi', 'Canlı Hafıza Tamponu'],
      en: ['1-Back Stream', '2-Back Therapy', 'Live Memory Buffer'],
    },
    citation: 'Jaeggi et al. (2008) PNAS',
    durationLabel: { tr: '14 Adım', en: '14 Waves' },
  },
  {
    id: 'VISUAL_SEARCH',
    category: 'ATTENTION',
    accentHex: '#0F766E',
    softBgClass: 'bg-teal-500/12',
    textColorClass: 'text-teal-600 dark:text-teal-400',
    title: { tr: 'Klinik Hedef Taraması', en: 'Clinical Target Scan' },
    tagline: {
      tr: 'Benzer yönlü işaretler arasından hedef sembolleri hatasız ayıkla',
      en: 'Isolate exact target orientations hidden among dense distractors',
    },
    neuralTarget: {
      tr: 'Parietal Seçici Odak & Görsel Filtreleme',
      en: 'Parietal Feature-Conjunction Search',
    },
    realWorldBenefit: {
      tr: 'Dağınık bir masada veya karmaşık bir ekranda aradığın tek hedefe anında kilitlenmeni sağlar.',
      en: 'Trains rapid visual lock-on across busy spreadsheets, pages, and interfaces.',
    },
    howToPlay: {
      tr: 'Üstte gösterilen hedef sembolün (⊤, ⊥, ⊢, ⊣) tablodaki tüm kopyalarını yanlış sembollere dokunmadan bul!',
      en: 'Tap every instance of the target orientation glyph (⊤, ⊥, ⊢, ⊣) on the grid with zero false taps!',
    },
    mutatorBadges: {
      tr: ['4×4 Hassas Matris', '5×5 Yoğun Çeldirici', 'Sıfır Hata Taraması'],
      en: ['4×4 Precision Grid', '5×5 Dense Array', 'Zero-Slip Scan'],
    },
    citation: 'Treisman & Gelade (1980)',
    durationLabel: { tr: '5 Tur', en: '5 Waves' },
  },
  {
    id: 'PATTERN_MATRIX',
    category: 'AGILITY',
    accentHex: '#7C3AED',
    softBgClass: 'bg-violet-500/12',
    textColorClass: 'text-violet-600 dark:text-violet-400',
    title: { tr: 'Mantık Matrisi', en: 'Pattern Matrix' },
    tagline: {
      tr: '3×3 görsel kural örüntüsünü çözüp eksik parçayı tamamla',
      en: 'Deduce the 3×3 visual progression rule to complete the matrix',
    },
    neuralTarget: {
      tr: 'Prefrontal Akıcı Muhakeme & Kural Çıkarımı',
      en: 'Prefrontal Fluid Reasoning',
    },
    realWorldBenefit: {
      tr: 'Karmaşık problemlerde gizli bağlantıları görme ve analitik düşünme hızını artırır.',
      en: 'Strengthens analytical reasoning and spotting patterns in complex problems.',
    },
    howToPlay: {
      tr: '3×3 tablodaki satır ve sütunların şekil, sayı ve renk kuralını incele; soru işaretli 9. kareye gelecek doğru seçeneğe dokun.',
      en: 'Inspect how shape, count, and color progress across rows and columns—then pick the tile that completes the 9th cell.',
    },
    mutatorBadges: {
      tr: ['Satır-Sütun Kuralı', 'Döngüsel Kayma', 'Çok Boyutlu Matris'],
      en: ['Row-Column Logic', 'Cyclic Shift', 'Multi-Trait Matrix'],
    },
    citation: 'Carpenter, Just & Shell (1990)',
    durationLabel: { tr: '5 Tur', en: '5 Waves' },
  },
  {
    id: 'RHYTHM_PACER',
    category: 'FOCUS_RESET',
    accentHex: '#0284C7',
    softBgClass: 'bg-sky-500/12',
    textColorClass: 'text-sky-600 dark:text-sky-400',
    title: { tr: 'Nöro-Ritim Senkronu', en: 'Neuro-Rhythm Sync' },
    tagline: {
      tr: 'Görsel nabzı takip et, rehber söndüğünde aynı iç ritmi koru',
      en: 'Internalize steady tempo pulses and sustain precise timing',
    },
    neuralTarget: {
      tr: 'Serebellar Zamanlama & Kesintisiz Uyanıklık',
      en: 'Temporal Pacing & Sustained Vigilance',
    },
    realWorldBenefit: {
      tr: 'Acelecilik ve sabırsızlığı dengeleyerek sakin, istikrarlı çalışma temposu kazandırır.',
      en: 'Calms rushed impatience and builds steady, unhurried concentration.',
    },
    howToPlay: {
      tr: 'Önce 3 rehber vuruşun hızını izle ve hisset; ardından rehber durduğunda aynı aralıklarla 3 kez dokunarak ritmi sürdür.',
      en: 'Watch and feel the 3 guide beats first, then tap 3 times at that exact interval once the guide pauses.',
    },
    mutatorBadges: {
      tr: ['550–750ms Tempo', 'İçsel Saat Kalibrasyonu', 'Milisaniye Senkron'],
      en: ['550–750ms Cadence', 'Internal Clock Sync', 'Millisecond Pacing'],
    },
    citation: 'Merchant & Honing (2014)',
    durationLabel: { tr: '5 Tur', en: '5 Waves' },
  },
];

export function getGameById(id: ArenaGameId): GameMetadata {
  return ARENA_GAMES.find((g) => g.id === id) ?? ARENA_GAMES[0]!;
}

export interface DailyWorkoutItem {
  slotIndex: number;
  stageTitle: Record<AppLocale, string>;
  gameId: ArenaGameId;
  variantSeed: number;
  variantLabel: Record<AppLocale, string>;
}

const STAGE_TITLES: ReadonlyArray<Record<AppLocale, string>> = [
  { tr: '1. Aşama · Odak Kalibrasyonu', en: 'Stage 1 · Focus Calibration' },
  { tr: '2. Aşama · Bilişsel Güçlendirme', en: 'Stage 2 · Core Strengthening' },
  { tr: '3. Aşama · Zihinsel Esneklik', en: 'Stage 3 · Mental Agility' },
];

/**
 * Generates a curated 3-stage daily cognitive therapy prescription tailored to
 * the user's protocol day, priority cognitive axis, current mental state, and shuffle seed.
 */
export function buildProceduralDailyWorkout(
  dayNumber: number,
  weakAxis: CognitiveAxisKey,
  shuffleOffset = 0,
  mentalState: DailyMentalState = 'FOCUSED'
): DailyWorkoutItem[] {
  const priorityPools: Record<CognitiveAxisKey, ArenaGameId[]> = {
    IMPULSE_INHIBITION: [
      'STROOP_CLASH',
      'IMPULSE_SHIELD',
      'FLANKER_SWARM',
      'COLOR_CASCADE',
      'VISUAL_SEARCH',
    ],
    VIGILANCE_STABILITY: [
      'SCHULTE_GRID',
      'VISUAL_SEARCH',
      'ODD_ONE_OUT',
      'PERIPHERAL_RADAR',
      'RHYTHM_PACER',
    ],
    COGNITIVE_FLEXIBILITY: [
      'RULE_SHIFTER',
      'PATTERN_MATRIX',
      'MIND_SCALE',
      'PATH_FINDER',
    ],
    INTENTION_WORKING_MEMORY: [
      'N_BACK_STREAM',
      'MEMORY_MATRIX',
      'SEQUENCE_TRAIL',
      'DIGIT_SPAN',
    ],
  };

  const stateLeadPools: Record<DailyMentalState, ArenaGameId[]> = {
    SCATTERED: ['IMPULSE_SHIELD', 'FLANKER_SWARM', 'VISUAL_SEARCH', 'STROOP_CLASH'],
    TIRED: ['FOCUS_STUDIO', 'RHYTHM_PACER', 'SCHULTE_GRID', 'SEQUENCE_TRAIL'],
    FOCUSED: priorityPools[weakAxis],
  };

  const secondaryOrder: ArenaGameId[] = [
    'N_BACK_STREAM',
    'VISUAL_SEARCH',
    'PATTERN_MATRIX',
    'MEMORY_MATRIX',
    'SCHULTE_GRID',
    'PATH_FINDER',
    'STROOP_CLASH',
    'COLOR_CASCADE',
    'DIGIT_SPAN',
    'PERIPHERAL_RADAR',
    'MIND_SCALE',
    'ODD_ONE_OUT',
    'SEQUENCE_TRAIL',
    'FLANKER_SWARM',
    'TWIN_FINDER',
    'RULE_SHIFTER',
    'IMPULSE_SHIELD',
    'SYMBOL_SNAP',
    'RHYTHM_PACER',
    'FOCUS_STUDIO',
  ];

  const stateBias = mentalState === 'SCATTERED' ? 3 : mentalState === 'TIRED' ? 7 : 0;
  const seed = dayNumber * 7 + shuffleOffset * 13 + stateBias;
  const firstPool = stateLeadPools[mentalState];
  const g1 = firstPool[seed % firstPool.length]!;

  const remaining = secondaryOrder.filter((id) => id !== g1);
  const g2 = remaining[(seed * 3 + 2) % remaining.length]!;
  const rem2 = remaining.filter((id) => id !== g2);
  const g3 = rem2[(seed * 5 + 4) % rem2.length]!;

  return [g1, g2, g3].map((gid, idx) => {
    const meta = getGameById(gid);
    const mutIdx = (dayNumber + idx + shuffleOffset) % meta.mutatorBadges.tr.length;
    return {
      slotIndex: idx,
      stageTitle: STAGE_TITLES[idx]!,
      gameId: gid,
      variantSeed: seed + idx * 31,
      variantLabel: {
        tr: meta.mutatorBadges.tr[mutIdx]!,
        en: meta.mutatorBadges.en[mutIdx]!,
      },
    };
  });
}
