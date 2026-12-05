import type { ScriptureItem, SermonItem } from './types';

export interface DailyEntrySeed {
  theme: string;
  bible_book: string;
  chapter_verse: string;
  scripture_text: string;
  reflection: string;
  sermon_title: string;
  sermon_summary: string;
  sermon_notes: string;
  category: string;
}

const CURATED_DAILY_THEMES: DailyEntrySeed[] = [
  {
    theme: 'Walk With God',
    bible_book: 'Micah',
    chapter_verse: '6:8',
    scripture_text:
      'He hath shewed thee, O man, what is good; and what doth the LORD require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?',
    reflection: 'True ministry begins in daily communion and humble obedience before the Lord.',
    sermon_title: 'Walking Humbly With God Every Morning',
    sermon_summary: 'Three marks of a believer rooted in justice, mercy, and daily humility.',
    sermon_notes: '1. Seek justice in character. 2. Extend mercy in fellowship. 3. Walk humbly in secret prayer.',
    category: 'Morning Word',
  },
  {
    theme: 'The Great Commission',
    bible_book: 'Matthew',
    chapter_verse: '28:19-20',
    scripture_text:
      'Go ye therefore, and teach all nations, baptizing them in the name of the Father, and of the Son, and of the Holy Ghost: Teaching them to observe all things whatsoever I have commanded you: and, lo, I am with you alway, even unto the end of the world. Amen.',
    reflection: 'Every morning invites us to be faithful witnesses of Christ in word and deed.',
    sermon_title: 'Witnessing With Courage and Promise',
    sermon_summary: 'Christ equips and accompanies every disciple sent into the harvest field.',
    sermon_notes: '1. The command to go. 2. The call to disciple. 3. The assurance of Christ’s presence.',
    category: 'Missions & Evangelism',
  },
  {
    theme: 'Light of the Word',
    bible_book: 'Psalms',
    chapter_verse: '119:105',
    scripture_text: 'Thy word is a lamp unto my feet, and a light unto my path.',
    reflection: 'Before stepping into the duties of the day, let Scripture illuminate each decision.',
    sermon_title: 'Guided Step by Step by Scripture',
    sermon_summary: 'Why daily meditation anchors our decisions in a changing world.',
    sermon_notes: '1. Light for today’s step. 2. Clarity for tomorrow’s path. 3. Steadfast obedience.',
    category: 'Bible Teaching',
  },
  {
    theme: 'Building With Wisdom',
    bible_book: 'Proverbs',
    chapter_verse: '24:3-4',
    scripture_text:
      'Through wisdom is an house builded; and by understanding it is established: And by knowledge shall the chambers be filled with all precious and pleasant riches.',
    reflection: 'Lasting spiritual houses and churches are built through godly wisdom and integrity.',
    sermon_title: 'Build With Wisdom and Understanding',
    sermon_summary: 'Laying enduring foundations in families, departments, and local assemblies.',
    sermon_notes: '1. Seek wisdom from above. 2. Establish order through understanding. 3. Steward spiritual fruit.',
    category: 'Christian Living',
  },
  {
    theme: 'Renewed Morning Mercies',
    bible_book: 'Lamentations',
    chapter_verse: '3:22-23',
    scripture_text:
      'It is of the LORD’s mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness.',
    reflection: 'Each sunrise brings fresh mercy, strength, and faithfulness from our Heavenly Father.',
    sermon_title: 'New Mercies for a New Day',
    sermon_summary: 'Resting in God’s unfailing compassion at the start of every morning.',
    sermon_notes: '1. Remember yesterday’s preservation. 2. Receive today’s compassion. 3. Proclaim His faithfulness.',
    category: 'Morning Word',
  },
  {
    theme: 'Trust and Guidance',
    bible_book: 'Proverbs',
    chapter_verse: '3:5-6',
    scripture_text:
      'Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths.',
    reflection: 'Surrender personal anxiety today and acknowledge God in every plan.',
    sermon_title: 'Undivided Trust in the Lord',
    sermon_summary: 'Trading self-reliance for Spirit-directed clarity across every sphere of life.',
    sermon_notes: '1. Wholehearted trust. 2. Humility before God’s wisdom. 3. Straight paths promised.',
    category: 'Faith & Obedience',
  },
  {
    theme: 'Mind of Humility',
    bible_book: 'Philippians',
    chapter_verse: '2:5-8',
    scripture_text:
      'Let this mind be in you, which was also in Christ Jesus: Who, being in the form of God, thought it not robbery to be equal with God: But made himself of no reputation, and took upon him the form of a servant.',
    reflection: 'Christlike leadership is measured by servant-hearted humility.',
    sermon_title: 'Obey With Humility',
    sermon_summary: 'Following the pattern of Jesus Christ in sacrificial service to the church.',
    sermon_notes: '1. Empty pride. 2. Embrace servant ministry. 3. Honour God in obedience.',
    category: 'Leadership & Service',
  },
  {
    theme: 'Wait Upon the Lord',
    bible_book: 'Isaiah',
    chapter_verse: '40:31',
    scripture_text:
      'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.',
    reflection: 'Time spent waiting in prayer renews spiritual stamina for lifelong mission.',
    sermon_title: 'Renewed Strength in Prayer',
    sermon_summary: 'Overcoming weariness by lingering in the presence of God.',
    sermon_notes: '1. Wait patiently in worship. 2. Exchange weakness for strength. 3. Persevere without fainting.',
    category: 'Prayer & Revival',
  },
  {
    theme: 'Seek First the Kingdom',
    bible_book: 'Matthew',
    chapter_verse: '6:33',
    scripture_text:
      'But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you.',
    reflection: 'Put the Kingdom of God at the center of your priorities this morning.',
    sermon_title: 'Kingdom Priorities First',
    sermon_summary: 'Aligning time, resources, and ambition with eternal Kingdom purpose.',
    sermon_notes: '1. Guard daily devotion. 2. Pursue righteousness. 3. Trust God’s provision.',
    category: 'Discipleship',
  },
  {
    theme: 'Boldness in the Gospel',
    bible_book: 'Romans',
    chapter_verse: '1:16',
    scripture_text:
      'For I am not ashamed of the gospel of Christ: for it is the power of God unto salvation to every one that believeth.',
    reflection: 'The Gospel remains God’s transforming power for every heart and community.',
    sermon_title: 'Unashamed of the Gospel',
    sermon_summary: 'Preaching Christ with conviction, clarity, and compassion.',
    sermon_notes: '1. Confidence in the message. 2. Salvation by faith. 3. Open doors for mission.',
    category: 'Missions & Evangelism',
  },
  {
    theme: 'Abiding in Christ',
    bible_book: 'John',
    chapter_verse: '15:5',
    scripture_text:
      'I am the vine, ye are the branches: He that abideth in me, and I in him, the same bringeth forth much fruit: for without me ye can do nothing.',
    reflection: 'Fruitful ministry flows strictly from unbroken union with Christ.',
    sermon_title: 'Abiding in the True Vine',
    sermon_summary: 'Why spiritual fruit depends on intimacy with Jesus rather than human striving.',
    sermon_notes: '1. Stay connected to Christ. 2. Receive His pruning. 3. Bear enduring fruit.',
    category: 'Discipleship',
  },
  {
    theme: 'Peace Through Prayer',
    bible_book: 'Philippians',
    chapter_verse: '4:6-7',
    scripture_text:
      'Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God. And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.',
    reflection: 'Bring every care to the throne of grace with thanksgiving today.',
    sermon_title: 'Guarded by the Peace of God',
    sermon_summary: 'Replacing worry with thankful intercession.',
    sermon_notes: '1. Refuse anxious fear. 2. Pray with thanksgiving. 3. Receive peace that guards the mind.',
    category: 'Prayer & Revival',
  },
  {
    theme: 'Faithful in Little',
    bible_book: 'Luke',
    chapter_verse: '16:10',
    scripture_text:
      'He that is faithful in that which is least is faithful also in much: and he that is unjust in the least is unjust also in much.',
    reflection: 'Integrity in quiet daily responsibilities prepares us for greater stewardship.',
    sermon_title: 'Stewardship of Everyday Faithfulness',
    sermon_summary: 'Honoring God in small tasks, finances, and hidden service.',
    sermon_notes: '1. Value small assignments. 2. Practice integrity. 3. Grow into greater trust.',
    category: 'Leadership & Service',
  },
  {
    theme: 'Steadfast in Labor',
    bible_book: '1 Corinthians',
    chapter_verse: '15:58',
    scripture_text:
      'Therefore, my beloved brethren, be ye stedfast, unmoveable, always abounding in the work of the Lord, forasmuch as ye know that your labour is not in vain in the Lord.',
    reflection: 'No quiet prayer, visit, or service done for Christ is ever wasted.',
    sermon_title: 'Steadfast in the Lord’s Work',
    sermon_summary: 'Encouragement for believers and church workers to remain faithful.',
    sermon_notes: '1. Stand firm in truth. 2. Abound in service. 3. Remember eternal reward.',
    category: 'Christian Living',
  },
  {
    theme: 'Heart of Worship',
    bible_book: 'Psalms',
    chapter_verse: '95:1-2',
    scripture_text:
      'O come, let us sing unto the LORD: let us make a joyful noise to the rock of our salvation. Let us come before his presence with thanksgiving, and make a joyful noise unto him with psalms.',
    reflection: 'Begin the morning with grateful praise to the Rock of our salvation.',
    sermon_title: 'Entering His Presence With Thanksgiving',
    sermon_summary: 'Cultivating reverence and joyful praise in personal and corporate worship.',
    sermon_notes: '1. Praise the Rock of Salvation. 2. Offer thanksgiving. 3. Bow in reverent worship.',
    category: 'Worship & Praise',
  },
  {
    theme: 'Armor of God',
    bible_book: 'Ephesians',
    chapter_verse: '6:10-11',
    scripture_text:
      'Finally, my brethren, be strong in the Lord, and in the power of his might. Put on the whole armour of God, that ye may be able to stand against the wiles of the devil.',
    reflection: 'Stand clothed in truth, righteousness, faith, and the Word of God today.',
    sermon_title: 'Standing Strong in the Lord’s Might',
    sermon_summary: 'Spiritual vigilance through the full armour provided in Christ.',
    sermon_notes: '1. Draw strength from the Lord. 2. Put on truth and righteousness. 3. Pray always in the Spirit.',
    category: 'Prayer & Revival',
  },
  {
    theme: 'Living Sacrifices',
    bible_book: 'Romans',
    chapter_verse: '12:1-2',
    scripture_text:
      'I beseech you therefore, brethren, by the mercies of God, that ye present your bodies a living sacrifice, holy, acceptable unto God, which is your reasonable service. And be not conformed to this world: but be ye transformed by the renewing of your mind.',
    reflection: 'Let the Holy Spirit renew your thoughts and consecrate your day to God.',
    sermon_title: 'Consecrated Lives and Renewed Minds',
    sermon_summary: 'Walking apart from worldly conformity through daily renewal in Scripture.',
    sermon_notes: '1. Present yourself to God. 2. Renew the mind daily. 3. Discern God’s good will.',
    category: 'Holiness & Consecration',
  },
  {
    theme: 'Strength and Courage',
    bible_book: 'Joshua',
    chapter_verse: '1:8-9',
    scripture_text:
      'This book of the law shall not depart out of thy mouth; but thou shalt meditate therein day and night... Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.',
    reflection: 'Courage grows directly out of meditating on God’s Word day and night.',
    sermon_title: 'Meditation That Produces Courage',
    sermon_summary: 'Joshua’s secret for fearless leadership and fruitful mission.',
    sermon_notes: '1. Keep Scripture on your lips. 2. Meditate day and night. 3. Walk in fearless obedience.',
    category: 'Bible Teaching',
  },
  {
    theme: 'One Body in Unity',
    bible_book: 'Ephesians',
    chapter_verse: '4:3',
    scripture_text:
      'Endeavouring to keep the unity of the Spirit in the bond of peace.',
    reflection: 'Guard peace, humility, and mutual love across every fellowship and church.',
    sermon_title: 'Preserving Spirit-Led Unity',
    sermon_summary: 'How believers strengthen Christ’s church through patience and peace.',
    sermon_notes: '1. Practice gentleness. 2. Bear with one another in love. 3. Guard unity in peace.',
    category: 'Christian Living',
  },
  {
    theme: 'Wisdom From Above',
    bible_book: 'James',
    chapter_verse: '1:5',
    scripture_text:
      'If any of you lack wisdom, let him ask of God, that giveth to all men liberally, and upbraideth not; and it shall be given him.',
    reflection: 'Never make major ministry or family steps without asking God for wisdom first.',
    sermon_title: 'Asking the Generous Giver for Wisdom',
    sermon_summary: 'God delights to grant discernment to those who ask in faith.',
    sermon_notes: '1. Recognize your need. 2. Ask in unwavering faith. 3. Act on godly wisdom.',
    category: 'Bible Teaching',
  },
  {
    theme: 'The Good Shepherd',
    bible_book: 'Psalms',
    chapter_verse: '23:1-3',
    scripture_text:
      'The LORD is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters. He restoreth my soul.',
    reflection: 'The Good Shepherd restores weary souls and leads us along paths of righteousness.',
    sermon_title: 'Restored by the Good Shepherd',
    sermon_summary: 'Provision, rest, and spiritual direction under the care of Jesus.',
    sermon_notes: '1. Quiet rest in His care. 2. Soul restoration. 3. Guidance for His name’s sake.',
    category: 'Morning Word',
  },
  {
    theme: 'Workers of the Word',
    bible_book: '2 Timothy',
    chapter_verse: '2:15',
    scripture_text:
      'Study to shew thyself approved unto God, a workman that needeth not to be ashamed, rightly dividing the word of truth.',
    reflection: 'Handle God’s Word with diligence, reverence, and accuracy.',
    sermon_title: 'Rightly Dividing the Word of Truth',
    sermon_summary: 'Calling every leader and believer to careful, prayerful Bible study.',
    sermon_notes: '1. Seek God’s approval first. 2. Study diligently. 3. Teach sound doctrine.',
    category: 'Bible Teaching',
  },
  {
    theme: 'Love in Action',
    bible_book: '1 John',
    chapter_verse: '3:18',
    scripture_text:
      'My little children, let us not love in word, neither in tongue; but in deed and in truth.',
    reflection: 'Let sincere Christian compassion be visible in practical kindness today.',
    sermon_title: 'Love That Acts in Truth',
    sermon_summary: 'Turning sincere confession into tangible care for neighbours and believers.',
    sermon_notes: '1. Compassion anchored in truth. 2. Practical generosity. 3. Authentic witness.',
    category: 'Christian Living',
  },
  {
    theme: 'A House Built on the Rock',
    bible_book: 'Matthew',
    chapter_verse: '7:24',
    scripture_text:
      'Therefore whosoever heareth these sayings of mine, and doeth them, I will liken him unto a wise man, which built his house upon a rock.',
    reflection: 'Hearing sermons brings blessing only when joined with prompt obedience.',
    sermon_title: 'Hearing and Doing Christ’s Word',
    sermon_summary: 'Why obedience to Jesus anchors believers against life’s storms.',
    sermon_notes: '1. Hear attentively. 2. Obey promptly. 3. Stand firm when trials come.',
    category: 'Discipleship',
  },
  {
    theme: 'Clean Heart and Right Spirit',
    bible_book: 'Psalms',
    chapter_verse: '51:10',
    scripture_text:
      'Create in me a clean heart, O God; and renew a right spirit within me.',
    reflection: 'Pray for purity of motive and tenderness toward the Holy Spirit today.',
    sermon_title: 'Purity of Heart Before the Lord',
    sermon_summary: 'Daily repentance as the doorway to genuine spiritual renewal.',
    sermon_notes: '1. Honest confession. 2. Cleansing grace. 3. A steadfast spirit restored.',
    category: 'Holiness & Consecration',
  },
  {
    theme: 'Wait on God’s Timing',
    bible_book: 'Psalms',
    chapter_verse: '27:14',
    scripture_text:
      'Wait on the LORD: be of good courage, and he shall strengthen thine heart: wait, I say, on the LORD.',
    reflection: 'Patience in God’s timing protects us from rushing ahead of His will.',
    sermon_title: 'Courage While Waiting on the Lord',
    sermon_summary: 'Strengthening your heart through steadfast confidence in God.',
    sermon_notes: '1. Patience in trial. 2. Courage in faith. 3. Inner strength renewed.',
    category: 'Morning Word',
  },
  {
    theme: 'Salt and Light',
    bible_book: 'Matthew',
    chapter_verse: '5:16',
    scripture_text:
      'Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven.',
    reflection: 'May our conduct at home, work, and church point others directly to Christ.',
    sermon_title: 'Shining for the Father’s Glory',
    sermon_summary: 'Living visibly upright lives that honour God in every community.',
    sermon_notes: '1. Integrity in daily speech. 2. Excellence in good works. 3. Glory returned to God.',
    category: 'Missions & Evangelism',
  },
  {
    theme: 'All Things Through Christ',
    bible_book: 'Philippians',
    chapter_verse: '4:13',
    scripture_text:
      'I can do all things through Christ which strengtheneth me.',
    reflection: 'Whatever tasks stand before you today, lean on the sufficient strength of Christ.',
    sermon_title: 'Strengthened for Every Assignment',
    sermon_summary: 'Contentment and endurance supplied by Jesus Christ.',
    sermon_notes: '1. Rely on Christ’s sufficiency. 2. Remain content in all seasons. 3. Finish your assignment.',
    category: 'Faith & Obedience',
  },
  {
    theme: 'Run With Endurance',
    bible_book: 'Hebrews',
    chapter_verse: '12:1-2',
    scripture_text:
      'Let us lay aside every weight, and the sin which doth so easily beset us, and let us run with patience the race that is set before us, Looking unto Jesus the author and finisher of our faith.',
    reflection: 'Keep your eyes fixed squarely on Jesus, who both began and completes our faith.',
    sermon_title: 'Looking Unto Jesus in the Race',
    sermon_summary: 'Laying aside hindrances to run the Christian race with steady endurance.',
    sermon_notes: '1. Cast off needless weights. 2. Run with perseverance. 3. Fix your eyes on Jesus.',
    category: 'Discipleship',
  },
  {
    theme: 'Abundant Grace',
    bible_book: '2 Corinthians',
    chapter_verse: '12:9',
    scripture_text:
      'And he said unto me, My grace is sufficient for thee: for my strength is made perfect in weakness.',
    reflection: 'Even in human frailty, God’s grace supplies everything needed for faithfulness.',
    sermon_title: 'His Sufficient Grace in Weakness',
    sermon_summary: 'Discovering Christ’s strength precisely where our own limits appear.',
    sermon_notes: '1. Boast in Christ’s power. 2. Trust His sufficient grace. 3. Serve without discouragement.',
    category: 'Morning Word',
  },
];

