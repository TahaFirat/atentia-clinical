export interface AcademicReferenceItem {
  id: number;
  domain: {
    tr: string;
    en: string;
  };
  authorsAndYear: string;
  title: string;
  venue: string;
  url: string;
}

export const ACADEMIC_REFERENCES: readonly AcademicReferenceItem[] = [
  {
    id: 1,
    domain: {
      tr: 'Prospektif Bellek ve Kısa Video Bağlam Geçişleri',
      en: 'Prospective Memory & Short-Form Video Context Switching',
    },
    authorsAndYear: 'Chiossi, F., Haliburton, L., Ou, C., Butz, A. M., & Schmidt, A. (2023)',
    title:
      'Short-Form Videos Degrade Our Capacity to Retain Intentions: Effect of Context Switching on Prospective Memory',
    venue: "Proceedings of the 2023 CHI Conference on Human Factors in Computing Systems (CHI '23)",
    url: 'https://arxiv.org/abs/2302.03714',
  },
  {
    id: 2,
    domain: {
      tr: 'Sürdürülebilir Dikkat ve Motor İnhibisyon (SART)',
      en: 'Sustained Attention & Motor Inhibition (SART)',
    },
    authorsAndYear: 'Robertson, I. H., Manly, T., Andrade, J., Baddeley, B. T., & Yiend, J. (1997)',
    title:
      "'Oops!': Performance correlates of everyday attentional failures in traumatic brain injured and normal subjects",
    venue: 'Neuropsychologia, 35(6), 747–758',
    url: 'https://pubmed.ncbi.nlm.nih.gov/9204482/',
  },
  {
    id: 3,
    domain: {
      tr: 'Hata Sonrası Yavaşlama (Post-Error Slowing)',
      en: 'Post-Error Slowing & Self-Monitoring',
    },
    authorsAndYear: 'Rabbitt, P. M. A. (1966)',
    title: 'Errors and error correction in choice-response tasks',
    venue: 'Journal of Experimental Psychology, 71(2), 264–272',
    url: 'https://pubmed.ncbi.nlm.nih.gov/5948188/',
  },
  {
    id: 4,
    domain: {
      tr: 'Kısa Psikomotor Vijilans Testi (PVT-B) ve 355 ms Eşiği',
      en: 'Brief Psychomotor Vigilance Test (PVT-B) & 355 ms Lapse Threshold',
    },
    authorsAndYear: 'Basner, M., Mollicone, D., & Dinges, D. F. (2011)',
    title:
      'Validity and sensitivity of a brief psychomotor vigilance test (PVT-B) to total and partial sleep deprivation',
    venue: 'Acta Astronautica, 69(11–12), 949–959',
    url: 'https://pubmed.ncbi.nlm.nih.gov/22025811/',
  },
  {
    id: 5,
    domain: {
      tr: 'Kural Geçiş Maliyeti (Task-Switching Cost)',
      en: 'Task-Switching Cost & Executive Reconfiguration',
    },
    authorsAndYear: 'Monsell, S. (2003)',
    title: 'Task switching',
    venue: 'Trends in Cognitive Sciences, 7(3), 134–140',
    url: 'https://pubmed.ncbi.nlm.nih.gov/12639695/',
  },
  {
    id: 6,
    domain: {
      tr: 'Medya Çoklu Görevlilerinde Bilişsel Kontrol',
      en: 'Cognitive Control in Media Multitaskers',
    },
    authorsAndYear: 'Ophir, E., Nass, C., & Wagner, A. D. (2009)',
    title: 'Cognitive control in media multitaskers',
    venue: 'Proceedings of the National Academy of Sciences (PNAS), 106(37), 15583–15587',
    url: 'https://www.pnas.org/doi/10.1073/pnas.0903620106',
  },
  {
    id: 7,
    domain: {
      tr: 'Dikkat Tortusu (Attention Residue)',
      en: 'Attention Residue Across Task Transitions',
    },
    authorsAndYear: 'Leroy, S. (2009)',
    title:
      'Why is it so hard to do my work? The challenge of attention residue when switching between work tasks',
    venue: 'Organizational Behavior and Human Decision Processes, 109(2), 168–181',
    url: 'https://ideas.repec.org/a/eee/jobhdp/v109y2009i2p168-181.html',
  },
  {
    id: 8,
    domain: {
      tr: 'Tepki Süresi Dağılım İstatistikleri',
      en: 'Reaction Time Distribution Statistics',
    },
    authorsAndYear: 'Ratcliff, R. (1979)',
    title: 'Group reaction time distributions and an analysis of distribution statistics',
    venue: 'Psychological Bulletin, 86(3), 446–461',
    url: 'https://pubmed.ncbi.nlm.nih.gov/451109/',
  },
  {
    id: 9,
    domain: {
      tr: 'Ex-Gaussian (Mu, Sigma, Tau) Dağılım Ayrıştırması',
      en: 'Ex-Gaussian (Mu, Sigma, Tau) Distributional Decomposition',
    },
    authorsAndYear: 'Leth-Steensen, C., King Elbaz, Z., & Douglas, V. I. (2000)',
    title:
      'Mean response times, variability, and skew in the responding: a response time distributional approach',
    venue: 'Acta Psychologica, 104(2), 167–190',
    url: 'https://pubmed.ncbi.nlm.nih.gov/10900704/',
  },
  {
    id: 10,
    domain: {
      tr: 'EZ-Diffusion Karar Modeli (v, a, Ter)',
      en: 'EZ-Diffusion Decision Modeling (v, a, Ter)',
    },
    authorsAndYear: 'Wagenmakers, E.-J., van der Maas, H. L. J., & Grasman, R. P. P. P. (2007)',
    title: 'An EZ-diffusion model for response time and accuracy',
    venue: 'Psychonomic Bulletin & Review, 14(1), 3–22',
    url: 'https://pubmed.ncbi.nlm.nih.gov/17546727/',
  },
  {
    id: 11,
    domain: {
      tr: 'Uygulama Açılış Sürtünmesi ve Öz-Dürtme (Self-Nudging)',
      en: 'App-Opening Friction & Behavioral Self-Nudging',
    },
    authorsAndYear: 'Grüning, D. J., Riedel, F., & Lorenz-Spreen, P. (2023)',
    title: 'Directing smartphone use through the self-nudge app one sec',
    venue: 'Proceedings of the National Academy of Sciences (PNAS), 120(8), e2213114120',
    url: 'https://www.pnas.org/doi/10.1073/pnas.2213114120',
  },
  {
    id: 12,
    domain: {
      tr: 'Akıllı Telefonun Fiziksel Varlığı ve Çalışma Belleği Kapasitesi',
      en: 'Mere Presence of Smartphone & Available Cognitive Capacity',
    },
    authorsAndYear: 'Ward, A. F., Duke, K., Gneezy, A., & Bos, M. W. (2017)',
    title:
      "Brain Drain: The Mere Presence of One's Own Smartphone Reduces Available Cognitive Capacity",
    venue: 'Journal of the Association for Consumer Research, 2(2), 140–154',
    url: 'https://www.journals.uchicago.edu/doi/full/10.1086/691462',
  },
  {
    id: 13,
    domain: {
      tr: 'Bildirim Gruplama (Notification Batching)',
      en: 'Notification Batching & Attentional Well-Being',
    },
    authorsAndYear: 'Fitz, N., Kushlev, K., Jagannathan, R., Lewis, T., Paliwal, D., & Ariely, D. (2019)',
    title: 'Batching smartphone notifications can improve well-being',
    venue: 'Computers in Human Behavior, 101, 84–94',
    url: 'https://scholars.duke.edu/display/pub1402953',
  },
  {
    id: 14,
    domain: {
      tr: 'Gri Tonlama (Grayscale) Ekran Müdahalesi',
      en: 'Grayscale Display Salience Reduction',
    },
    authorsAndYear: 'Holte, A. J., & Ferraro, F. R. (2020)',
    title: 'True colors: Grayscale setting reduces screen time in college students',
    venue: 'The Social Science Journal, 60(2), 274–290',
    url: 'https://www.tandfonline.com/doi/abs/10.1080/03623319.2020.1737461',
  },
  {
    id: 15,
    domain: {
      tr: 'Güvenilir Değişim İndeksi (Reliable Change Index — RCI)',
      en: 'Reliable Change Index (RCI) Statistical Methodology',
    },
    authorsAndYear: 'Jacobson, N. S., & Truax, P. (1991)',
    title:
      'Clinical significance: A statistical approach to defining meaningful change in psychotherapy research',
    venue: 'Journal of Consulting and Clinical Psychology, 59(1), 12–19',
    url: 'https://pubmed.ncbi.nlm.nih.gov/2002127/',
  },
  {
    id: 16,
    domain: {
      tr: 'Web ve Dokunmatik Ekran Kronometri Doğrulaması',
      en: 'Browser & Touchscreen Timing Mega-Study Validation',
    },
    authorsAndYear: 'Bridges, D., Pitiot, A., MacAskill, M. R., & Peirce, J. W. (2020)',
    title:
      'The timing mega-study: comparing a range of experiment generators, both lab-based and online',
    venue: 'PeerJ, 8, e9414',
    url: 'https://pubmed.ncbi.nlm.nih.gov/33005482/',
  },
  {
    id: 17,
    domain: {
      tr: 'Foveal Sabitleme (Quiet Eye), Anti-Sakkad, Çalışma Belleği ve Rezonans Solunum',
      en: 'Quiet Eye Fixation, Anti-Saccade Control, Spatial N-Back & Resonance Breathing',
    },
    authorsAndYear:
      'Vickers (1996) · Munoz & Everling (2004) · Jaeggi et al. (2008) · Lehrer et al. (2000)',
    title:
      'Visual control in fixation; Voluntary anti-saccade control (Nature Rev Neurosci); Working memory updating (PNAS); Resonant frequency biofeedback',
    venue: 'JEP:HPP 22(2) · Nat Rev Neurosci 5(3) · PNAS 105(19) · Appl Psychophysiol Biofeedback 25(3)',
    url: 'https://pubmed.ncbi.nlm.nih.gov/14976521/',
  },
] as const;
