import type {
  LeaderItem,
  OrganizationSettings,
  ScriptureItem,
} from './types';

export const DEFAULT_ORGANIZATION_PLACEHOLDER: OrganizationSettings = {
  id: 1,
  name: 'CHRIST TESTAMENT GLOBAL MISSION',
  short_name: 'CTGM',
  motto: 'Walk with God, Obey with Humility and Build with Wisdom.',
  vision: 'Revealing the Hidden Victory of Christ Jesus — Moving Beyond Ancient Edges and Boundaries.',
  mission:
    'Christ Testament is an interdenominational Gospel-formed evangelical global mission aiming for soul winning, mentorship, and raising remnants with the fear of God. Slogan: "I shall not rest until hell is empty and the Son of God is Glorified."',
  core_values: [
    'Word of God',
    'Prayer and Supplication',
    'Love and Care',
    'Open Clarity',
  ],
  ministry_history:
    'Christ Testament began in April 2022 through a WhatsApp wall, conducting online services and teachings (formerly rooted at Itete Secondary School). The Arch Founder is Ap. Fred Nyongesa.',
  about_text:
    'Christ Testament is an interdenominational Gospel-formed evangelical global mission aiming for soul winning, mentorship, and raising remnants with the fear of God.',
  statement_of_faith:
    'For there are three that bear witness in heaven: the Father, the Word, and the Holy Spirit; and these three are one (1 John 5:7 NKJV). Accepted in the Beloved and redeemed through the blood of Christ (Ephesians 1:6-7; Hebrews 4:15-16).',
  objectives: [
    'Soul winning and global evangelism',
    'Mentorship and discipleship',
    'Raising remnants with the fear of God',
    'Walking in Word, Prayer, Love & Care, and Open Clarity',
  ],
  logo_url: null,
  logo_width_px: 44,
  official_email: 'frednyongesa26@gmail.com',
  official_contact_phone: '0742834902',
  physical_location: 'Christ Testament Global Mission (Contact Ap. Fred Nyongesa — Call / SMS / WhatsApp)',
  service_times: [],
  social_links: {
    youtube: '',
    facebook: '',
    whatsapp_channel: '',
    instagram: '',
  },
  mpesa_config: {
    paybill_number: '',
    paybill_account_label: '',
    till_number: '',
    till_name: 'Christ Testament Global Mission',
    treasurer_name: 'Joy Kweyu (Treasurer) · Roy Kipyegon (Ass. Treasurer)',
    treasurer_public_payment_number: '',
    treasurer_number_approved_public: false,
    other_methods: '',
  },
  app_config: {
    app_name: 'Christ Testament Global Mission App',
    android_app_url: 'https://drive.google.com/file/d/1UDBJTr0KzxK5VBpxb1TZZi3F4EqIRQSF/view?usp=drivesdk',
    ios_app_url: '',
    website_fallback_enabled: true,
  },
  theme_config: {
    mode: 'light',
    primary: '#1E293B',
    secondary: '#8B6F3E',
    accent: '#8B6F3E',
    background: '#FAF9F6',
    surface: '#FFFFFF',
    text: '#18181B',
    navigation: '#161E2E',
    buttons: '#1E293B',
    footer: '#111827',
    font_scale: 'standard',
  },
  section_visibility: {
    scriptures: 'published',
    events: 'published',
    projects: 'published',
    sermons: 'published',
    media: 'published',
    updates: 'published',
    impact: 'published',
    leaders: 'published',
    giving: 'published',
  },
};

