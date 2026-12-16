import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Globe,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { APP_IMAGES } from '../data/devotionals';
import type {
  AccountRole,
  AppLanguage,
  JainTradition,
} from '../types/bhavya';

interface Props {
  initialTradition?: JainTradition;
  initialLanguage?: AppLanguage;
  initialRole?: AccountRole;
  onConfirm: (
    tradition: JainTradition,
    language: AppLanguage,
    accountRole: AccountRole
  ) => void;
}

export const PreferenceGate: React.FC<Props> = ({
  initialTradition = 'Shwetambar',
  initialLanguage = 'en',
  initialRole = 'devotee',
  onConfirm,
}) => {
  const [tradition, setTradition] = useState<JainTradition>(initialTradition);
  const [language, setLanguage] = useState<AppLanguage>(initialLanguage);
  const [accountRole, setAccountRole] = useState<AccountRole>(initialRole);

  const isHi = language === 'hi';

  return (
    <div className="min-h-screen relative flex items-center justify-center bg-stone-950 p-4 sm:p-6">
      <img
        src={APP_IMAGES.heroTemple}
        alt="BHAVYA Marble Jain Temple"
        className="absolute inset-0 w-full h-full object-cover opacity-35"
      />
      <div className="relative z-10 w-full max-w-2xl marble-canvas border border-amber-200 rounded-3xl shadow-2xl p-6 sm:p-9 space-y-6">
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-4 border-b border-amber-200/80 pb-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FACC15] text-stone-950 border border-amber-400 flex items-center justify-center font-display text-xl font-bold shadow-sm">
              भ
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold text-stone-900 leading-none">
                BHAVYA
              </h1>
              <p className="text-xs font-medium tracking-[0.15em] uppercase text-amber-800 mt-1">
                {isHi
                  ? 'जय जिनेन्द्र · आपका संघ साथी'
                  : 'Jai Jinendra · Your Sangha Companion'}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
            <Sparkles className="w-4 h-4 text-amber-600" />
            {isHi ? 'संगमरमर व स्वर्ण थीम' : 'White Marble & Gold'}
          </span>
        </div>

        {/* Step 1: Language Selection */}
        <div className="space-y-2.5">
          <label className="text-sm font-semibold text-stone-900 flex items-center gap-2">
            <Globe className="w-4 h-4 text-amber-700" />
            <span>1. Choose Language / अपनी भाषा चुनें</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between ${
                language === 'en'
                  ? 'border-amber-500 bg-yellow-100/90 text-stone-950 shadow-sm ring-1 ring-amber-400/50'
                  : 'border-amber-200/70 bg-white text-stone-700 hover:border-amber-300'
              }`}
            >
              <div>
                <div className="font-display text-base font-semibold">
                  English
                </div>
                <div className="text-xs text-stone-600">
                  All menus, sutras &amp; guides in English
                </div>
              </div>
              {language === 'en' && (
                <Check className="w-5 h-5 text-amber-800 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between ${
                language === 'hi'
                  ? 'border-amber-500 bg-yellow-100/90 text-stone-950 shadow-sm ring-1 ring-amber-400/50'
                  : 'border-amber-200/70 bg-white text-stone-700 hover:border-amber-300'
              }`}
            >
              <div>
                <div className="font-display text-base font-semibold">
                  हिन्दी (Hindi)
                </div>
                <div className="text-xs text-stone-600">
                  संपूर्ण ऐप, स्तोत्र व जानकारी हिन्दी में
                </div>
              </div>
              {language === 'hi' && (
                <Check className="w-5 h-5 text-amber-800 shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* Step 2: Digambar or Shwetambar */}
        <div className="space-y-2.5">
          <label className="block text-sm font-semibold text-stone-900">
            {isHi
              ? '2. अपनी जैन परंपरा चुनें (दिगंबर या श्वेतांबर)'
              : '2. Select Your Tradition (Digambar or Shwetambar)'}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTradition('Digambar')}
              className={`p-3.5 rounded-2xl border text-left transition-all space-y-1.5 ${
                tradition === 'Digambar'
                  ? 'border-amber-500 bg-yellow-100/90 text-stone-950 shadow-sm ring-1 ring-amber-400/50'
                  : 'border-amber-200/70 bg-white text-stone-700 hover:border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-semibold">
                  {isHi ? 'दिगंबर (Digambar)' : 'Digambar (दिगंबर)'}
                </span>
                {tradition === 'Digambar' && (
                  <Check className="w-5 h-5 text-amber-800 shrink-0" />
                )}
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                {isHi
                  ? 'मुनि-आचार्य विहार, दिगंबर मंदिर, शुद्ध चौका आहार, दशलक्षण पर्व व मेरी भावना।'
                  : 'Muni & Acharya Vihar, Digambar Mandirs, Shuddha Chauka Ahara, Das Lakshana & Meri Bhavna.'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTradition('Shwetambar')}
              className={`p-3.5 rounded-2xl border text-left transition-all space-y-1.5 ${
                tradition === 'Shwetambar'
                  ? 'border-amber-500 bg-yellow-100/90 text-stone-950 shadow-sm ring-1 ring-amber-400/50'
                  : 'border-amber-200/70 bg-white text-stone-700 hover:border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-semibold">
                  {isHi ? 'श्वेतांबर (Shwetambar)' : 'Shwetambar (श्वेतांबर)'}
                </span>
                {tradition === 'Shwetambar' && (
                  <Check className="w-5 h-5 text-amber-800 shrink-0" />
                )}
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                {isHi
                  ? 'मूर्तिपूजक / स्थानकवासी / तेरापंथ विहार, देरासर, सोध आहार, पर्युषण व नवकार।'
                  : 'Murtipujak / Sthanakvasi / Terapanth Vihar, Derasars, Sodh Ahar, Paryushan & Navkar.'}
              </p>
            </button>
          </div>
        </div>

        {/* Step 3: Account Role (Devotee vs Trust / Temple / Event Accept-Only) */}
        <div className="space-y-2.5">
          <label className="block text-sm font-semibold text-stone-900">
            {isHi
              ? '3. आपका खाता प्रकार चुनें (लॉग इन भूमिका)'
              : '3. Choose Your Account Mode'}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setAccountRole('devotee')}
              className={`p-3.5 rounded-2xl border text-left transition-all space-y-1.5 ${
                accountRole === 'devotee'
                  ? 'border-amber-500 bg-yellow-100/90 text-stone-950 shadow-sm ring-1 ring-amber-400/50'
                  : 'border-amber-200/70 bg-white text-stone-700 hover:border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-base font-semibold">
                  <UserCheck className="w-4 h-4 text-amber-700" />
                  {isHi ? 'सामान्य श्रद्धालु' : 'Normal Devotee'}
                </span>
                {accountRole === 'devotee' && (
                  <Check className="w-5 h-5 text-amber-800 shrink-0" />
                )}
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                {isHi
                  ? 'दर्शन करें, विहार देखें, कार्यक्रम में जुड़ें और ट्रस्ट/मंदिर/कार्यक्रम में दान करें।'
                  : 'Browse temples & Vihar, attend events, and pay Seva donations to Trusts, Temples & Events.'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setAccountRole('organizer')}
              className={`p-3.5 rounded-2xl border text-left transition-all space-y-1.5 ${
                accountRole === 'organizer'
                  ? 'border-amber-500 bg-yellow-100/90 text-stone-950 shadow-sm ring-1 ring-amber-400/50'
                  : 'border-amber-200/70 bg-white text-stone-700 hover:border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-base font-semibold">
                  <Building2 className="w-4 h-4 text-amber-700" />
                  {isHi ? 'ट्रस्ट / मंदिर / कार्यक्रम' : 'Trust / Temple / Event'}
                </span>
                {accountRole === 'organizer' && (
                  <Check className="w-5 h-5 text-amber-800 shrink-0" />
                )}
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                {isHi
                  ? 'केवल दान स्वीकार करने हेतु: अपना UPI/बैंक विवरण दर्ज करें और सीधे दान प्राप्त करें।'
                  : 'Accept-only portal: register your Trust, Temple, or Event details to receive payments directly.'}
              </p>
            </button>
          </div>
        </div>

        {/* Enter App Button */}
        <button
          type="button"
          onClick={() => onConfirm(tradition, language, accountRole)}
          className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 text-sm sm:text-base font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-2xl hover:bg-[#EAB308] transition-colors shadow-md min-h-[52px]"
        >
          <span>
            {isHi
              ? `${tradition === 'Digambar' ? 'दिगंबर' : 'श्वेतांबर'} · ${
                  accountRole === 'organizer' ? 'ट्रस्ट/आयोजक' : 'श्रद्धालु'
                } रूप में BHAVYA शुरू करें`
              : `Enter BHAVYA (${tradition} · ${
                  accountRole === 'organizer' ? 'Trust / Event' : 'Devotee'
                })`}
          </span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
