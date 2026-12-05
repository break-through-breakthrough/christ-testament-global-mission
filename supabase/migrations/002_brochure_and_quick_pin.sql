-- ==============================================================================
-- CHRIST TESTAMENT GLOBAL MISSION — OFFICIAL BROCHURE SEED & MANAGER QUICK PIN
-- ==============================================================================

alter table public.security_settings
  add column if not exists manager_pin_hash text;

-- Update official organization details from Christ Testament Brochure
update public.organization_settings
set
  name = 'CHRIST TESTAMENT GLOBAL MISSION',
  short_name = 'CTGM',
  motto = 'Walk with God, Obey with Humility and Build with Wisdom.',
  vision = 'Revealing the Hidden Victory of Christ Jesus — Moving Beyond Ancient Edges and Boundaries.',
  mission = 'Christ Testament is an interdenominational Gospel-formed evangelical global mission aiming for soul winning, mentorship, and raising remnants with the fear of God. Slogan: I shall not rest until hell is empty and the Son of God is Glorified.',
  core_values = '["Word of God","Prayer and Supplication","Love and Care","Open Clarity"]'::jsonb,
  ministry_history = 'Christ Testament began in April 2022 through a WhatsApp wall, conducting online services and teachings (formerly rooted at Itete Secondary School). The Arch Founder is Ap. Fred Nyongesa.',
  about_text = 'Christ Testament is an interdenominational Gospel-formed evangelical global mission aiming for soul winning, mentorship, and raising remnants with the fear of God.',
  statement_of_faith = 'For there are three that bear witness in heaven: the Father, the Word, and the Holy Spirit; and these three are one (1 John 5:7 NKJV). Saved and accepted in the Beloved through the blood of Jesus Christ (Ephesians 1:6-7; Hebrews 4:15-16).',
  objectives = '["Soul winning and global evangelism","Mentorship and discipleship","Raising remnants with the fear of God","Walking in Word, Prayer, Love & Care, and Open Clarity"]'::jsonb,
  official_email = 'frednyongesa26@gmail.com',
  official_contact_phone = '0742834902',
  physical_location = 'Christ Testament Global Mission (Contact Ap. Fred Nyongesa — Call / SMS / WhatsApp)',
  updated_at = now()
where id = 1;

-- Seed founding scriptures from Brochure (NKJV)
insert into public.scriptures (bible_book, chapter_verse, scripture_text, translation, scripture_date, reflection, is_scheduled)
values
  ('Hebrews', '4:15-16', 'For we do not have a High Priest who cannot sympathize with our weaknesses, but was in all points tempted as we are, yet without sin. Let us therefore come boldly to the throne of grace, that we may obtain mercy and find grace to help in time of need.', 'NKJV', '2026-12-04', 'Official Emblem Scripture — Approaching the throne of grace with humility and boldness.', true),
  ('Ephesians', '1:6-7', 'To the praise of the glory of His grace, by which He made us accepted in the Beloved. In Him we have redemption through His blood, the forgiveness of sins, according to the riches of His grace.', 'NKJV', '2026-12-03', 'Accepted in the Beloved and redeemed by the blood of Christ.', true),
  ('1 John', '5:6-7', 'This is He who came by water and blood—Jesus Christ; not only by water, but by water and blood. And it is the Spirit who bears witness, because the Spirit is truth. For there are three that bear witness in heaven: the Father, the Word, and the Holy Spirit; and these three are one.', 'NKJV', '2026-12-02', 'Grounded in the truth of the Father, the Word, and the Holy Spirit.', true);

-- Seed Praise & Worship Department & Brochure Worship Team
insert into public.departments (name, leader_name, description, rehearsal_schedule, worship_schedule)
values (
  'Praise and Worship Department',
  'Jack Otieno',
  'Leading the congregation in reverent praise and worship under the guidance of the Word of God and the Holy Spirit.',
  'Configured in Leadership Studio',
  'Sunday & Online Services'
) on conflict (name) do nothing;

insert into public.praise_worship_members (full_name, role_instrument, voice_section)
values
  ('Jack Otieno', 'Praise & Worship Coordinator', 'Leadership'),
  ('Prudence Shalom', 'Assistant Praise & Worship', 'Vocals & Coordination'),
  ('Rashid Jomo', 'Instrumentalist', 'Instruments');

