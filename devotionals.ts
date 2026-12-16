import type { DevotionalItem, JainTradition } from '../types/bhavya';

export const APP_IMAGES = {
  heroTemple: '/src/assets/images/hero_jain_temple_1797452405045.jpg',
  palitana: '/src/assets/images/temple_palitana_1797452405443.jpg',
  guruVihar: '/src/assets/images/guru_vihar_walk_1797452404208.jpg',
  sodhAhar: '/src/assets/images/sodh_ahar_thali_1797452406418.jpg',
  liveAarti: '/src/assets/images/temple_aarti_live_1797452406551.jpg',
};

export const DAILY_DEVOTIONALS: DevotionalItem[] = [
  {
    id: 'navkar-mahamantra',
    tradition: 'All',
    title: 'Shri Namokar / Navkar Mahamantra',
    titleHi: 'श्री णमोकार / नवकार महामंत्र',
    category: 'Mantra',
    categoryHi: 'महामंत्र',
    sutraText:
      'णमो अरिहंताणं, णमो सिद्धाणं, णमो आइरियाणं, णमो उवज्झायाणं, णमो लोए सव्वसाहूणं। एसो पंच णमोक्कारो, सव्वपावप्पणासणो। मंगलाणं च सव्वेसिं, पढमं हवइ मंगलं॥',
    transliteration:
      'Namo Arihantanam, Namo Siddhanam, Namo Ayariyanam, Namo Uvajjhayanam, Namo Loe Savvasahunam. Eso Panch Namokkaro, Savvapavappanasano. Mangalanam Cha Savvesim, Padhamam Havai Mangalam.',
    meaning:
      'I bow to the Arihantas, the Siddhas, the Acharyas, the Upadhyayas, and all Sadhus in the universe. This fivefold salutation destroys all karma and is the foremost auspiciousness.',
    meaningHi:
      'अरिहंतों, सिद्धों, आचार्यों, उपाध्यायों और लोक के सभी साधुओं को मेरा नमन। यह पंच परमेष्ठी नमस्कार समस्त पापों का नाश करने वाला और सभी मंगलों में प्रथम मंगल है।',
    tithiNote: 'Daily Morning & Evening Recitation · All Jain Traditions',
    tithiNoteHi: 'दैनिक प्रातः एवं सायं पाठ · समस्त जैन परंपरा',
    choviharTime: 'Before Sunset (approx. 5:48 PM IST)',
    choviharTimeHi: 'सूर्यास्त पूर्व (लगभग सायं ५:४८)',
  },
  // Digambar Devotionals
  {
    id: 'meri-bhavna',
    tradition: 'Digambar',
    title: 'Meri Bhavna (Jugal Kishore Mukhtar)',
    titleHi: 'मेरी भावना (जुगलकिशोर मुख्तार)',
    category: 'Daily Vani',
    categoryHi: 'दैनिक वाणी',
    sutraText:
      'मैत्री भाव जगत में मेरा, सब जीवों से नित्य रहे। दीन दुःखी जीवों पर मेरे, उर से करुणा स्रोत बहे॥ दुर्जन क्रूर कुमार्ग-रतों पर, क्षोभ नहीं मुझको आवे। साम्यभाव रक्खूँ मैं उन पर, ऐसी परिणति हो जावे॥',
    transliteration:
      'Maitri bhava jagat mein mera, sab jivon se nitya rahe. Deen dukhi jivon par mere, ur se karuna srot bahe. Durjan krura kumarg-raton par, kshobh nahin mujhko aave. Samyabhava rakhun main un par, aisi parinati ho jave.',
    meaning:
      'May I ever hold friendship toward every living being in the universe, compassion toward the distressed, equanimity toward those on harsh paths, and joy in witnessing noble virtues.',
    meaningHi:
      'जगत के सभी जीवों के प्रति मेरा नित्य मैत्री भाव रहे, दीन-दुखियों पर हृदय से करुणा बहे और विपरीत आचरण करने वालों के प्रति भी मन में समता भाव बना रहे।',
    tithiNote: 'Digambar Daily Samayik & Evening Stuti',
    tithiNoteHi: 'दिगंबर दैनिक सामायिक एवं सायं स्तुति',
    choviharTime: 'Ratri Bhojan Tyag before Sunset',
    choviharTimeHi: 'सूर्यास्त पूर्व रात्रि भोजन त्याग',
  },
  {
    id: 'tattvartha-moksha-marg',
    tradition: 'Digambar',
    title: 'Tattvartha Sutra — Path of Liberation',
    titleHi: 'तत्त्वार्थ सूत्र — मोक्षमार्ग सूत्र',
    category: 'Sutra',
    categoryHi: 'आगम सूत्र',
    sutraText:
      'सम्यग्दर्शनज्ञानचारित्राणि मोक्षमार्गः। तत्त्वार्थश्रद्धानं सम्यग्दर्शनम्। परस्परोपग्रहो जीवानाम्॥',
    transliteration:
      'Samyag-darshana-jnana-charitrani moksha-margah. Tattvartha-shraddhanam samyag-darshanam. Parasparopagraho jivanam.',
    meaning:
      'Right Faith, Right Knowledge, and Right Conduct together constitute the path to liberation. All souls are meant to render mutual support to one another.',
    meaningHi:
      'सम्यक् दर्शन, सम्यक् ज्ञान और सम्यक् चारित्र—इन तीनों की एकता ही मोक्ष का मार्ग है। सभी जीवों का परस्पर उपकार करना ही सच्चा धर्म है।',
    tithiNote: 'Acharya Umaswami · Digambar Agam Swadhyay',
    tithiNoteHi: 'आचार्य उमास्वामी विरचित · दिगंबर स्वाध्याय',
    choviharTime: 'Morning Abhishek & Shanti Dhara',
    choviharTimeHi: 'प्रातः अभिषेक एवं शांतिधारा',
  },
  {
    id: 'chahdhala-verse',
    tradition: 'Digambar',
    title: 'Chahdhala — Soul Reflection (Pt. Daulatram)',
    titleHi: 'छहढाला — आत्म चिंतन (पं. दौलतराम जी)',
    category: 'Stavan',
    categoryHi: 'स्तोत्र व भजन',
    sutraText:
      'तीन भुवन में सार, वीतराग विज्ञानता। शिव-स्वरूप शिवकार, नमहुँ त्रियोग सम्हारि के॥',
    transliteration:
      'Teen bhuvan mein saar, vitraga vijnanata. Shiva-swarupa shivakar, namahun triyoga samhari ke.',
    meaning:
      'In all three worlds, the essence is dispassionate omniscience (Vitraga Vijnanata). With body, speech, and mind unified, I bow to that pure liberated nature.',
    meaningHi:
      'तीनों लोकों में सारभूत तत्त्व केवल वीतराग विज्ञानता ही है। मन, वचन और काय तीनों योगों को संभालकर मैं इस कल्याणकारी स्वरूप को नमन करता हूँ।',
    tithiNote: 'Digambar Swadhyay · Daily Jinwani Path',
    tithiNoteHi: 'दिगंबर स्वाध्याय · दैनिक जिनवाणी पाठ',
    choviharTime: 'Evening Jinendra Aarti',
    choviharTimeHi: 'सायं जिनेंद्र आरती',
  },
  // Shwetambar Devotionals
  {
    id: 'khamemi-savva-jive',
    tradition: 'Shwetambar',
    title: 'Khamemi Savva Jive (Universal Forgiveness)',
    titleHi: 'खामेमि सव्वजीवे (क्षमापना सूत्र)',
    category: 'Sutra',
    categoryHi: 'प्रतिक्रमण सूत्र',
    sutraText:
      'खामेमि सव्वजीवे, सव्वे जीवा खमंतु मे। मित्ती मे सव्वभूएण, वेरं मज्झं न केणइ॥',
    transliteration:
      'Khamemi Savva Jive, Savve Jiva Khamantu Me. Mitti Me Savvabhuesu, Veram Majjham Na Kenai.',
    meaning:
      'I forgive all living beings, and may all living beings forgive me. My friendship is with all souls, and I harbor enmity toward none.',
    meaningHi:
      'मैं सभी जीवों को क्षमा करता हूँ और सभी जीव मुझे क्षमा करें। मेरा सब प्राणियों से मैत्री भाव है और किसी से कोई वैर नहीं है।',
    tithiNote: 'Shwetambar Pratikraman Sutra · Daily Evening Reflection',
    tithiNoteHi: 'श्वेतांबर प्रतिक्रमण सूत्र · दैनिक सायं चिंतन',
    choviharTime: 'Recite after Sandhya Pratikraman',
    choviharTimeHi: 'संध्या प्रतिक्रमण के पश्चात् पाठ',
  },
  {
    id: 'uvasaggaharam-stotra',
    tradition: 'Shwetambar',
    title: 'Uvasaggaharam Stotra (Lord Parshvanatha)',
    titleHi: 'उवसग्गहरं स्तोत्र (श्री पार्श्वनाथ स्तुति)',
    category: 'Stavan',
    categoryHi: 'स्तवन',
    sutraText:
      'उवसग्गहरं पासं, पासं वंदामि कम्म-घण-मुक्कं। विसहर-विस-निन्नासं, मंगल-कल्लाण-आवासं॥',
    transliteration:
      'Uvasaggaharam Pasam, Pasam Vandami Kamma-ghana-mukkam. Visahara-visa-ninnasam, Mangala-kallana-avasam.',
    meaning:
      'I bow to Lord Parshvanatha, remover of obstacles, free from dense karmic clouds, destroyer of all poison and fear, and abode of auspiciousness.',
    meaningHi:
      'उपसर्गों को हरने वाले, कर्म-समूह से मुक्त, विष के नाशक और मंगल तथा कल्याण के आवास श्री पार्श्वनाथ भगवान को मैं वंदन करता हूँ।',
    tithiNote: 'Composed by Acharya Bhadrabahu Swami',
    tithiNoteHi: 'आचार्य भद्रबाहु स्वामी विरचित',
    choviharTime: 'Morning Snatra Puja & Pakshal',
    choviharTimeHi: 'प्रातः स्नात्र पूजा एवं पक्षाल',
  },
  {
    id: 'chauvihar-pachkhan',
    tradition: 'Shwetambar',
    title: 'Chauvihar Pachkhan (Evening Vow)',
    titleHi: 'चौविहार पच्चक्खाण (रात्रि नियम)',
    category: 'Pachkhan',
    categoryHi: 'पच्चक्खाण',
    sutraText:
      'सूर्यास्त के पश्चात् अन्न एवं जल का पूर्ण त्याग (चौविहार) — सूर्योदय एवं नवकारसी तक।',
    transliteration:
      'Uggae Sure, Navkarsi Paurisi... Chauvihar Pachkhan: abstaining from all food and water from sunset until sunrise.',
    meaning:
      'Observing Chauvihar minimizes nocturnal harm to subtle organisms, purifies digestion, and deepens awareness of Ahimsa.',
    meaningHi:
      'चौविहार व्रत के पालन से रात्रि में सूक्ष्म जीवों की हिंसा से रक्षा होती है, संयम बढ़ता है और अहिंसा के प्रति जागरूकता गहरी होती है।',
    tithiNote: 'Navkarsi: 48 mins after local sunrise',
    tithiNoteHi: 'नवकारसी: स्थानीय सूर्योदय के ४८ मिनट पश्चात्',
    choviharTime: 'Sunset Cutoff · Navkarsi ~7:52 AM',
    choviharTimeHi: 'सूर्यास्त नियम · नवकारसी प्रातः ~७:५२',
  },
  // Shared classic
  {
    id: 'bhaktamar-verse-1',
    tradition: 'All',
    title: 'Bhaktamar Stotra — Verse 1',
    titleHi: 'भक्तामर स्तोत्र — प्रथम श्लोक',
    category: 'Stavan',
    categoryHi: 'स्तोत्र',
    sutraText:
      'भक्तामर-प्रणत-मौलिमणि-प्रभाणामुद्योतकं दलित-पाप-तमो-वितानम्। सम्यक् प्रणम्य जिन-पाद-युगं युगादावालम्बनं भव-जले पततां जनानाम्॥',
    transliteration:
      'Bhaktamara-pranata-maulimani-prabhanam-udyotakam dalita-papa-tamo-vitanam. Samyak pranamya Jina-pada-yugam yugadav-alambanam bhava-jale patatam jananam.',
    meaning:
      'Having bowed reverently to the lotus feet of Lord Rishabhadeva—illuminated by the crown-jewels of celestial beings and dispelling the darkness of karma—the refuge for those crossing the ocean of worldly existence.',
    meaningHi:
      'देवताओं के मुकुटमणियों की प्रभा से देदीप्यमान, पाप रूपी अंधकार को नष्ट करने वाले और संसार सागर में डूबते जीवों के आधार श्री आदिनाथ भगवान के चरण-कमलों को मैं भलीभांति प्रणाम करता हूँ।',
    tithiNote: 'Composed by Acharya Manatunga Suri',
    tithiNoteHi: 'आचार्य मानतुंग विरचित महाकाव्य',
    choviharTime: 'Morning Darshan & Stuti',
    choviharTimeHi: 'प्रातः दर्शन एवं स्तुति',
  },
];

export function getDevotionalsForTradition(
  items: DevotionalItem[],
  tradition: JainTradition
): DevotionalItem[] {
  const matched = items.filter(
    (d) => !d.tradition || d.tradition === 'All' || d.tradition === tradition
  );
  return matched.length > 0 ? matched : items;
}
