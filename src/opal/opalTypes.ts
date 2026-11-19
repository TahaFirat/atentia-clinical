import type { SoundscapeId } from '../services/soundService';

export type { SoundscapeId };

export type DistractingAppId =
  | 'INSTAGRAM'
  | 'TIKTOK'
  | 'YOUTUBE_SHORTS'
  | 'X_TWITTER'
  | 'REELS_EXPLORE'
  | 'SNAPCHAT'
  | 'REDDIT'
  | 'MOBILE_GAMES';

export type ProtectionDifficulty = 'NORMAL' | 'DEEP_LOCK';

export type FocusDurationMinutes = 20 | 45 | 90 | 120 | 180;

export type SchedulePresetId =
  | 'MORNING_CLARITY'
  | 'DEEP_WORK_STUDY'
  | 'EVENING_FAMILY'
  | 'NIGHT_SLEEP_SHIELD';

export type ScheduleIconKey = 'SUN' | 'LAPTOP' | 'SUNSET' | 'MOON';

export type ScheduleDaysMode = 'DAILY' | 'WEEKDAYS';

export type CrystalGemId =
  | 'QUARTZ_SPARK'
  | 'EMERALD_WILL'
  | 'SAPPHIRE_DEPTH'
  | 'AMETHYST_BALANCE'
  | 'OBSIDIAN_SHIELD'
  | 'RUBY_AGILITY'
  | 'POLARIS_STAR'
  | 'DIAMOND_MIND';

export interface DistractingAppMeta {
  id: DistractingAppId;
  nameTr: string;
  nameEn: string;
  categoryTr: string;
  categoryEn: string;
  accentFrom: string;
  accentTo: string;
  avgDrainMinPerDay: number;
}

export interface SoundscapeOptionMeta {
  id: SoundscapeId;
  labelTr: string;
  labelEn: string;
  sublabelTr: string;
  sublabelEn: string;
  proOnly: boolean;
}

export interface OpalScheduleRoutine {
  id: SchedulePresetId;
  iconKey: ScheduleIconKey;
  titleTr: string;
  titleEn: string;
  subtitleTr: string;
  subtitleEn: string;
  startTime: string;
  endTime: string;
  enabled: boolean;
  difficulty: ProtectionDifficulty;
  daysMode: ScheduleDaysMode;
  estimatedSavedMin: number;
}

export interface ActiveFocusBlockSession {
  sessionId: string;
  startedAtEpochMs: number;
  endsAtEpochMs: number;
  pausedUntilEpochMs: number | null;
  durationMinutes: FocusDurationMinutes;
  difficulty: ProtectionDifficulty;
  shieldedApps: DistractingAppId[];
  soundscapeId: SoundscapeId;
}

export interface CrystalGemMeta {
  id: CrystalGemId;
  nameTr: string;
  nameEn: string;
  tierLabelTr: string;
  tierLabelEn: string;
  loreTr: string;
  loreEn: string;
  requiredMilestones: number;
  gradientStops: [string, string, string];
  glowHex: string;
}

export interface OpalPersistedState {
  version: 1;
  lastDateKey: string;
  baselineDailyMinutes: number;
  dailyTargetSavedMinutes: number;
  selectedApps: DistractingAppId[];
  selectedDifficulty: ProtectionDifficulty;
  selectedDuration: FocusDurationMinutes;
  selectedSoundscape: SoundscapeId;
  reclaimedMinutesToday: number;
  totalReclaimedMinutes: number;
  urgesResistedToday: number;
  urgesResistedTotal: number;
  completedBlocksToday: number;
  completedBlocksCount: number;
  equippedGemId: CrystalGemId;
  schedules: OpalScheduleRoutine[];
  activeSession: ActiveFocusBlockSession | null;
}

export interface OpalDailyComputedMetrics {
  savedMinutesToday: number;
  baselineMinutes: number;
  withShieldMinutes: number;
  focusScorePercent: number;
  reductionPercent: number;
  ringProgressRatio: number;
  unlockedGemsCount: number;
  totalMilestones: number;
  nextGem: CrystalGemMeta | null;
}