-- Seed all 24 Official Group Leaders (personal phone numbers omitted from public contact)
insert into public.leaders (full_name, official_position, hierarchy_rank, department, responsibilities, approved_public_contact)
values
  ('Ap. Fred Nyongesa', 'Director & Arch Founder', 1, 'Executive & Missions', 'Arch Founder and overall Director of Christ Testament Global Mission.', '0742834902 · frednyongesa26@gmail.com'),
  ('Daniel Wanzala', 'Chairman', 2, 'Executive Governance', 'Chairing leadership meetings and coordinating ministry governance.', null),
  ('Robert Olalie', 'Assistant Chairman', 3, 'Executive Governance', 'Assisting the Chairman in ministry administration and coordination.', null),
  ('Getrude Ong''weni', 'Chairlady', 4, 'Executive & Women Fellowship', 'Leading fellowship coordination and women ministry leadership.', null),
  ('Polyne Nekesa', 'Assistant Chairlady', 5, 'Executive & Women Fellowship', 'Supporting fellowship leadership and outreach care.', null),
  ('Mercy Makokha', 'Secretary', 6, 'Secretariat', 'Maintaining official ministry records, minutes, and correspondence.', null),
  ('Gracia Bandi', 'Assistant Secretary', 7, 'Secretariat', 'Assisting with ministry documentation and attendance registers.', null),
  ('Joy Kweyu', 'Treasurer', 8, 'Finance & Stewardship', 'Custodian of ministry collections, expenditure accountability, and stewardship.', null),
  ('Roy Kipyegon', 'Assistant Treasurer', 9, 'Finance & Stewardship', 'Assisting the Treasurer in financial verification and reporting.', null),
  ('Brian Nerima', 'Organizing Secretary', 10, 'Events & Coordination', 'Planning and organizing crusades, conferences, and ministry gatherings.', null),
  ('Vivian Pamba', 'Assistant Organizing Secretary', 11, 'Events & Coordination', 'Supporting event logistics and program scheduling.', null),
  ('Gloria Bandi', 'Mission Coordinator', 12, 'Missions & Evangelism', 'Coordinating evangelistic outreaches and mission deployments.', null),
  ('Paul Mwakha', 'Assistant Mission Coordinator', 13, 'Missions & Evangelism', 'Supporting field evangelism and follow-up of new converts.', null),
  ('Jack Otieno', 'Praise & Worship Coordinator', 14, 'Praise and Worship', 'Leading the Praise and Worship department and worship teams.', null),
  ('Prudence Shalom', 'Assistant Praise & Worship', 15, 'Praise and Worship', 'Assisting worship coordination and choir preparation.', null),
  ('Janes Mng''oni', 'Intercessor', 16, 'Prayer & Intercession', 'Leading the intercessory prayer pillar and prayer watches.', null),
  ('Lois Masitsa', 'Assistant Intercessor', 17, 'Prayer & Intercession', 'Supporting intercessory prayer meetings and prayer care.', null),
  ('Rashid Jomo', 'Instrumentalist', 18, 'Praise and Worship', 'Serving on worship instruments and musical accompaniment.', null),
  ('Euphemia Pamba', 'Hospitality', 19, 'Hospitality & Care', 'Leading hospitality, welcoming visitors, and Love & Care ministry.', null),
  ('Ivon Inyangala', 'Usher', 20, 'Ushering & Protocol', 'Coordinating order, welcoming congregation, and service protocol.', null),
  ('Savior Ogara', 'Assistant Usher', 21, 'Ushering & Protocol', 'Assisting ushering team during fellowships and crusades.', null),
  ('Silvanus Owino', 'Media Lead', 22, 'Media & Communications', 'Overseeing ministry photography, broadcasts, and online platforms.', null),
  ('Caleb Owino', 'Assistant Media', 23, 'Media & Communications', 'Assisting media production, livestreams, and digital outreach.', null),
  ('Sabastian Musumba', 'Welfare', 24, 'Welfare & Compassion', 'Coordinating benevolence, Love & Care, and member welfare support.', null);
