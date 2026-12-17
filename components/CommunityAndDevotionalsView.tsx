import React, { useEffect, useState } from 'react';
import { BookOpen, MessageSquare, Send, Sparkles } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getTraditionTerms, UI_COPY } from '../data/localization';
import type {
  AppLanguage,
  ChatChannel,
  ChatMessage,
  DevotionalItem,
  JainTradition,
} from '../types/bhavya';

interface Props {
  devotionals: DevotionalItem[];
  tradition: JainTradition;
  language: AppLanguage;
  messages: ChatMessage[];
  wsConnected: boolean;
  userUid: string | null;
  userName: string;
  userEmailVerified: boolean;
  onRequireAuth: () => void;
  onSendChatSocket: (msg: ChatMessage) => void;
}


const TIRTHANKARS = [
  'आदिनाथ', 'अजितनाथ', 'संभवनाथ', 'अभिनंदननाथ', 'सुमतिनाथ', 'पद्मप्रभ',
  'सुपार्श्वनाथ', 'चंद्रप्रभ', 'पुष्पदंत', 'शीतलनाथ', 'श्रेयांसनाथ', 'वासुपूज्य',
  'विमलनाथ', 'अनंतनाथ', 'धर्मनाथ', 'शांतिनाथ', 'कुंथुनाथ', 'अरनाथ',
  'मल्लिनाथ', 'मुनिसुव्रतनाथ', 'नमिनाथ', 'नेमिनाथ', 'पार्श्वनाथ', 'महावीर स्वामी'

];

const TIRTHANKAR_DETAILS = [
  { name: 'आदिनाथ', en: 'Rishabhdev / Adinath', symbol: 'वृषभ (बैल)', emoji: '🐂' },
  { name: 'अजितनाथ', en: 'Ajitnath', symbol: 'हाथी', emoji: '🐘' },
  { name: 'संभवनाथ', en: 'Sambhavnath', symbol: 'घोड़ा', emoji: '🐎' },
  { name: 'अभिनंदननाथ', en: 'Abhinandan', symbol: 'बन्दर', emoji: '🐒' },
  { name: 'सुमतिनाथ', en: 'Sumatinath', symbol: 'चकवा', emoji: '🦆' },
  { name: 'पद्मप्रभ', en: 'Padmaprabhu', symbol: 'कमल', emoji: '🪷' },
  { name: 'सुपार्श्वनाथ', en: 'Suparshvanath', symbol: 'स्वस्तिक', emoji: '卐' },
  { name: 'चंद्रप्रभ', en: 'Chandraprabhu', symbol: 'चन्द्रमा', emoji: '🌙' },
  { name: 'पुष्पदंत', en: 'Pushpadanta / Suvidhinath', symbol: 'मगर', emoji: '🐊' },
  { name: 'शीतलनाथ', en: 'Shitalnath', symbol: 'कल्पवृक्ष', emoji: '🌳' },
  { name: 'श्रेयांसनाथ', en: 'Shreyansnath', symbol: 'गैंडा', emoji: '🦏' },
  { name: 'वासुपूज्य', en: 'Vasupujya', symbol: 'भैंसा', emoji: '🐃' },
  { name: 'विमलनाथ', en: 'Vimalnath', symbol: 'सूअर', emoji: '🐗' },
  { name: 'अनंतनाथ', en: 'Anantnath', symbol: 'सेही', emoji: '🦔' },
  { name: 'धर्मनाथ', en: 'Dharmnath', symbol: 'वज्रदण्ड', emoji: '🔱' },
  { name: 'शांतिनाथ', en: 'Shantinath', symbol: 'हिरण', emoji: '🦌' },
  { name: 'कुंथुनाथ', en: 'Kunthunath', symbol: 'छाग', emoji: '🐐' },
  { name: 'अरनाथ', en: 'Arahnath', symbol: 'मत्स्य', emoji: '🐟' },
  { name: 'मल्लिनाथ', en: 'Mallinath', symbol: 'कलश', emoji: '🏺' },
  { name: 'मुनिसुव्रतनाथ', en: 'Munisuvrat', symbol: 'कछुआ', emoji: '🐢' },
  { name: 'नमिनाथ', en: 'Naminath', symbol: 'नीलकमल', emoji: '🪷' },
  { name: 'नेमिनाथ', en: 'Neminath', symbol: 'शंख', emoji: '🐚' },
  { name: 'पार्श्वनाथ', en: 'Parshvanath', symbol: 'सर्प', emoji: '🐍' },
  { name: 'महावीर स्वामी', en: 'Vardhaman Mahavira', symbol: 'सिंह', emoji: '🦁' },
];

