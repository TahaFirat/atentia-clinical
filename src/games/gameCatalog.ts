import type { ArenaCategoryKey, ArenaGameId } from '../types/protocol';
import type { AppLocale, CognitiveAxisKey } from '../types/scoring';

export interface GameMetadata {
  id: ArenaGameId;
  category: Exclude<ArenaCategoryKey, 'ALL'>;
  accentHex: string;
  softBgClass: string;
  textColorClass: string;
  title: Record<AppLocale, string>;
  tagline: Record<AppLocale, string>;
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
    howToPlay: {
      tr: 'Şu anki sembol, bir önceki (ileri seviyede 2 önceki) sembolle AYNI mı yoksa FARKLI mı? Hemen seç!',
      en: 'Is the symbol on screen the SAME or DIFFERENT compared to the previous card? Decide fast!',
    },
    mutatorBadges: {
      tr: ['1 Önceki Kart', '2 Önceki Kart (N-Back)', 'Renk + Şekil'],
      en: ['1-Step Back', '2-Steps Back', 'Color + Shape'],
    },
    citation: 'Jaeggi et al. (2008) · Salthouse (1996)',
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
      en: 'Scan complex badges to pair identical twins fast',
    },
    howToPlay: {
      tr: 'Tablodaki kartlardan sadece İKİSİ birebir aynı! İkisini peş peşe seçerek yeni tura geç.',
      en: 'Only TWO cards on the board are 100% identical! Tap both matching twins to clear the wave.',
    },
    mutatorBadges: {
      tr: ['6 → 16 Kart', 'Çoklu Renk & Sembol', 'Seri Bonusu'],
      en: ['6 → 16 Cards', 'Multi-Attribute Icons', 'Combo Bonus'],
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
    howToPlay: {
      tr: 'Banttan inen en öndeki nesneye bak; ait olduğu SOL SEPET veya SAĞ SEPET düğmesine hızla dokun. Sepetler yer değiştirdiğinde dikkatli ol!',
      en: 'Check the front item on the conveyor chute and tap LEFT BIN or RIGHT BIN fast—stay sharp when bins swap sides!',
    },
    mutatorBadges: {
      tr: ['Fever x5 Modu', 'Dinamik Sepet Takası', '6 Sembollü Şelale'],
      en: ['Fever x5 Combo', 'Dynamic Bin Swaps', '6-Icon Cascade'],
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
      tr: 'Sosyal medya molası zamanlayıcısı ve 3 bilimsel nefes modu',
      en: 'Distraction-free focus timer & 3 paced breathing modes',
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
];

export function getGameById(id: ArenaGameId): GameMetadata {
  return ARENA_GAMES.find((g) => g.id === id) ?? ARENA_GAMES[0]!;
}

export interface DailyWorkoutItem {
  slotIndex: number;
  gameId: ArenaGameId;
  level: number;
  variantSeed: number;
  variantLabel: Record<AppLocale, string>;
}

/**
 * Generates a unique, non-repetitive 3-game daily workout tailored to the user's
 * current day number, weakest cognitive axis, and optional shuffle seed!
 */
export function buildProceduralDailyWorkout(
  dayNumber: number,
  weakAxis: CognitiveAxisKey,
  gameLevels: Record<string, number> = {},
  shuffleOffset = 0
): DailyWorkoutItem[] {
  const priorityPools: Record<CognitiveAxisKey, ArenaGameId[]> = {
    IMPULSE_INHIBITION: ['STROOP_CLASH', 'IMPULSE_SHIELD', 'FLANKER_SWARM', 'COLOR_CASCADE'],
    VIGILANCE_STABILITY: ['SCHULTE_GRID', 'ODD_ONE_OUT', 'TWIN_FINDER', 'PERIPHERAL_RADAR'],
    COGNITIVE_FLEXIBILITY: ['RULE_SHIFTER', 'MIND_SCALE', 'SYMBOL_SNAP', 'PATH_FINDER'],
    INTENTION_WORKING_MEMORY: ['MEMORY_MATRIX', 'SEQUENCE_TRAIL', 'DIGIT_SPAN', 'SYMBOL_SNAP'],
  };

  const secondaryOrder: ArenaGameId[] = [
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
    'FOCUS_STUDIO',
  ];

  const seed = dayNumber * 7 + shuffleOffset * 13;
  const firstPool = priorityPools[weakAxis];
  const g1 = firstPool[seed % firstPool.length]!;

  const remaining = secondaryOrder.filter((id) => id !== g1);
  const g2 = remaining[(seed * 3 + 2) % remaining.length]!;
  const rem2 = remaining.filter((id) => id !== g2);
  const g3 = rem2[(seed * 5 + 4) % rem2.length]!;

  return [g1, g2, g3].map((gid, idx) => {
    const meta = getGameById(gid);
    const lv = Math.max(1, gameLevels[gid] ?? 1);
    const mutIdx = (dayNumber + idx + shuffleOffset) % meta.mutatorBadges.tr.length;
    return {
      slotIndex: idx,
      gameId: gid,
      level: lv,
      variantSeed: seed + idx * 31,
      variantLabel: {
        tr: meta.mutatorBadges.tr[mutIdx]!,
        en: meta.mutatorBadges.en[mutIdx]!,
      },
    };
  });
}

export function getXpRankTitle(
  totalXp: number,
  locale: AppLocale
): { rankName: string; nextXp: number; levelNum: number } {
  const levelNum = Math.floor(totalXp / 250) + 1;
  const nextXp = levelNum * 250;
  if (levelNum >= 12) {
    return {
      rankName: locale === 'tr' ? 'Nöro-Elit Ustası' : 'Neuro-Elite Master',
      nextXp,
      levelNum,
    };
  }
  if (levelNum >= 8) {
    return {
      rankName: locale === 'tr' ? 'Safir Odak Ustası' : 'Sapphire Focus Pro',
      nextXp,
      levelNum,
    };
  }
  if (levelNum >= 5) {
    return {
      rankName: locale === 'tr' ? 'Altın Zihin' : 'Gold Mind',
      nextXp,
      levelNum,
    };
  }
  if (levelNum >= 3) {
    return {
      rankName: locale === 'tr' ? 'Gümüş Odak' : 'Silver Focus',
      nextXp,
      levelNum,
    };
  }
  return {
    rankName: locale === 'tr' ? 'Odak Başlangıcı' : 'Focus Explorer',
    nextXp,
    levelNum,
  };
}