export const DISTRACTING_APPS_CATALOG: readonly DistractingAppMeta[] = [
  {
    id: 'INSTAGRAM',
    nameTr: 'Instagram',
    nameEn: 'Instagram',
    categoryTr: 'Akış & Hikayeler',
    categoryEn: 'Feed & Stories',
    accentFrom: '#F43F5E',
    accentTo: '#D946EF',
    avgDrainMinPerDay: 48,
  },
  {
    id: 'TIKTOK',
    nameTr: 'TikTok',
    nameEn: 'TikTok',
    categoryTr: 'Sonsuz Kısa Video',
    categoryEn: 'Short-Form Video',
    accentFrom: '#06B6D4',
    accentTo: '#F43F5E',
    avgDrainMinPerDay: 54,
  },
  {
    id: 'YOUTUBE_SHORTS',
    nameTr: 'YouTube Shorts',
    nameEn: 'YouTube Shorts',
    categoryTr: 'Dikey Video Akışı',
    categoryEn: 'Vertical Video Loop',
    accentFrom: '#EF4444',
    accentTo: '#FB923C',
    avgDrainMinPerDay: 42,
  },
  {
    id: 'X_TWITTER',
    nameTr: 'X (Twitter)',
    nameEn: 'X (Twitter)',
    categoryTr: 'Anlık Gündem Akışı',
    categoryEn: 'Live News Stream',
    accentFrom: '#38BDF8',
    accentTo: '#64748B',
    avgDrainMinPerDay: 32,
  },
  {
    id: 'REELS_EXPLORE',
    nameTr: 'Reels / Keşfet',
    nameEn: 'Reels / Explore',
    categoryTr: 'Algoritmik Keşif',
    categoryEn: 'Algorithmic Explore',
    accentFrom: '#A855F7',
    accentTo: '#EC4899',
    avgDrainMinPerDay: 38,
  },
  {
    id: 'SNAPCHAT',
    nameTr: 'Snapchat',
    nameEn: 'Snapchat',
    categoryTr: 'Anlık Bildirimler',
    categoryEn: 'Instant Snaps',
    accentFrom: '#FACC15',
    accentTo: '#F59E0B',
    avgDrainMinPerDay: 26,
  },
  {
    id: 'REDDIT',
    nameTr: 'Reddit',
    nameEn: 'Reddit',
    categoryTr: 'Forum & Yorum Akışı',
    categoryEn: 'Threads & Feeds',
    accentFrom: '#FB923C',
    accentTo: '#EA580C',
    avgDrainMinPerDay: 29,
  },
  {
    id: 'MOBILE_GAMES',
    nameTr: 'Mobil Oyunlar',
    nameEn: 'Mobile Games',
    categoryTr: 'Hızlı Ödül Döngüsü',
    categoryEn: 'High-Arousal Loops',
    accentFrom: '#6366F1',
    accentTo: '#22D3EE',
    avgDrainMinPerDay: 44,
  },
] as const;

export const FOCUS_DURATION_OPTIONS: readonly {
  minutes: FocusDurationMinutes;
  labelTr: string;
  labelEn: string;
}[] = [
  { minutes: 20, labelTr: '20 dk', labelEn: '20m' },
  { minutes: 45, labelTr: '45 dk', labelEn: '45m' },
  { minutes: 90, labelTr: '90 dk', labelEn: '90m' },
  { minutes: 120, labelTr: '2 sa', labelEn: '2h' },
  { minutes: 180, labelTr: '3 sa', labelEn: '3h' },
] as const;

export const SOUNDSCAPE_OPTIONS: readonly SoundscapeOptionMeta[] = [
  {
    id: 'OFF',
    labelTr: 'Sessiz',
    labelEn: 'Silent',
    sublabelTr: 'Ses atmosferi kapalı',
    sublabelEn: 'No ambient audio',
    proOnly: false,
  },
  {
    id: 'BROWN_NOISE',
    labelTr: 'Kahverengi Gürültü',
    labelEn: 'Brown Noise',
    sublabelTr: 'Derin akustik maskeleme',
    sublabelEn: 'Warm acoustic masking',
    proOnly: false,
  },
  {
    id: 'RAIN_VELVET',
    labelTr: 'Gece Yağmuru',
    labelEn: 'Night Rain',
    sublabelTr: 'Yumuşak kadife yağmur',
    sublabelEn: 'Velvet rainfall texture',
    proOnly: false,
  },
  {
    id: 'GAMMA_40HZ',
    labelTr: '40Hz Gamma Odak',
    labelEn: '40Hz Gamma Focus',
    sublabelTr: 'Bilişsel uyanıklık dalgası',
    sublabelEn: 'Cognitive alertness modulation',
    proOnly: true,
  },
  {
    id: 'ALPHA_CALM',
    labelTr: 'Alfa Sakinlik',
    labelEn: 'Alpha Calm',
    sublabelTr: '10Hz dingin dikkat akışı',
    sublabelEn: '10Hz calm sustained flow',
    proOnly: true,
  },
] as const;