const COMMON_TIRTHANKAR_RITUALS = [
  { id: 'abhishek', title: 'Abhishek / Prakshal', hi: 'अभिषेक / प्रक्षाल', category: 'Puja', description: 'Jinendra pratima ka pavitra jal se abhishek; iske saath Jinendra ke gunon ka smaran aur shuddhi-bhav rakha jata hai.', en: 'Ritual bathing of the Jina image with pure water, accompanied by remembrance of the Jina’s virtues and inner purification.', source: 'Compendium of Jainism, Rituals – Going to the Temple; Digambar Jain Pooja English, Jal Abhishek Path & Shanti Dhara.' },
  { id: 'ashtadravya', title: 'Ashtadravya / Dravya Puja', hi: 'अष्टद्रव्य / द्रव्य पूजा', category: 'Puja', description: 'Jal, chandan, akshat, pushp, naivedya, deep, dhoop aur phal/argya jaise dravya se Jinendra ki puja. Sampraday aur paddhati ke anusaar kram/dravya badal sakte hain.', en: 'Eight-substance worship using offerings such as water, sandalwood, rice, flowers, food offering, lamp, incense and fruit/argya. The exact order and materials vary by tradition and ritual manual.', source: 'Digambar Jain Pooja English, Pooja Prarambh, Arghas and Samuchchaya Pooja.' },
  { id: 'shantipath', title: 'Shanti Path', hi: 'शांति पाठ', category: 'Paath', description: 'Jinendra, Siddha, Acharya, Upadhyaya aur Sadhu ke prati vandana ke saath mangal aur shanti ki prarthana.', en: 'A concluding benedictory recitation invoking auspiciousness and peace, with reverence for the Jain Panch Parmesthi.', source: 'Digambar Jain Pooja English, Shanti Paath; Compendium of Jainism, Digambar Puja Rituals.' },
  { id: 'mangalpath', title: 'Swasti Mangal Path', hi: 'स्वस्ति मंगल पाठ', category: 'Paath', description: '24 Tirthankaron ke naam lekar swasti aur mangal ki kamna karne wala path.', en: 'A benedictory recitation naming all 24 Tirthankaras and wishing auspiciousness.', source: 'Digambar Jain Pooja English, Swasti Mangal Paath.' },
  { id: 'aarti', title: 'Jinendra Aarti', hi: 'जिनेन्द्र आरती', category: 'Aarti', description: 'Jinendra Bhagwan ke gunon ki stuti ke saath deep-aradhana. Alag-alag mandir aur paramparaon mein aarti ke bol aur dhun alag ho sakte hain.', en: 'Lamp offering accompanied by praise of the Jina’s virtues. Aarti wording and melody vary between temples and traditions.', source: 'Digambar Jain Pooja English, Panchparmesthi, Mahavir and Adinath Aarti sections.' },
  { id: 'namokar', title: 'Navkar / Namokar Mantra', hi: 'णमोकार / नवकार मंत्र', category: 'Sutra', description: 'णमो अरिहंताणं, णमो सिद्धाणं, णमो आयरियाणं, णमो उवज्झायाणं, णमो लोए सव्वसाहूणं।', en: 'The fivefold obeisance mantra to Arihants, Siddhas, Acharyas, Upadhyayas and all Sadhus.', source: 'Digambar Jain Pooja English, Namokar Mantra.' },
];

const BHAKTI_CATEGORIES = [
  { id: 'all', en: 'All', hi: 'सभी' },
  { id: 'bhajan', en: 'Bhajan', hi: 'भजन' },
  { id: 'aarti', en: 'Aarti', hi: 'आरती' },
  { id: 'puja', en: 'Puja', hi: 'पूजा' },
  { id: 'paath', en: 'Paath / Stotra', hi: 'पाठ / स्तोत्र' },
  { id: 'sutra', en: 'Sutra', hi: 'सूत्र' },
  { id: 'stuti', en: 'Stuti', hi: 'स्तुति' },
];