export const BROCHURE_FALLBACK_SCRIPTURES: ScriptureItem[] = [
  {
    id: 'brochure-sc-1',
    bible_book: 'Hebrews',
    chapter_verse: '4:15-16',
    scripture_text:
      'For we do not have a High Priest who cannot sympathize with our weaknesses, but was in all points tempted as we are, yet without sin. Let us therefore come boldly to the throne of grace, that we may obtain mercy and find grace to help in time of need.',
    translation: 'NKJV',
    copyright_notice: 'Scripture taken from the New King James Version®.',
    scripture_date: '2026-12-04',
    reflection: 'Official Emblem Scripture — Approaching the throne of grace with humility and boldness.',
    is_scheduled: true,
  },
  {
    id: 'brochure-sc-2',
    bible_book: 'Ephesians',
    chapter_verse: '1:6-7',
    scripture_text:
      'To the praise of the glory of His grace, by which He made us accepted in the Beloved. In Him we have redemption through His blood, the forgiveness of sins, according to the riches of His grace.',
    translation: 'NKJV',
    copyright_notice: 'Scripture taken from the New King James Version®.',
    scripture_date: '2026-12-03',
    reflection: 'Accepted in the Beloved and redeemed through the blood of Christ.',
    is_scheduled: true,
  },
  {
    id: 'brochure-sc-3',
    bible_book: '1 John',
    chapter_verse: '5:6-7',
    scripture_text:
      'This is He who came by water and blood—Jesus Christ; not only by water, but by water and blood. And it is the Spirit who bears witness, because the Spirit is truth. For there are three that bear witness in heaven: the Father, the Word, and the Holy Spirit; and these three are one.',
    translation: 'NKJV',
    copyright_notice: 'Scripture taken from the New King James Version®.',
    scripture_date: '2026-12-02',
    reflection: 'Grounded in the truth of the Father, the Word, and the Holy Spirit.',
    is_scheduled: true,
  },
];