export function getNairobiToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function addDays(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function dayIndexFromAnchor(dateStr: string, anchorStr = '2026-12-05'): number {
  const [y1, m1, d1] = anchorStr.split('-').map(Number);
  const [y2, m2, d2] = dateStr.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((utc2 - utc1) / 86_400_000);
}

export function getDailyPlanForDate(dateStr: string): {
  scripture: ScriptureItem;
  sermon: SermonItem;
} {
  const diff = dayIndexFromAnchor(dateStr);
  const len = CURATED_DAILY_THEMES.length;
  const idx = ((diff % len) + len) % len;
  const cycleNum = Math.floor(Math.max(0, diff) / len) + 1;
  const seed = CURATED_DAILY_THEMES[idx];

  const scripture: ScriptureItem = {
    id: `auto-sc-${dateStr}`,
    bible_book: seed.bible_book,
    chapter_verse: seed.chapter_verse,
    scripture_text: seed.scripture_text,
    translation: 'KJV',
    copyright_notice: 'Public Domain (King James Version)',
    scripture_date: dateStr,
    reflection: `${seed.theme} — ${seed.reflection}`,
    is_scheduled: true,
  };

  const sermon: SermonItem = {
    id: `auto-sr-${dateStr}`,
    title: cycleNum > 1 ? `${seed.sermon_title} (Year ${Math.min(3, Math.ceil((Math.max(0, diff) + 1) / 365))})` : seed.sermon_title,
    preacher: 'Ap. Fred Nyongesa & CTGM Pastoral Team',
    sermon_date: dateStr,
    bible_reference: `${seed.bible_book} ${seed.chapter_verse} (KJV)`,
    description: seed.sermon_summary,
    sermon_notes: `${seed.sermon_notes}\n\nDaily Scripture Reading: ${seed.bible_book} ${seed.chapter_verse} — "${seed.scripture_text}"`,
    category: seed.category,
  };

  return { scripture, sermon };
}

export function generateThreeYearSchedule(startDate = '2026-12-05', totalDays = 1095) {
  const scriptures: Array<{
    bible_book: string;
    chapter_verse: string;
    scripture_text: string;
    translation: string;
    copyright_notice: string;
    scripture_date: string;
    reflection: string;
    is_scheduled: boolean;
  }> = [];

  const sermons: Array<{
    title: string;
    preacher: string;
    sermon_date: string;
    bible_reference: string;
    description: string;
    sermon_notes: string;
    category: string;
  }> = [];

  for (let i = 0; i < totalDays; i++) {
    const dateStr = addDays(startDate, i);
    const { scripture, sermon } = getDailyPlanForDate(dateStr);
    scriptures.push({
      bible_book: scripture.bible_book,
      chapter_verse: scripture.chapter_verse,
      scripture_text: scripture.scripture_text,
      translation: scripture.translation,
      copyright_notice: scripture.copyright_notice || 'Public Domain (KJV)',
      scripture_date: scripture.scripture_date,
      reflection: scripture.reflection || '',
      is_scheduled: true,
    });
    sermons.push({
      title: sermon.title,
      preacher: sermon.preacher,
      sermon_date: sermon.sermon_date,
      bible_reference: sermon.bible_reference || '',
      description: sermon.description || '',
      sermon_notes: sermon.sermon_notes || '',
      category: sermon.category,
    });
  }

  return { scriptures, sermons };
}

export function buildRecentFallbackFeed(todayStr: string = getNairobiToday(), days = 14) {
  const scriptures: ScriptureItem[] = [];
  const sermons: SermonItem[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(todayStr, -i);
    const plan = getDailyPlanForDate(d);
    scriptures.push(plan.scripture);
    sermons.push(plan.sermon);
  }
  return { scriptures, sermons };
}