const DEVOTIONAL_TRACKS = [
  {
    id: 'bhaktamar',
    title: 'Bhaktamar Stotra',
    subtitle: 'श्री भक्तामर स्तोत्र · Sanskrit',
    category: 'paath',
    tirthankar: 'आदिनाथ',
    tradition: 'digambar',
    videoId: 'v5RrWYWfpf0',
    lyrics: 'भक्तामर-प्रणत-मौलि-मणि-प्रभाणा-\nमुद्योतकं दलित-पाप-तमो-वितानम् ।\nसम्यक्प्रणम्य जिन-पाद-युगं युगादा-\nवालम्बनं भव-जले पततां जनानाम् ॥१॥\n\nयःसंस्तुतः सकल-वाङ्मय-तत्त्वबोधा-\nदुद्भूत-बुद्धि-पटुभिः सुरलोक-नाथैः ।\nस्तोत्रैर्जगत्त्रितय-चित्त-हरैरुदारैः,\nस्तोष्ये किलाहमपि तं प्रथमं जिनेन्द्रम् ॥२॥\n\nबुद्ध्या विनापि विबुधार्चित-पाद-पीठ,\nस्तोतुं समुद्यत-मतिर्विगत-त्रपोऽहम् ।\nबालं विहाय जल-संस्थित-मिन्दु-बिम्ब-\nमन्यः क इच्छति जनः सहसा ग्रहीतुम् ॥३॥\n\nवक्तुं गुणान् गुण-समुद्र! शशाङ्क-कान्तान्,\nकस्ते क्षमः सुर-गुरु-प्रतिमोऽपि बुद्ध्या ।\nकल्पान्त-काल-पवनोद्धत-नक्र-चक्रं,\nको वा तरीतुमलमम्बुनिधिं भुजाभ्याम् ॥४॥\n\nसोऽहं तथापि तव भक्ति-वशान्मुनीश,\nकर्तुं स्तवं विगत-शक्तिरपि प्रवृत्तः ।\nप्रीत्यात्म-वीर्यमविचार्य मृगी मृगेन्द्रं,\nनाभ्येति किं निज-शिशोः परिपालनार्थम् ॥५॥\n\nअल्पश्रुतं श्रुतवतां परिहास-धाम,\nत्वद्भक्तिरेव मुखरीकुरुते बलान्माम् ।\nयत्कोकिलः किल मधौ मधुरं विरौति,\nतच्चाम्र-चारु-कलिका-निकरैक-हेतुः ॥६॥\n\nत्वत्संस्तवेन भव-सन्तति-सन्निबद्धं,\nपापं क्षणात्क्षयमुपैति शरीरभाजाम् ।\nआक्रान्त-लोक-मलिनीलमशेषमाशु,\nसूर्यांशुभिन्नमिव शार्वरमन्धकारम् ॥७॥\n\nमत्वेति नाथ! तव संस्तवनं मयेद-\nमारभ्यते तनुधियापि तव प्रभावात् ।\nचेतो हरिष्यति सतां नलिनी-दलेषु,\nमुक्ताफल-द्युतिमुपैति ननूद-बिन्दुः ॥८॥\n\nआस्तां तव स्तवनमस्त-समस्त-दोषं,\nत्वत्संकथापि जगतां दुरितानि हन्ति ।\nदूरे सहस्र-किरणः कुरुते प्रभैव,\nपद्माकरेषु जलजानि विकासभाञ्जि ॥९॥\n\nनात्यद्भुतं भुवन-भूषण! भूतनाथ,\nभूतैर्गुणैर्भुवि भवन्तमभिष्टुवन्तः ।\nतुल्या भवन्ति भवतो ननु तेन किं वा,\nभूत्याश्रितं य इह नात्मसमं करोति ॥१०॥\n\nदृष्ट्वा भवन्तमनिमेष-विलोकनीयं,\nनान्यत्र तोषमुपयाति जनस्य चक्षुः ।\nपीत्वा पयः शशिकर-द्युति-दुग्ध-सिन्धोः,\nक्षारं जलं जलनिधेरसितुं क इच्छेत् ॥११॥\n\nयैः शान्तराग-रुचिभिः परमाणुभिस्त्वं,\nनिर्मापितस्त्रिभुवनैक-ललाम-भूत ।\nतावन्त एव खलु तेऽप्यणवः पृथिव्यां,\nयत्ते समानमपरं न हि रूपमस्ति ॥१२॥\n\nवक्त्रं क्व ते सुर-नरोरग-नेत्र-हारि,\nनिःशेष-निर्जित-जगत्त्रितयोपमानम् ।\nबिम्बं कलङ्क-मलिनं क्व निशाकरस्य,\nयद्वासरे भवति पाण्डु-पलाश-कल्पम् ॥१३॥\n\nसम्पूर्ण-मण्डल-शशाङ्क-कला-कलाप-\nशुभ्रा गुणास्त्रिभुवनं तव लङ्घयन्ति ।\nये संश्रितास्त्रिजगदीश्वरनाथमेकं,\nकस्तान्निवारयति सञ्चरतो यथेष्टम् ॥१४॥\n\nचित्रं किमत्र यदि ते त्रिदशाङ्गनाभि-\nर्नीतं मनागपि मनो न विकार-मार्गम् ।\nकल्पान्त-काल-मरुता चलिताचलेन,\nकिं मन्दराद्रि-शिखरं चलितं कदाचित् ॥१५॥\n\nनिर्धूम-वर्ति-रपवर्जित-तैलपूरः,\nकृत्स्नं जगत्त्रयमिदं प्रकटीकरोषि ।\nगम्यो न जातु मरुतां चलिताचलानां,\nदीपोऽपरस्त्वमसि नाथ! जगत्प्रकाशः ॥१६॥\n\nनास्तं कदाचिदुपयासि न राहुगम्यः,\nस्पष्टीकरोषि सहसा युगपज्जगन्ति ।\nनाम्भोधरोदर-निरुद्ध-महाप्रभावः,\nसूर्यातिशायि-महिमासि मुनीन्द्र! लोके ॥१७॥\n\nनित्योदयं दलित-मोह-महान्धकारं,\nगम्यं न राहु-वदनस्य न वारिदानाम् ।\nविभ्राजते तव मुखाब्जमनल्पकान्ति,\nविद्योतयज्जगदपूर्व-शशाङ्क-बिम्बम् ॥१८॥\n\nकिं शर्वरीषु शशिना हि विवस्वता वा,\nयुष्मन्मुखेन्दु-दलितेषु तमःसु नाथ ।\nनिष्पन्न-शालि-वन-शालिनी जीव-लोके,\nकार्यं कियज्जलधरैर्जल-भारनम्रैः ॥१९॥\n\nज्ञानं यथा त्वयि विभाति कृतावकाशं,\nनैवं तथा हरि-हरादिषु नायकेषु ।\nतेजःस्फुरन्मणिषु याति यथा महत्त्वं,\nनैवं तु काच-शकले किरणाकुलेऽपि ॥२०॥\n\nमन्ये वरं हरि-हरादय एव दृष्टा,\nदृष्टेषु येषु हृदयं त्वयि तोषमेति ।\nकिं वीक्षितेन भवता भुवि येन नान्यः,\nकश्चिन्मनो हरति नाथ! भवान्तरेऽपि ॥२१॥\n\nस्त्रीणां शतानि शतशो जनयन्ति पुत्रान्,\nनान्या सुतं त्वदुपमं जननी प्रसूता ।\nसर्वा दिशो दधति भानि सहस्ररश्मिं,\nप्राच्येव दिग्जनयति स्फुरदंशुजालम् ॥२२॥\n\nत्वामामनन्ति मुनयः परमं पुमांस-\nमादित्य-वर्णममलं तमसः पुरस्तात् ।\nत्वामेव सम्यगुपलभ्य जयन्ति मृत्युं,\nनान्यः शिवः शिव-पदस्य मुनीन्द्र! पन्थाः ॥२३॥\n\nत्वामव्ययं विभुमचिन्त्यमसंख्यमाद्यं,\nब्रह्माणमीश्वरमनन्तमनङ्गकेतुम् ।\nयोगीश्वरं विदित-योगमनेकमेकं,\nज्ञानस्वरूपममलं प्रवदन्ति सन्तः ॥२४॥\n\nबुद्धस्त्वमेव विबुधार्चित-बुद्धि-बोधात्,\nत्वं शङ्करोऽसि भुवनत्रय-शङ्करत्वात् ।\nधातासि धीर! शिवमार्ग-विधेर्विधानात्,\nव्यक्तं त्वमेव भगवन्! पुरुषोत्तमोऽसि ॥२५॥\n\nतुभ्यं नमस्त्रिभुवनार्ति-हाराय नाथ,\nतुभ्यं नमः क्षितितलामल-भूषणाय ।\nतुभ्यं नमस्त्रिजगतः परमेश्वराय,\nतुभ्यं नमो जिन! भवोदधि-शोषणाय ॥२६॥\n\nको विस्मयोऽत्र यदि नाम गुणैरशेषै-\nस्त्वं संश्रितो निरवकाशतया मुनीश ।\nदोषैरुपात्त-विविधाश्रय-जात-गर्वैः,\nस्वप्नान्तरेऽपि न कदाचिदपीक्षितोऽसि ॥२७॥\n\nउच्चैरशोक-तरु-संश्रितमुन्मयूख-\nमाभाति रूपममलं भवतो नितान्तम् ।\nस्पष्टोल्लसत्-किरणमस्त-तमो-वितानं,\nबिम्बं रवेरिव पयोधर-पार्श्ववर्ति ॥२८॥\n\nसिंहासने मणि-मयूख-शिखा-विचित्रे,\nविभ्राजते तव वपुः कनकावदातम् ।\nबिम्बं वियद्विलसदंशुलता-वितानं,\nतुंगोदयाद्रि-शिरसीव सहस्ररश्मेः ॥२९॥\n\nकुन्दावदात-चल-चामर-चारु-शोभं,\nविभ्राजते तव वपुः कलधौत-कान्तम् ।\nउद्यच्छशाङ्क-शुचि-निर्झर-वारि-धार-\nमुच्चैस्तटं सुरगिरेरिव शातकौम्भम् ॥३०॥\n\nछत्रत्रयं तव विभाति शशाङ्ककान्त-\nमुच्चैः स्थितं स्थगित-भानुकर-प्रतापम् ।\nमुक्ताफल-प्रकर-जाल-विवृद्ध-शोभं,\nप्रख्यापयत्त्रिजगतः परमेश्वरत्वम् ॥३१॥\n\nगम्भीर-तार-रव-पूरित-दिग्विभागस्-\nत्रैलोक्य-लोक-शुभ-संगम-भूति-दक्षः ।\nसद्धर्मराज-जय-घोषण-घोषकः सन्,\nखे दुन्दुभिर्ध्वनति ते यशसः प्रवादी ॥३२॥\n\nमन्दार-सुन्दर-नमेरु-सुपारिजात-\nसन्तानकादि-कुसुमोत्कर-वृष्टिरुद्धा ।\nगन्धोद-बिन्दु-शुभ-मन्द-मरुत्प्रपाता,\nदिव्या दिवः पतति ते वचसां ततिर्वा ॥३३॥\n\nशुम्भत्प्रभा-वलय-भूरि-विभा विभोस्ते,\nलोकत्रये द्युतिमतां द्युतिमाक्षिपन्ती ।\nप्रोद्यद्दिवाकर-निरन्तर-भूरि-संख्या,\nदीप्त्या जयत्यपि निशामपि सोम-सौम्याम् ॥३४॥\n\nस्वर्गापवर्ग-गममार्ग-विमार्गणेष्टः,\nसद्धर्मतत्त्व-कथनैक-पटुस्त्रिलोक्याः ।\nदिव्यध्वनिर्भवति ते विशदार्थ-सर्व-\nभाषा-स्वभाव-परिणाम-गुणैः प्रयोज्यः ॥३५॥\n\nउन्निद्र-हेम-नव-पङ्कज-पुञ्ज-कान्ती,\nपर्युल्लसन्नख-मयूख-शिखाभिरामौ ।\nपादौ पदानि तव यत्र जिनेन्द्र! धत्तः,\nपद्मानि तत्र विबुधाः परिकल्पयन्ति ॥३६॥\n\nइत्थं यथा तव विभूति-रभूज्जिनेन्द्र,\nधर्मोपदेश-विधौ न तथा परस्य ।\nयादृक्प्रभा दिनकृतः प्रहतान्धकारा,\nतादृक्कुतो ग्रहगणस्य विकासिनोऽपि ॥३७॥\n\nस्च्योतन्मदाविल-विलोल-कपोल-मूल-\nमत्त-भ्रमद्-भ्रमर-नाद-विवृद्ध-कोपम् ।\nऐरावताभमिभमुद्धतमापतन्तं,\nदृष्ट्वा भयं भवति नो भवदाश्रितानाम् ॥३८॥\n\nभिन्नेभ-कुम्भ-गल-दुज्ज्वल-शोणिताक्त-\nमुक्ताफल-प्रकर-भूषित-भूमिभागः ।\nबद्धक्रमः क्रमगतं हरिणाधिपोऽपि,\nनाक्रामति क्रमयुगाचल-संश्रितं ते ॥३९॥\n\nकल्पान्त-काल-पवनोद्धत-वह्नि-कल्पं,\nदावानलं ज्वलितमुज्ज्वल-मुत्स्फुलिङ्गम् ।\nविश्वं जिघत्सुमिव सम्मुखमापतन्तं,\nत्वन्नाम-कीर्तन-जलं शमयत्यशेषम् ॥४०॥\n\nरक्तेक्षणं समद-कोकिल-कण्ठ-नीलं,\nक्रोधोद्धतं फणिनमुत्फणमापतन्तम् ।\nआक्रामति क्रमयुगेन निरस्तशङ्कस्-\nत्वन्नाम-नागदमनी हृदि यस्य पुंसः ॥४१॥\n\nवल्गत्तुरंग-गज-गर्जित-भीमनाद-\nमाजौ बलं बलवतामपि भूपतीनाम् ।\nउद्यद्दिवाकर-मयूख-शिखापविद्धं,\nत्वत्कीर्तनात्तम इवाशु भिदामुपैति ॥४२॥\n\nकुन्ताग्र-भिन्न-गज-शोणित-वारिवाह-\nवेगावतार-तरणातुर-योध-भीमे ।\nयुद्धे जयं विजित-दुर्जय-जेय-पक्षास्-\nत्वत्पाद-पङ्कज-वनाश्रयिणो लभन्ते ॥४३॥\n\nअम्भोनिधौ क्षुभित-भीषण-नक्र-चक्र-\nपाठीन-पीठ-भय-दोल्वण-वाडवाग्नौ ।\nरंगत्तरंग-शिखर-स्थित-यान-पात्रास्-\nत्रासं विहाय भवतः स्मरणाद्व्रजन्ति ॥४४॥\n\nउद्भूत-भीषण-जलोदर-भार-भुग्नाः,\nशोच्यां दशामुपगताश्च्युत-जीविताशाः ।\nत्वत्पाद-पङ्कज-रजोऽमृत-दिग्ध-देहाः,\nमर्त्या भवन्ति मकरध्वज-तुल्यरूपाः ॥४५॥\n\nआपाद-कण्ठमुरु-शृङ्खल-वेष्टिताङ्गा,\nगाढं बृहन्निगड-कोटि-निघृष्ट-जङ्घाः ।\nत्वन्नाम-मन्त्र-मनिशं मनुजाः स्मरन्तः,\nसद्यः स्वयं विगत-बन्ध-भया भवन्ति ॥४६॥\n\nमत्त-द्विपेन्द्र-मृगराज-दवानलाहि-\nसंग्राम-वारिधि-महोदर-बन्धनोत्थम् ।\nतस्याशु नाशमुपयाति भयं भियेव,\nयस्तावकं स्तवमिमं मतिमानधीते ॥४७॥\n\nस्तोत्र-स्रजं तव जिनेन्द्र! गुणैर्निबद्धां,\nभक्त्या मया विविध-वर्ण-विचित्र-पुष्पाम् ।\nधत्ते जनो य इह कण्ठ-गतामजस्रं,\nतं मानतुंगमवशा समुपैति लक्ष्मीः ॥४८॥',
    note: 'Complete 48-verse Digambara recension in Sanskrit.',
  },
];