// Personal phone numbers of leaders are NEVER included in public defaults;
// only Ap. Fred Nyongesa's official contact for further information is shown publicly.
export const BROCHURE_FALLBACK_LEADERS: LeaderItem[] = [
  { id: 'bl-1', full_name: 'Ap. Fred Nyongesa', official_position: 'Director & Arch Founder', hierarchy_rank: 1, department: 'Executive & Missions', responsibilities: 'Arch Founder and overall Director of Christ Testament Global Mission.', approved_public_contact: '0742834902 · frednyongesa26@gmail.com', is_active: true },
  { id: 'bl-2', full_name: 'Daniel Wanzala', official_position: 'Chairman', hierarchy_rank: 2, department: 'Executive Governance', responsibilities: 'Chairing leadership meetings and coordinating ministry governance.', is_active: true },
  { id: 'bl-3', full_name: 'Robert Olalie', official_position: 'Assistant Chairman', hierarchy_rank: 3, department: 'Executive Governance', responsibilities: 'Assisting the Chairman in ministry administration and coordination.', is_active: true },
  { id: 'bl-4', full_name: "Getrude Ong'weni", official_position: 'Chairlady', hierarchy_rank: 4, department: 'Executive & Fellowship', responsibilities: 'Leading fellowship coordination and women ministry leadership.', is_active: true },
  { id: 'bl-5', full_name: 'Polyne Nekesa', official_position: 'Assistant Chairlady', hierarchy_rank: 5, department: 'Executive & Fellowship', responsibilities: 'Supporting fellowship leadership and outreach care.', is_active: true },
  { id: 'bl-6', full_name: 'Mercy Makokha', official_position: 'Secretary', hierarchy_rank: 6, department: 'Secretariat', responsibilities: 'Maintaining official ministry records, minutes, and correspondence.', is_active: true },
  { id: 'bl-7', full_name: 'Gracia Bandi', official_position: 'Assistant Secretary', hierarchy_rank: 7, department: 'Secretariat', responsibilities: 'Assisting with ministry documentation and attendance registers.', is_active: true },
  { id: 'bl-8', full_name: 'Joy Kweyu', official_position: 'Treasurer', hierarchy_rank: 8, department: 'Finance & Stewardship', responsibilities: 'Custodian of ministry collections, expenditure accountability, and stewardship.', is_active: true },
  { id: 'bl-9', full_name: 'Roy Kipyegon', official_position: 'Assistant Treasurer', hierarchy_rank: 9, department: 'Finance & Stewardship', responsibilities: 'Assisting the Treasurer in financial verification and reporting.', is_active: true },
  { id: 'bl-10', full_name: 'Brian Nerima', official_position: 'Organizing Secretary', hierarchy_rank: 10, department: 'Events & Coordination', responsibilities: 'Planning and organizing crusades, conferences, and ministry gatherings.', is_active: true },
  { id: 'bl-11', full_name: 'Vivian Pamba', official_position: 'Assistant Organizing Secretary', hierarchy_rank: 11, department: 'Events & Coordination', responsibilities: 'Supporting event logistics and program scheduling.', is_active: true },
  { id: 'bl-12', full_name: 'Gloria Bandi', official_position: 'Mission Coordinator', hierarchy_rank: 12, department: 'Missions & Evangelism', responsibilities: 'Coordinating evangelistic outreaches and mission deployments.', is_active: true },
  { id: 'bl-13', full_name: 'Paul Mwakha', official_position: 'Assistant Mission Coordinator', hierarchy_rank: 13, department: 'Missions & Evangelism', responsibilities: 'Supporting field evangelism and follow-up of new converts.', is_active: true },
  { id: 'bl-14', full_name: 'Jack Otieno', official_position: 'Praise & Worship Coordinator', hierarchy_rank: 14, department: 'Praise and Worship', responsibilities: 'Leading the Praise and Worship department and worship teams.', is_active: true },
  { id: 'bl-15', full_name: 'Prudence Shalom', official_position: 'Assistant Praise & Worship', hierarchy_rank: 15, department: 'Praise and Worship', responsibilities: 'Assisting worship coordination and choir preparation.', is_active: true },
  { id: 'bl-16', full_name: "Janes Mng'oni", official_position: 'Intercessor', hierarchy_rank: 16, department: 'Prayer & Intercession', responsibilities: 'Leading the intercessory prayer pillar and prayer watches.', is_active: true },
  { id: 'bl-17', full_name: 'Lois Masitsa', official_position: 'Assistant Intercessor', hierarchy_rank: 17, department: 'Prayer & Intercession', responsibilities: 'Supporting intercessory prayer meetings and prayer care.', is_active: true },
  { id: 'bl-18', full_name: 'Rashid Jomo', official_position: 'Instrumentalist', hierarchy_rank: 18, department: 'Praise and Worship', responsibilities: 'Serving on worship instruments and musical accompaniment.', is_active: true },
  { id: 'bl-19', full_name: 'Euphemia Pamba', official_position: 'Hospitality', hierarchy_rank: 19, department: 'Hospitality & Care', responsibilities: 'Leading hospitality, welcoming visitors, and Love & Care ministry.', is_active: true },
  { id: 'bl-20', full_name: 'Ivon Inyangala', official_position: 'Usher', hierarchy_rank: 20, department: 'Ushering & Protocol', responsibilities: 'Coordinating order, welcoming congregation, and service protocol.', is_active: true },
  { id: 'bl-21', full_name: 'Savior Ogara', official_position: 'Assistant Usher', hierarchy_rank: 21, department: 'Ushering & Protocol', responsibilities: 'Assisting ushering team during fellowships and crusades.', is_active: true },
  { id: 'bl-22', full_name: 'Silvanus Owino', official_position: 'Media Lead', hierarchy_rank: 22, department: 'Media & Communications', responsibilities: 'Overseeing ministry photography, broadcasts, and online platforms.', is_active: true },
  { id: 'bl-23', full_name: 'Caleb Owino', official_position: 'Assistant Media', hierarchy_rank: 23, department: 'Media & Communications', responsibilities: 'Assisting media production, livestreams, and digital outreach.', is_active: true },
  { id: 'bl-24', full_name: 'Sabastian Musumba', official_position: 'Welfare', hierarchy_rank: 24, department: 'Welfare & Compassion', responsibilities: 'Coordinating benevolence, Love & Care, and member welfare support.', is_active: true },
];

export const BROCHURE_FALLBACK_WORSHIP_MEMBERS = [
  { id: 'bwm-1', full_name: 'Jack Otieno', role_instrument: 'Praise & Worship Coordinator', voice_section: 'Leadership' },
  { id: 'bwm-2', full_name: 'Prudence Shalom', role_instrument: 'Assistant Praise & Worship', voice_section: 'Vocals & Coordination' },
  { id: 'bwm-3', full_name: 'Rashid Jomo', role_instrument: 'Instrumentalist', voice_section: 'Instruments' },
];

export function formatKES(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  return `KES ${num.toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}