export const DEFAULT_OPAL_SCHEDULES: readonly OpalScheduleRoutine[] = [
  {
    id: 'MORNING_CLARITY',
    iconKey: 'SUN',
    titleTr: 'Sabah Berraklığı',
    titleEn: 'Morning Clarity',
    subtitleTr: 'Yatakta sabah kaydırmasını durdur',
    subtitleEn: 'Stop morning scrolling in bed',
    startTime: '07:00',
    endTime: '09:30',
    enabled: true,
    difficulty: 'NORMAL',
    daysMode: 'DAILY',
    estimatedSavedMin: 28,
  },
  {
    id: 'DEEP_WORK_STUDY',
    iconKey: 'LAPTOP',
    titleTr: 'Derin Çalışma & Ders',
    titleEn: 'Deep Work & Study',
    subtitleTr: 'Öğleden sonra kesintisiz odak bloğu',
    subtitleEn: 'Uninterrupted afternoon focus block',
    startTime: '13:30',
    endTime: '15:30',
    enabled: true,
    difficulty: 'DEEP_LOCK',
    daysMode: 'WEEKDAYS',
    estimatedSavedMin: 30,
  },
  {
    id: 'EVENING_FAMILY',
    iconKey: 'SUNSET',
    titleTr: 'Akşam Aile & Dinlenme',
    titleEn: 'Evening Family & Rest',
    subtitleTr: 'Sosyal medya akışını sustur',
    subtitleEn: 'Silence social media feeds',
    startTime: '19:30',
    endTime: '21:00',
    enabled: false,
    difficulty: 'NORMAL',
    daysMode: 'DAILY',
    estimatedSavedMin: 22,
  },
  {
    id: 'NIGHT_SLEEP_SHIELD',
    iconKey: 'MOON',
    titleTr: 'Gece Uyku Kalkanı',
    titleEn: 'Night Sleep Shield',
    subtitleTr: 'Mavi ışık ve gece kaydırma koruması',
    subtitleEn: 'Blue light and late-night scroll protection',
    startTime: '22:30',
    endTime: '07:00',
    enabled: true,
    difficulty: 'DEEP_LOCK',
    daysMode: 'DAILY',
    estimatedSavedMin: 30,
  },
] as const;