const BhaktiLibrary: React.FC<{ tradition: JainTradition; language: AppLanguage }> = ({ tradition, language }) => {
  const [activeTradition, setActiveTradition] = useState<'digambar' | 'shwetambar'>(tradition === 'shwetambar' ? 'shwetambar' : 'digambar');
  const [category, setCategory] = useState('all');
  const [tirthankar, setTirthankar] = useState('all');
  const [track, setTrack] = useState(DEVOTIONAL_TRACKS[0]);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playerReady, setPlayerReady] = useState(false);
  const playerRef = React.useRef<any>(null);
  const playerHostRef = React.useRef<HTMLDivElement | null>(null);
  const isHi = language === 'hi';
  const visibleTracks = DEVOTIONAL_TRACKS.filter((item) =>
    (category === 'all' || item.category === category) &&
    (tirthankar === 'all' || item.tirthankar === tirthankar)
  );

  useEffect(() => {
    let cancelled = false;
    const createPlayer = () => {
      if (cancelled || !playerHostRef.current || !(window as any).YT?.Player) return;
      if (playerRef.current) {
        playerRef.current.loadVideoById(track.videoId);
        setCurrentTime(0);
        setPlaying(false);
        return;
      }
      playerRef.current = new (window as any).YT.Player(playerHostRef.current, {
        width: '200',
        height: '200',
        videoId: track.videoId,
        playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, origin: window.location.origin },
        events: {
          onReady: (event: any) => {
            event.target.setVolume(80);
            setPlayerReady(true);
            setDuration(event.target.getDuration() || 0);
          },
          onStateChange: (event: any) => {
            const state = event.data;
            setPlaying(state === 1);
            if (state === 0) setCurrentTime(0);
            setDuration(event.target.getDuration() || 0);
          },
          onError: () => {
            setPlaying(false);
            setPlayerReady(false);
          },
        },
      });
    };

    if ((window as any).YT?.Player) {
      createPlayer();
    } else {
      const existing = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
      if (!existing) {
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(script);
      }
      const previousReady = (window as any).onYouTubeIframeAPIReady;
      (window as any).onYouTubeIframeAPIReady = () => {
        previousReady?.();
        createPlayer();
      };
    }
    return () => { cancelled = true; };
  }, [track.videoId]);

  useEffect(() => {    if (!playing || !playerReady) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      setCurrentTime(player.getCurrentTime?.() || 0);
      setDuration(player.getDuration?.() || 0);
    }, 500);
    return () => window.clearInterval(timer);
  }, [playing, playerReady]);

  const togglePlay = () => {
    if (!playerReady || !playerRef.current) return;
    if (playing) playerRef.current.pauseVideo();
    else playerRef.current.playVideo();
  };
  const seek = (value: number) => {
    setCurrentTime(value);
    playerRef.current?.seekTo(value, true);
  };
  const formatTime = (seconds: number) => {
    if (!Number.isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60).toString().padStart(2, '0');
    return mins + ':' + secs;
  };

  return (
    <section className="space-y-5 rounded-3xl border border-amber-200 bg-gradient-to-br from-[#fffdf7] to-[#fbf3df] p-4 sm:p-6">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-800">BHAVYA · DEVOTIONAL LIBRARY</p>
        <h3 className="mt-1 font-display text-2xl font-semibold text-stone-900">{isHi ? 'भक्ति, पूजा एवं पाठ' : 'Bhakti, Puja & Paath'}</h3>
        <p className="mt-1 text-sm text-stone-600">{isHi ? 'ऑडियो और पूरे बोल इसी पेज पर।' : 'Listen and read the lyrics without leaving BHAVYA.'}</p>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/70 p-1.5 sm:max-w-md">
        <button type="button" onClick={() => setActiveTradition('digambar')} className={`rounded-xl px-3 py-3 text-sm font-bold ${activeTradition === 'digambar' ? 'bg-stone-900 text-amber-100' : 'text-stone-600'}`}>दिगम्बर</button>
        <button type="button" onClick={() => setActiveTradition('shwetambar')} className={`rounded-xl px-3 py-3 text-sm font-bold ${activeTradition === 'shwetambar' ? 'bg-stone-900 text-amber-100' : 'text-stone-600'}`}>श्वेताम्बर</button>
      </div>

      <div className="flex flex-wrap gap-2">
        {BHAKTI_CATEGORIES.map((item) => <button key={item.id} type="button" onClick={() => setCategory(item.id)} className={`rounded-full border px-3 py-2 text-xs font-semibold ${category === item.id ? 'border-amber-700 bg-amber-700 text-white' : 'border-amber-200 bg-white text-stone-700'}`}>{isHi ? item.hi : item.en}</button>)}
      </div>

      <div className="rounded-2xl border border-amber-200 bg-white/85 p-4">
        <h4 className="font-display text-lg font-semibold text-stone-900">{isHi ? 'तीर्थंकर चुनें' : 'Choose a Tirthankar'}</h4>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          <button type="button" onClick={() => setTirthankar('all')} className={`rounded-lg border p-2 text-xs ${tirthankar === 'all' ? 'border-amber-600 bg-amber-50 font-bold' : 'border-amber-100'}`}>{isHi ? 'सभी' : 'All'}</button>
          {TIRTHANKARS.map((name, i) => <button key={name} type="button" onClick={() => setTirthankar(name)} className={`rounded-lg border p-2 text-xs ${tirthankar === name ? 'border-amber-600 bg-amber-50 font-bold' : 'border-amber-100'}`}>{i + 1}. {name}</button>)}
        </div>
      </div>


      {tirthankar !== 'all' && (() => {
        const detail = TIRTHANKAR_DETAILS.find((item) => item.name === tirthankar);
        return detail ? (
          <div className="rounded-2xl border border-amber-200 bg-white p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-3xl" aria-hidden="true">{detail.emoji}</span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">{isHi ? 'चयनित तीर्थंकर' : 'Selected Tirthankara'} · {TIRTHANKARS.indexOf(tirthankar) + 1}/24</p>
                <h4 className="font-display text-xl font-semibold text-stone-900">{detail.name}</h4>
                <p className="text-sm text-stone-600">{detail.en} · {isHi ? 'लांछन' : 'Emblem'}: {detail.symbol}</p>
              </div>
            </div>
          </div>
        ) : null;
      })()}

      <div className="rounded-2xl border border-amber-200 bg-white p-4">
        <h4 className="font-display text-lg font-semibold text-stone-900">{isHi ? 'चयनित तीर्थंकर की पूजा एवं पाठ' : 'Puja & Paath for the selected Tirthankar'}</h4>
        <p className="mt-1 text-xs text-stone-500">{isHi ? (tirthankar === 'all' ? '24 तीर्थंकरों के लिए प्रचलित सामान्य जिन-पूजन क्रम। किसी विशेष जिनालय की विधि अलग हो सकती है।' : `श्री ${tirthankar} भगवान के नाम से सामान्य जिन-पूजन क्रम।`) : (tirthankar === 'all' ? 'Common Jain worship sequence for all 24 Tirthankaras. A temple’s specific paddhati may differ.' : `Common Jinendra worship sequence dedicated to Shri ${tirthankar}.`)}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {COMMON_TIRTHANKAR_RITUALS.map((ritual) => (
            <article key={ritual.id} className="rounded-xl border border-amber-100 bg-amber-50/50 p-3">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm text-stone-900">{isHi ? ritual.hi : ritual.title}</strong>
                <span className="rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-amber-800">{ritual.category}</span>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-stone-700">{isHi ? ritual.description : ritual.en}</p>
              <p className="mt-2 text-[10px] leading-4 text-stone-500">Source: {ritual.source}</p>
            </article>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-white p-4">
        <h4 className="font-display text-lg font-semibold text-stone-900">{isHi ? 'सत्यापित रिकॉर्डिंग' : 'Verified recordings'}</h4>
        {visibleTracks.length === 0 ? <p className="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-stone-600">{isHi ? 'इस चयन के लिए सत्यापित ऑडियो अभी उपलब्ध नहीं है।' : 'No verified audio-and-lyrics pair is available for this selection yet.'}</p> : visibleTracks.map((item) => (
          <button key={item.id} type="button" onClick={() => { setTrack(item); setPlaying(false); setCurrentTime(0); }} className={`mt-3 flex w-full items-center justify-between rounded-xl border p-3 text-left ${track.id === item.id ? 'border-amber-500 bg-amber-50' : 'border-amber-100'}`}>
            <span><strong className="block text-sm text-stone-900">{item.title}</strong><span className="text-xs text-stone-500">{item.subtitle}</span></span>
            <span className="text-xs font-bold text-amber-800">{track.id === item.id && playing ? '♫' : '▶'}</span>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-amber-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h4 className="font-semibold text-stone-900">{track.title}</h4><p className="text-xs text-stone-500">{track.subtitle}</p></div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={togglePlay} disabled={!playerReady} className="rounded-full bg-stone-900 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{playing ? 'Ⅱ Pause' : '▶ Play'}</button>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3 text-xs tabular-nums text-stone-500">
          <span className="w-10 text-right">{formatTime(currentTime)}</span>
          <input aria-label="Seek audio" type="range" min="0" max={Math.max(duration, 1)} step="1" value={Math.min(currentTime, duration || 0)} onChange={(e) => seek(Number(e.target.value))} disabled={!playerReady || !duration} className="h-2 min-w-0 flex-1 cursor-pointer accent-amber-700" />
          <span className="w-10">{formatTime(duration)}</span>
        </div>
        <div className="fixed -left-[10000px] top-0 h-[200px] w-[200px] overflow-hidden" aria-hidden="true">
          <div ref={playerHostRef} />
        </div>
        <div className="mt-4 border-t border-amber-100 pt-4">
          <h5 className="font-display text-lg font-semibold text-stone-900">{isHi ? 'पूरे बोल / Lyrics' : 'Lyrics'}</h5>
          <p className="mt-3 whitespace-pre-line text-base leading-8 text-stone-800">{track.lyrics}</p>
          <p className="mt-3 text-xs text-stone-500">{track.note}</p>
        </div>
      </div>
      <p className="text-[10px] leading-relaxed text-stone-500">Audio is streamed from the publisher's YouTube embed; playback controls and lyrics remain on BHAVYA. Only recordings with verified source details are listed.</p>
    </section>
  );
};

export const CommunityAndDevotionalsView: React.FC<Props> = ({
  devotionals,
  tradition,
  language,
  messages,
  wsConnected,
  userUid,
  userName,
  userEmailVerified,
  onRequireAuth,
  onSendChatSocket,
}) => {
  const t = UI_COPY[language];
  const terms = getTraditionTerms(tradition, language);
  const isHi = language === 'hi';

  const CHANNELS: Array<{ id: ChatChannel; label: string; desc: string }> = isHi
    ? [
        { id: 'general', label: 'संघ सामान्य', desc: 'जय जिनेन्द्र, दैनिक चर्चा एवं मंगल कामना' },
        { id: 'vihar-alerts', label: 'विहार सूचना', desc: 'विहार सेवा और प्रातः दर्शन समन्वय' },
        { id: 'tirth-yatra', label: 'तीर्थ यात्रा', desc: 'धर्मशाला सुझाव और सामूहिक तीर्थ यात्रा' },
        { id: 'sodh-ahar', label: 'आहार व सेवा', desc: 'शहरों में शुद्ध जैन भोजन एवं चौका जानकारी' },
      ]
    : [
        { id: 'general', label: 'Sangha General', desc: 'Daily greetings, Jai Jinendra & discussions' },
        { id: 'vihar-alerts', label: 'Vihar Alerts', desc: 'Coordinate Vihar seva and morning darshan' },
        { id: 'tirth-yatra', label: 'Tirth Yatra', desc: 'Dharamshala tips & group pilgrimage planning' },
        { id: 'sodh-ahar', label: 'Ahara & Seva', desc: 'Share fresh Jain kitchen updates across cities' },
      ];

  const [activeChannel, setActiveChannel] = useState<ChatChannel>('general');
  const [chatText, setChatText] = useState('');
  const [sending, setSending] = useState(false);  const [selectedDevotional, setSelectedDevotional] = useState<DevotionalItem>(
    devotionals[0]
  );

  useEffect(() => {
    if (
      devotionals.length > 0 &&
      !devotionals.some((d) => d.id === selectedDevotional?.id)
    ) {
      setSelectedDevotional(devotionals[0]);
    }
  }, [devotionals, selectedDevotional?.id]);

  // Add devotional modal/inline toggle
  const [showAddDevotional, setShowAddDevotional] = useState(false);
  const [devTitle, setDevTitle] = useState('');
  const [devSutra, setDevSutra] = useState('');
  const [devMeaning, setDevMeaning] = useState('');

  const channelMessages = messages.filter((m) => m.channel === activeChannel);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    const clean = chatText.trim();
    if (!clean) return;

    setSending(true);
    const id = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const packet: ChatMessage = {
      id,
      channel: activeChannel,
      authorUid: userUid,
      authorName: userName.slice(0, 80),
      text: clean.slice(0, 600),
      createdAtMs: Date.now(),
    };

    onSendChatSocket(packet);
    setChatText('');

    try {
      await setDoc(doc(db, 'chatMessages', id), {
        id,
        channel: activeChannel,
        authorUid: userUid,
        authorName: userName.slice(0, 80),
        text: clean.slice(0, 600),
        visibility: 'public',
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chatMessages/${id}`);
    } finally {
      setSending(false);
    }
  };

  const handleShareDevotional = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    if (!devTitle.trim() || !devSutra.trim() || !devMeaning.trim()) return;

    const id = `dev_${Date.now().toString(36)}`;
    try {
      await setDoc(doc(db, 'devotionals', id), {
        id,
        title: devTitle.trim().slice(0, 120),
        category: 'Daily Vani',
        sutraText: devSutra.trim().slice(0, 1200),
        transliteration: devSutra.trim().slice(0, 1200),
        meaning: devMeaning.trim().slice(0, 1200),
        tithiNote: 'Shared by Sangha Member',
        choviharTime: 'Daily Contemplation',
        visibility: 'public',
        createdByUid: userUid,
        createdAt: serverTimestamp(),
      });
      setShowAddDevotional(false);
      setDevTitle('');
      setDevSutra('');
      setDevMeaning('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `devotionals/${id}`);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-amber-200/80 pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-amber-800">
            {terms.traditionName} · {t.community.eyebrow}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
            {t.community.title}
          </h2>
          <p className="text-sm text-stone-600 max-w-2xl">
            {isHi
              ? 'अपने संप्रदाय के दैनिक स्तोत्र, सूत्र व नियम पढ़ें और लाइव संघ कम्युनिटी चैट से जुड़ें।'
              : 'Begin the morning with tradition-authentic sutras and daily rules, then connect directly with the Sangha in real time.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!userUid) {
              onRequireAuth();
              return;
            }
            setShowAddDevotional((v) => !v);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white border border-amber-300 text-stone-900 rounded-xl hover:bg-amber-50 min-h-[42px] whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-4 h-4 text-amber-700" />
          {t.community.shareVani}
        </button>
      </div>

      {showAddDevotional && (
        <form
          onSubmit={(e) => void handleShareDevotional(e)}
          className="marble-card border border-amber-200 rounded-2xl p-5 space-y-3"        >
          <h3 className="font-display text-lg font-semibold text-stone-900">
            Share a Devotional Sutra or Quote
          </h3>
          <input
            type="text"
            required
            value={devTitle}
            onChange={(e) => setDevTitle(e.target.value)}
            placeholder="Title (e.g., Samayika Sutra Reflection)"
            className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
          />
          <textarea
            rows={2}
            required
            value={devSutra}
            onChange={(e) => setDevSutra(e.target.value)}
            placeholder="Original Sutra or Verse..."
            className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
          />
          <textarea
            rows={2}
            required
            value={devMeaning}
            onChange={(e) => setDevMeaning(e.target.value)}
            placeholder="Meaning & daily reflection..."
            className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddDevotional(false)}
              className="px-4 py-2 text-xs font-medium bg-white border border-amber-200 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308]"
            >
              Publish Devotional
            </button>
          </div>
        </form>
      )}


      {/* Tradition-wise Bhakti & Paath Library */}
      <BhaktiLibrary tradition={tradition} language={language} />

      {/* Split: Left Daily Devotionals | Right Real-Time Community Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily Devotionals */}
        <div className="lg:col-span-5 space-y-4">
          <div className="marble-card border border-amber-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
                <BookOpen className="w-4 h-4" />
                {isHi
                  ? selectedDevotional.categoryHi || selectedDevotional.category
                  : selectedDevotional.category}
              </span>
              <span>
                {isHi
                  ? selectedDevotional.choviharTimeHi || selectedDevotional.choviharTime
                  : selectedDevotional.choviharTime}
              </span>
            </div>

            <h3 className="font-display text-2xl font-semibold text-stone-900">
              {isHi
                ? selectedDevotional.titleHi || selectedDevotional.title
                : selectedDevotional.title}
            </h3>

            <p className="text-base leading-relaxed text-stone-900 bg-amber-50/60 p-4 rounded-xl border border-amber-200/80">
              {selectedDevotional.sutraText}
            </p>

            <div className="space-y-2 text-sm">
              <p className="text-stone-600 italic">
                {selectedDevotional.transliteration}
              </p>
              <p className="text-stone-800 leading-relaxed">
                {isHi
                  ? selectedDevotional.meaningHi || selectedDevotional.meaning
                  : selectedDevotional.meaning}
              </p>
            </div>

            <div className="pt-2 border-t border-amber-100 text-xs text-stone-500">
              {isHi
                ? selectedDevotional.tithiNoteHi || selectedDevotional.tithiNote
                : selectedDevotional.tithiNote}
            </div>
          </div>

          <div className="space-y-2">
            {devotionals.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedDevotional(item)}
                className={`w-full text-left px-4 py-3 rounded-xl border transition-colors flex items-center justify-between ${
                  selectedDevotional.id === item.id
                    ? 'bg-amber-50/80 border-amber-500 text-stone-900'
                    : 'marble-card border-amber-200/80 text-stone-700 hover:bg-amber-50/40'
                }`}
              >
                <span className="font-medium text-sm truncate">
                  {isHi ? item.titleHi || item.title : item.title}
                </span>
                <span className="text-xs text-amber-800 shrink-0 ml-2">
                  {isHi ? item.categoryHi || item.category : item.category}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Real-Time WebSocket Community Chat */}
        <div className="lg:col-span-7 marble-card border border-amber-200 rounded-2xl flex flex-col h-[560px]">
          <div className="p-4 border-b border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-amber-700" />
              <h3 className="font-display text-lg font-semibold text-stone-900">
                {t.community.chatTitle}
              </h3>
              <span className="text-xs text-stone-500">
                · {wsConnected ? t.community.liveStatus : t.community.reconnecting}              </span>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              {CHANNELS.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChannel(ch.id)}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    activeChannel === ch.id
                      ? 'bg-[#FACC15] text-stone-950 border border-amber-400'
                      : 'text-stone-600 hover:bg-amber-50'
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>
          </div>

          <div className="px-4 py-2 bg-amber-50/60 border-b border-amber-100 text-xs text-stone-600">
            {CHANNELS.find((c) => c.id === activeChannel)?.desc}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {channelMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-sm text-stone-500 px-6">
                <p className="font-medium text-stone-700">
                  Jai Jinendra! Start the conversation in{' '}
                  {CHANNELS.find((c) => c.id === activeChannel)?.label}.
                </p>
                <p className="text-xs mt-1">
                  Messages sync in real time over WebSockets across all online Sangha members.
                </p>
              </div>
            ) : (
              channelMessages.map((m) => {
                const isMine = userUid && m.authorUid === userUid;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${
                      isMine ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div className="text-[11px] text-stone-500 mb-1 px-1">
                      {m.authorName} ·{' '}
                      <span className="font-mono tabular-nums">
                        {new Date(m.createdAtMs).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div
                      className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                        isMine
                          ? 'bg-[#FEF08A] text-stone-950 border border-amber-300'
                          : 'bg-white border border-amber-200 text-stone-900'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={(e) => void handleSendMessage(e)}
            className="p-3 border-t border-amber-200/80 flex items-center gap-2"
          >
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={
                userUid
                  ? t.community.chatPlaceholder
                  : t.community.signInPlaceholder
              }
              className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/30"
            />
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors min-h-[42px] shrink-0"
            >
              <Send className="w-4 h-4" />
              {t.community.send}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};