export const CRYSTAL_GEMS_CATALOG: readonly CrystalGemMeta[] = [
  {
    id: 'QUARTZ_SPARK',
    nameTr: 'Kuvars Kıvılcım',
    nameEn: 'Quartz Spark',
    tierLabelTr: 'Seviye I · Başlangıç Kristali',
    tierLabelEn: 'Tier I · Initiation Crystal',
    loreTr: 'Otomatik ekran açma refleksini ilk kez fark edip bilinçli seçime dönüştüren berrak prizma.',
    loreEn: 'Clear hexagonal prism forged the moment automatic screen impulses turn into conscious choice.',
    requiredMilestones: 1,
    gradientStops: ['#E0F2FE', '#38BDF8', '#0284C7'],
    glowHex: '#38BDF8',
  },
  {
    id: 'EMERALD_WILL',
    nameTr: 'Zümrüt İrade',
    nameEn: 'Emerald Willpower',
    tierLabelTr: 'Seviye II · İrade Kesimi',
    tierLabelEn: 'Tier II · Willpower Cut',
    loreTr: 'Sosyal akış dürtülerine karşı koyarak geri kazanılan kesintisiz dikkat saatlerinin simgesi.',
    loreEn: 'Octagonal emerald cut symbolizing sustained hours reclaimed from distracting feeds.',
    requiredMilestones: 3,
    gradientStops: ['#A7F3D0', '#10B981', '#047857'],
    glowHex: '#10B981',
  },
  {
    id: 'SAPPHIRE_DEPTH',
    nameTr: 'Safir Derinlik',
    nameEn: 'Sapphire Depth',
    tierLabelTr: 'Seviye III · Derin Odak',
    tierLabelEn: 'Tier III · Deep Focus',
    loreTr: 'Bölünmemiş zihinsel berraklık ve uzun süreli çalışma bloklarında korunan bilişsel bütünlük.',
    loreEn: 'Cobalt bipyramid representing undivided clarity across extended deep-work blocks.',
    requiredMilestones: 6,
    gradientStops: ['#BAE6FD', '#3B82F6', '#1D4ED8'],
    glowHex: '#3B82F6',
  },
  {
    id: 'AMETHYST_BALANCE',
    nameTr: 'Ametist Denge',
    nameEn: 'Amethyst Balance',
    tierLabelTr: 'Seviye IV · Sirkadiyen Denge',
    tierLabelEn: 'Tier IV · Circadian Balance',
    loreTr: 'Sabah berraklığı ile gece uyku kalkanı arasındaki dijital ritim dengesini temsil eder.',
    loreEn: 'Trillion-cut amethyst honoring harmony between morning clarity and restful nights.',
    requiredMilestones: 10,
    gradientStops: ['#F3E8FF', '#A855F7', '#6D28D9'],
    glowHex: '#A855F7',
  },
  {
    id: 'OBSIDIAN_SHIELD',
    nameTr: 'Obsidyen Kalkan',
    nameEn: 'Obsidian Shield',
    tierLabelTr: 'Seviye V · Sarsılmaz Kilit',
    tierLabelEn: 'Tier V · Unbreakable Lock',
    loreTr: 'Derin Kilit modunda hiçbir bildirimin ve dürtünün aşamadığı saf volkanik zırh.',
    loreEn: 'Monolithic volcanic glass forged through unwavering Deep Focus Lock sessions.',
    requiredMilestones: 16,
    gradientStops: ['#94A3B8', '#334155', '#0F172A'],
    glowHex: '#22D3EE',
  },
  {
    id: 'RUBY_AGILITY',
    nameTr: 'Yakut Çeviklik',
    nameEn: 'Ruby Agility',
    tierLabelTr: 'Seviye VI · Bilişsel Çeviklik',
    tierLabelEn: 'Tier VI · Cognitive Agility',
    loreTr: 'Görev geçişlerinde sıfır dağılma ve yüksek yürütücü kontrol hızına ulaşanların kristali.',
    loreEn: 'Radiant marquise ruby celebrating rapid task-switching control and zero drift.',
    requiredMilestones: 24,
    gradientStops: ['#FECDD3', '#F43F5E', '#BE123C'],
    glowHex: '#F43F5E',
  },
  {
    id: 'POLARIS_STAR',
    nameTr: 'Kutup Yıldızı',
    nameEn: 'Polaris Star',
    tierLabelTr: 'Seviye VII · Kuzey Pusulası',
    tierLabelEn: 'Tier VII · North Star',
    loreTr: 'Dikkatini her gün kendi seçtiği hedeflere yönlendiren nadir disiplin seviyesi.',
    loreEn: 'Eight-point celestial crystal guiding daily attention strictly toward intentional goals.',
    requiredMilestones: 35,
    gradientStops: ['#FEF08A', '#2DD4BF', '#0F766E'],
    glowHex: '#2DD4BF',
  },
  {
    id: 'DIAMOND_MIND',
    nameTr: 'Elmas Zihin',
    nameEn: 'Diamond Mind',
    tierLabelTr: 'Seviye VIII · Zirve Ustalık',
    tierLabelEn: 'Tier VIII · Apex Mastery',
    loreTr: 'Atentia Kalkanının en üst mertebesi: tam öz-denetim, berrak hafıza ve kesintisiz odak.',
    loreEn: 'The apex Atentia crown: sovereign self-regulation, clear memory, and unbroken focus.',
    requiredMilestones: 50,
    gradientStops: ['#FFFFFF', '#7DD3FC', '#C084FC'],
    glowHex: '#7DD3FC',
  },
] as const;

export const BASELINE_CALIBRATION_PRESETS: readonly {
  minutes: number;
  labelTr: string;
  labelEn: string;
}[] = [
  { minutes: 150, labelTr: '2s 30dk', labelEn: '2h 30m' },
  { minutes: 210, labelTr: '3s 30dk', labelEn: '3h 30m' },
  { minutes: 252, labelTr: '4s 12dk', labelEn: '4h 12m' },
  { minutes: 330, labelTr: '5s 30dk', labelEn: '5h 30m' },
  { minutes: 420, labelTr: '7s 00dk', labelEn: '7h 00m' },
] as const;
