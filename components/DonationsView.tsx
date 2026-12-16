import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  HeartHandshake,
  IndianRupee,
  Landmark,
  Plus,
  Receipt,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  INDIAN_STATES,
  type AccountRole,
  type AppLanguage,
  type DonationReceipt,
  type JainEvent,
  type JainTradition,
  type SevaRecipient,
  type TempleRecord,
} from '../types/bhavya';
import { getTraditionTerms, UI_COPY } from '../data/localization';

interface Props {
  temples: TempleRecord[];
  events: JainEvent[];
  sevaRecipients: SevaRecipient[];
  donations: DonationReceipt[];
  receivedDonations: DonationReceipt[];
  accountRole: AccountRole;
  tradition: JainTradition;
  language: AppLanguage;
  preselectedTarget?: {
    targetType: 'temple' | 'event' | 'trust';
    targetId: string;
    targetName: string;
    recipientOwnerUid?: string;
    recipient?: SevaRecipient;
  } | null;
  userUid: string | null;
  userName: string;
  userEmailVerified: boolean;
  onRequireAuth: () => void;
  onSwitchAccountRole: (role: AccountRole) => void;
}

const PRESET_AMOUNTS = [101, 501, 1100, 2500, 5100, 11000];

export const DonationsView: React.FC<Props> = ({
  temples,
  events,
  sevaRecipients,
  donations,
  receivedDonations,
  accountRole,
  tradition,
  language,
  preselectedTarget,
  userUid,
  userName,
  userEmailVerified,
  onRequireAuth,
  onSwitchAccountRole,
}) => {
  const t = UI_COPY[language];
  const terms = getTraditionTerms(tradition, language);
  const isHi = language === 'hi';

  // --- Organizer Accept-Only Setup Form State ---
  const [orgEntityType, setOrgEntityType] = useState<'trust' | 'temple' | 'event'>(
    'trust'
  );
  const [orgName, setOrgName] = useState('');
  const [orgState, setOrgState] = useState('Gujarat');
  const [orgCity, setOrgCity] = useState('');
  const [orgUpiId, setOrgUpiId] = useState('');
  const [orgBankHolder, setOrgBankHolder] = useState('');
  const [orgBankInfo, setOrgBankInfo] = useState('');
  const [orgReg80G, setOrgReg80G] = useState('');
  const [orgDescription, setOrgDescription] = useState('');
  const [editingRecipientId, setEditingRecipientId] = useState<string | null>(
    null
  );
  const [orgSaving, setOrgSaving] = useState(false);
  const [orgNotice, setOrgNotice] = useState<string | null>(null);
  const [orgError, setOrgError] = useState<string | null>(null);

  // --- Devotee Payment Checkout State ---
  const defaultType: 'temple' | 'event' | 'trust' =
    preselectedTarget?.targetType ||
    (sevaRecipients.length > 0 ? 'trust' : 'temple');

  const [targetType, setTargetType] = useState<'temple' | 'event' | 'trust'>(
    defaultType
  );
  const [selectedTargetId, setSelectedTargetId] = useState<string>(
    preselectedTarget?.targetId ||
      (defaultType === 'trust'
        ? sevaRecipients[0]?.id
        : temples[0]?.id) ||
      'tirth_seva_general'
  );
  const [customTargetName, setCustomTargetName] = useState<string>(
    preselectedTarget?.targetName ||
      (defaultType === 'trust'
        ? sevaRecipients[0]?.name
        : temples[0]?.name) ||
      'Shri Shatrunjaya Tirth Seva Trust'
  );
  const [amountInr, setAmountInr] = useState<number>(1100);
  const [paymentMethod, setPaymentMethod] = useState<
    'UPI' | 'Card' | 'NetBanking'
  >('UPI');

  // Gateway form fields (never stored in raw form)
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [bankName, setBankName] = useState('HDFC Bank');

  const [step, setStep] = useState<'form' | 'processing' | 'receipt'>('form');
  const [latestReceipt, setLatestReceipt] = useState<DonationReceipt | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const myRecipients = userUid
    ? sevaRecipients.filter((r) => r.ownerUid === userUid)
    : [];

  const totalCollectedInr = receivedDonations.reduce(
    (sum, d) => sum + (d.amountInr || 0),
    0
  );

  // --- Organizer: Save or update payout details ---
  const handleSaveRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    setOrgError(null);
    setOrgNotice(null);

    if (
      !orgName.trim() ||
      !orgCity.trim() ||
      !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(orgUpiId.trim()) ||
      !orgBankHolder.trim()
    ) {
      setOrgError(
        isHi
          ? 'कृपया संस्थान का नाम, शहर, मान्य UPI ID और खाता धारक का नाम भरें।'
          : 'Please enter organization name, city, a valid UPI ID (e.g. trust@sbi), and account holder name.'
      );
      return;
    }

    setOrgSaving(true);
    const id =
      editingRecipientId ||
      `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    try {
      if (editingRecipientId) {
        await updateDoc(doc(db, 'sevaRecipients', editingRecipientId), {
          entityType: orgEntityType,
          name: orgName.trim().slice(0, 160),
          state: orgState,
          city: orgCity.trim().slice(0, 80),
          upiId: orgUpiId.trim().slice(0, 120),
          bankAccountHolder: orgBankHolder.trim().slice(0, 120),
          bankInfo: orgBankInfo.trim().slice(0, 180),
          reg80G: orgReg80G.trim().slice(0, 80),
          description: (
            orgDescription.trim() ||
            'Direct Sangha Seva and charitable Jain activities.'
          ).slice(0, 400),
          updatedAt: serverTimestamp(),
        });
        setOrgNotice(
          isHi
            ? 'आपके संस्थान का भुगतान विवरण अपडेट हो गया है।'
            : 'Receiving profile updated. Devotees can now pay you directly.'
        );
      } else {
        await setDoc(doc(db, 'sevaRecipients', id), {
          id,
          ownerUid: userUid,
          ownerName: userName.slice(0, 80),
          entityType: orgEntityType,
          name: orgName.trim().slice(0, 160),
          state: orgState,
          city: orgCity.trim().slice(0, 80),
          upiId: orgUpiId.trim().slice(0, 120),
          bankAccountHolder: orgBankHolder.trim().slice(0, 120),
          bankInfo: orgBankInfo.trim().slice(0, 180),
          reg80G: orgReg80G.trim().slice(0, 80),
          description: (
            orgDescription.trim() ||
            'Direct Sangha Seva and charitable Jain activities.'
          ).slice(0, 400),
          totalReceivedInr: 0,
          visibility: 'public',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setOrgNotice(
          isHi
            ? 'आपका ट्रस्ट / मंदिर / कार्यक्रम अब दान स्वीकार करने के लिए लाइव है।'
            : 'Your Trust / Temple / Event is now live to accept direct donations from devotees.'
        );
      }

      setEditingRecipientId(null);
      setOrgName('');
      setOrgCity('');
      setOrgUpiId('');
      setOrgBankHolder('');
      setOrgBankInfo('');
      setOrgReg80G('');
      setOrgDescription('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `sevaRecipients/${id}`);
    } finally {
      setOrgSaving(false);
    }
  };

  const startEditRecipient = (rec: SevaRecipient) => {
    setEditingRecipientId(rec.id);
    setOrgEntityType(rec.entityType);
    setOrgName(rec.name);
    setOrgState(rec.state);
    setOrgCity(rec.city);
    setOrgUpiId(rec.upiId);
    setOrgBankHolder(rec.bankAccountHolder);
    setOrgBankInfo(rec.bankInfo);
    setOrgReg80G(rec.reg80G);
    setOrgDescription(rec.description);
    setOrgNotice(null);
    setOrgError(null);
  };

  // --- Devotee: Resolve active recipient details ---
  const activeTrustRecipient: SevaRecipient | undefined =
    targetType === 'trust'
      ? sevaRecipients.find((r) => r.id === selectedTargetId)
      : preselectedTarget?.recipient;

  const availableTargets: Array<{ id: string; name: string }> =
    targetType === 'trust'
      ? sevaRecipients.map((r) => ({
          id: r.id,
          name: `${r.name} (${r.city} · ${r.entityType.toUpperCase()})`,
        }))
      : targetType === 'temple'
        ? temples.map((item) => ({ id: item.id, name: item.name }))
        : events.map((item) => ({
            id: item.id,
            name: `${item.title} (${item.city})`,
          }));

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }

    setErrorMsg(null);
    const cleanTargetId =
      selectedTargetId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) ||
      'bhavya_general';
    const cleanTargetName = customTargetName.trim() || 'BHAVYA Sangha Seva';
    const cleanAmount = Math.round(Number(amountInr));

    let paymentDetail = '';
    if (paymentMethod === 'UPI') {
      paymentDetail = upiId.trim();
      if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(paymentDetail)) {
        setErrorMsg('Please enter a valid UPI ID (e.g., devotee@okaxis).');
        return;
      }
    } else if (paymentMethod === 'Card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12 || !cardExpiry.trim() || cardCvv.length < 3) {
        setErrorMsg('Please enter valid card details.');
        return;
      }
      paymentDetail = digits.slice(-4);
    } else {
      paymentDetail = bankName;
    }

    const recipientOwnerUid =
      activeTrustRecipient?.ownerUid ||
      preselectedTarget?.recipientOwnerUid ||
      'public_sangha';

    setStep('processing');
    try {
      // 1. Server creates HMAC-signed payment order
      const orderResp = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType,
          targetId: cleanTargetId,
          targetName: cleanTargetName,
          amountInr: cleanAmount,
          paymentMethod,
          donorUid: userUid,
        }),
      });
      const orderJson = (await orderResp.json()) as {
        orderId?: string;
        signature?: string;
        error?: string;
      };
      if (!orderResp.ok || !orderJson.orderId || !orderJson.signature) {
        throw new Error(
          orderJson.error || 'Could not initialize payment order.'
        );
      }

      // 2. Server verifies signature & payment instrument and issues receipt
      const verifyResp = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: orderJson.orderId,
          signature: orderJson.signature,
          donorUid: userUid,
          paymentDetail,
        }),
      });
      const verifyJson = (await verifyResp.json()) as {
        verified?: boolean;
        gatewayOrderId?: string;
        receiptCode?: string;
        error?: string;
      };
      if (!verifyResp.ok || !verifyJson.verified || !verifyJson.receiptCode) {
        throw new Error(verifyJson.error || 'Payment verification failed.');
      }

      // 3. Persist immutable receipt in Firestore
      const docId = `don_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'donations', docId), {
        id: docId,
        donorUid: userUid,
        donorName: userName.slice(0, 80),
        targetType,
        targetId: cleanTargetId,
        targetName: cleanTargetName.slice(0, 160),
        recipientOwnerUid,
        amountInr: cleanAmount,
        paymentMethod,
        paymentStatus: 'paid',
        gatewayOrderId: verifyJson.gatewayOrderId!,
        receiptCode: verifyJson.receiptCode,
        createdAt: serverTimestamp(),
      });

      // 4. Update registered Trust / Temple / Event total received counter if applicable
      if (activeTrustRecipient) {
        try {
          await updateDoc(doc(db, 'sevaRecipients', activeTrustRecipient.id), {
            totalReceivedInr: increment(cleanAmount),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal counter update
        }
      }

      const receipt: DonationReceipt = {
        id: docId,
        donorUid: userUid,
        donorName: userName,
        targetType,
        targetId: cleanTargetId,
        targetName: cleanTargetName,
        recipientOwnerUid,
        amountInr: cleanAmount,
        paymentMethod,
        paymentStatus: 'paid',
        gatewayOrderId: verifyJson.gatewayOrderId!,
        receiptCode: verifyJson.receiptCode,
        createdAtMs: Date.now(),
      };
      setLatestReceipt(receipt);
      setStep('receipt');
      setCardCvv('');
      setCardNumber('');
    } catch (err) {
      setStep('form');
      if (err instanceof Error && err.message.startsWith('{')) {
        handleFirestoreError(err, OperationType.CREATE, 'donations');
      }
      setErrorMsg(
        err instanceof Error ? err.message : 'Payment could not be completed.'
      );
    }
  };

  // ============================================================================
  // ACCEPT-ONLY PORTAL FOR LOGGED-IN TRUST / TEMPLE / EVENT ACCOUNTS (NO PAY UI)
  // ============================================================================
  if (accountRole === 'organizer') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-amber-200/80 pb-5">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-amber-800">
              {terms.traditionName} · {t.common.roleOrganizerTitle}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
              {t.donate.organizerTitle}
            </h2>
            <p className="text-sm text-stone-600 max-w-2xl">
              {t.donate.organizerSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onSwitchAccountRole('devotee')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white border border-amber-200 text-stone-800 rounded-xl hover:bg-yellow-50 transition-colors min-h-[40px] whitespace-nowrap shrink-0"
          >
            {isHi ? 'सामान्य श्रद्धालु मोड में जाएँ' : 'Switch to Devotee View'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Receiving Details Setup Form (Accept Only — Zero Payment Layout) */}
          <div className="lg:col-span-7 marble-card border border-amber-200/90 rounded-2xl p-6 space-y-5 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-amber-700" />
                <h3 className="font-display text-xl font-semibold text-stone-900">
                  {editingRecipientId
                    ? isHi
                      ? 'भुगतान विवरण संपादित करें'
                      : 'Update Receiving Details'
                    : isHi
                      ? 'दान स्वीकार करने का विवरण जोड़ें'
                      : 'Provide Details to Accept Money'}
                </h3>
              </div>
              {editingRecipientId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingRecipientId(null);
                    setOrgName('');
                    setOrgCity('');
                    setOrgUpiId('');
                    setOrgBankHolder('');
                    setOrgBankInfo('');
                    setOrgReg80G('');
                    setOrgDescription('');
                  }}
                  className="text-xs font-semibold text-amber-800 hover:underline"
                >
                  {isHi ? 'नया जोड़ें' : '+ Add New Instead'}
                </button>
              )}
            </div>

            {!userUid ? (
              <div className="p-6 bg-yellow-50 border border-amber-200 rounded-xl space-y-3 text-sm text-stone-700">
                <p>
                  {isHi
                    ? 'अपने ट्रस्ट, मंदिर या कार्यक्रम का विवरण प्रकाशित करने और सीधे दान प्राप्त करने के लिए Google से साइन इन करें।'
                    : 'Sign in with Google as a Trust, Temple, or Event organizer to publish your receiving account and accept donations.'}
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="px-5 py-2.5 text-xs font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308]"
                >
                  {t.nav.signIn}
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSaveRecipient(e)}
                className="space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    {isHi ? 'संस्थान का प्रकार' : 'Organization Category'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['trust', 'temple', 'event'] as const).map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => setOrgEntityType(kind)}
                        className={`py-2 text-xs font-semibold rounded-xl border capitalize transition-colors ${
                          orgEntityType === kind
                            ? 'bg-[#FEF08A] text-stone-950 border-amber-500'
                            : 'bg-white text-stone-700 border-amber-200 hover:bg-yellow-50'
                        }`}
                      >
                        {kind}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    {isHi
                      ? 'ट्रस्ट / मंदिर / कार्यक्रम का पूरा नाम'
                      : 'Official Trust / Temple / Event Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="E.g. Shri Parshwanath Jain Seva Trust"
                    className="w-full px-3 py-2.5 text-sm bg-white border border-amber-200 rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      {isHi ? 'राज्य' : 'State'}
                    </label>
                    <select
                      value={orgState}
                      onChange={(e) => setOrgState(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm bg-white border border-amber-200 rounded-xl"
                    >
                      {INDIAN_STATES.filter((s) => s !== 'All States').map(
                        (st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      {isHi ? 'शहर' : 'City'}
                    </label>
                    <input
                      type="text"
                      required
                      value={orgCity}
                      onChange={(e) => setOrgCity(e.target.value)}
                      placeholder="Palitana / Jaipur / Mumbai"
                      className="w-full px-3 py-2.5 text-sm bg-white border border-amber-200 rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      {isHi
                        ? 'स्वीकार करने हेतु UPI ID'
                        : 'Receiving UPI ID (for Devotees)'}
                    </label>
                    <input
                      type="text"
                      required
                      value={orgUpiId}
                      onChange={(e) => setOrgUpiId(e.target.value)}
                      placeholder="trustname@sbi"
                      className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-amber-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      {isHi ? 'खाता धारक का नाम' : 'Bank Account Holder Name'}
                    </label>
                    <input
                      type="text"
                      required
                      value={orgBankHolder}
                      onChange={(e) => setOrgBankHolder(e.target.value)}
                      placeholder="Registered Trust Account Name"
                      className="w-full px-3 py-2.5 text-sm bg-white border border-amber-200 rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      {isHi
                        ? 'बैंक व IFSC विवरण (वैकल्पिक)'
                        : 'Bank & IFSC Summary (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={orgBankInfo}
                      onChange={(e) => setOrgBankInfo(e.target.value)}
                      placeholder="HDFC · IFSC HDFC0001234 · A/C ••4812"
                      className="w-full px-3 py-2.5 text-sm bg-white border border-amber-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      {isHi
                        ? '80G / ट्रस्ट पंजीकरण संख्या'
                        : '80G / Trust Reg No. (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={orgReg80G}
                      onChange={(e) => setOrgReg80G(e.target.value)}
                      placeholder="E.g. E-12345 / 80G"
                      className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-amber-200 rounded-xl"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    {isHi
                      ? 'दान का उद्देश्य व विवरण'
                      : 'Seva Purpose & Cause Description'}
                  </label>
                  <textarea
                    rows={2}
                    value={orgDescription}
                    onChange={(e) => setOrgDescription(e.target.value)}
                    placeholder="E.g. Jivdaya Gaushala, Temple Nirman, or Chaturmas Ahara Seva..."
                    className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
                  />
                </div>

                {orgError && (
                  <div className="px-3.5 py-2.5 text-xs bg-red-50 border border-red-200 text-red-800 rounded-xl">
                    {orgError}
                  </div>
                )}

                {orgNotice && (
                  <div className="px-3.5 py-2.5 text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl">
                    {orgNotice}
                  </div>
                )}

                <div className="flex items-center justify-between gap-4 pt-2">
                  <div className="flex items-center gap-1.5 text-xs text-stone-600">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {isHi
                        ? 'केवल दान स्वीकार पोर्टल (पेमेंट लेआउट बंद)'
                        : 'Accept-only mode — devotees pay you directly'}
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={orgSaving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] disabled:opacity-50 min-h-[44px]"
                  >
                    <Plus className="w-4 h-4" />
                    {orgSaving
                      ? t.common.saving
                      : editingRecipientId
                        ? isHi
                          ? 'विवरण अपडेट करें'
                          : 'Update Details'
                        : isHi
                          ? 'स्वीकार खाता सहेजें'
                          : 'Publish Receiving Account'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Right: Registered Receiving Profiles + Incoming Donations Ledger */}
          <div className="lg:col-span-5 space-y-5">
            <div className="marble-card border border-amber-200/90 rounded-2xl p-5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <IndianRupee className="w-4 h-4 text-amber-700" />
                  <h3 className="font-display text-lg font-semibold text-stone-900">
                    {isHi ? 'आपके सक्रिय प्राप्तकर्ता खाते' : 'Your Active Receiving Profiles'}
                  </h3>
                </div>
                <span className="font-mono text-sm font-bold text-amber-800 tabular-nums">
                  ₹{totalCollectedInr.toLocaleString('en-IN')}
                </span>
              </div>

              {myRecipients.length === 0 ? (
                <p className="text-sm text-stone-600">
                  {isHi
                    ? 'बाईं ओर फॉर्म भरकर अपना ट्रस्ट, मंदिर या कार्यक्रम पंजीकृत करें ताकि श्रद्धालु आपको भुगतान कर सकें।'
                    : 'Register your Trust, Temple, or Event details on the left so devotees can send contributions to you.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {myRecipients.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-3.5 bg-white border border-amber-200 rounded-xl space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-amber-800">
                          {rec.entityType} · {rec.city}
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditRecipient(rec)}
                          className="text-xs font-semibold text-amber-800 hover:underline"
                        >
                          {isHi ? 'संपादित करें' : 'Edit'}
                        </button>
                      </div>
                      <div className="font-display text-base font-semibold text-stone-900">
                        {rec.name}
                      </div>
                      <div className="text-xs font-mono text-stone-700">
                        UPI: {rec.upiId}
                      </div>
                      <div className="flex items-center justify-between text-xs text-stone-500 pt-1">
                        <span>{rec.bankAccountHolder}</span>
                        <span className="font-mono font-semibold text-stone-900 tabular-nums">
                          ₹{rec.totalReceivedInr.toLocaleString('en-IN')} received
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="marble-card border border-amber-200/90 rounded-2xl p-5 space-y-4 shadow-xs">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-amber-700" />
                <h3 className="font-display text-lg font-semibold text-stone-900">
                  {t.donate.organizerLedgerTitle}
                </h3>
              </div>

              {receivedDonations.length === 0 ? (
                <p className="text-sm text-stone-600">
                  {t.donate.organizerNoReceived}
                </p>
              ) : (
                <div className="space-y-3 max-h-[320px] overflow-y-auto">
                  {receivedDonations.map((d) => (
                    <div
                      key={d.id}
                      className="p-3.5 bg-white border border-amber-200 rounded-xl space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-stone-900">
                          {d.donorName}
                        </span>
                        <span className="font-mono font-bold text-amber-800 tabular-nums">
                          +₹{d.amountInr.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="text-xs text-stone-600">
                        {d.targetName}
                      </div>
                      <div className="text-[11px] font-mono text-stone-500">
                        {d.receiptCode} · {d.paymentMethod}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // NORMAL DEVOTEE PAYMENT CHECKOUT VIEW (PAYS TRUSTS, TEMPLES & EVENTS)
  // ============================================================================
  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-amber-200/80 pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-amber-800">
            {terms.traditionName} · {t.donate.eyebrow}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
            {terms.sevaLabel}
          </h2>
          <p className="text-sm text-stone-600 max-w-2xl">
            {isHi
              ? 'पंजीकृत ट्रस्ट, जैन मंदिर या राज्यवार संघ कार्यक्रम को क्रिप्टोग्राफ़िक सत्यापित रसीद के साथ सीधा दान करें।'
              : 'Contribute directly toward a registered Trust, Jain Temple, or state-wise Sangha event with verified receipts.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSwitchAccountRole('organizer')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white border border-amber-200 text-stone-800 rounded-xl hover:bg-yellow-50 transition-colors min-h-[40px] whitespace-nowrap shrink-0"
        >
          <Building2 className="w-4 h-4 text-amber-700" />
          {isHi
            ? 'ट्रस्ट / मंदिर / कार्यक्रम के रूप में धन स्वीकार करें'
            : 'Trust / Temple / Event? Accept Money'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Payment Gateway Form */}
        <div className="lg:col-span-7 marble-card border border-amber-200/90 rounded-2xl p-6 shadow-xs">
          {step === 'receipt' && latestReceipt ? (
            <div className="space-y-5 py-4">
              <div className="flex items-center gap-3 text-emerald-700">
                <CheckCircle2 className="w-8 h-8 shrink-0" />
                <div>
                  <h3 className="font-display text-xl font-semibold text-stone-900">
                    {t.donate.confirmed}
                  </h3>
                  <p className="text-xs text-stone-600">
                    Anumodana for your generous Seva toward{' '}
                    {latestReceipt.targetName}.
                  </p>
                </div>
              </div>

              <div className="p-4 bg-white border border-amber-200 rounded-xl space-y-2 text-sm font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="text-stone-500">Receipt ID</span>
                  <span className="font-semibold text-stone-900">
                    {latestReceipt.receiptCode}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Order Ref</span>
                  <span className="text-stone-800">
                    {latestReceipt.gatewayOrderId}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Amount</span>
                  <span className="font-bold text-amber-800">
                    ₹{latestReceipt.amountInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Method</span>
                  <span>{latestReceipt.paymentMethod}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStep('form')}
                className="px-5 py-2.5 text-sm font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308]"
              >
                Make Another Contribution
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleCheckout(e)} className="space-y-5">
              {/* Target Type Toggle */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-stone-700">
                  1. {t.donate.targetTypeLabel}
                </label>
                <div className="grid grid-cols-3 gap-2 p-1 bg-yellow-100/70 border border-amber-200/70 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setTargetType('trust');
                      if (sevaRecipients[0]) {
                        setSelectedTargetId(sevaRecipients[0].id);
                        setCustomTargetName(sevaRecipients[0].name);
                      }
                    }}
                    className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors ${
                      targetType === 'trust'
                        ? 'bg-white text-stone-950 shadow-sm border border-amber-300'
                        : 'text-stone-700'
                    }`}
                  >
                    {t.donate.trustOption} ({sevaRecipients.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetType('temple');
                      if (temples[0]) {
                        setSelectedTargetId(temples[0].id);
                        setCustomTargetName(temples[0].name);
                      }
                    }}
                    className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors ${
                      targetType === 'temple'
                        ? 'bg-white text-stone-950 shadow-sm border border-amber-300'
                        : 'text-stone-700'
                    }`}
                  >
                    {t.donate.templeOption}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetType('event');
                      if (events[0]) {
                        setSelectedTargetId(events[0].id);
                        setCustomTargetName(`${events[0].title} (${events[0].city})`);
                      }
                    }}
                    className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors ${
                      targetType === 'event'
                        ? 'bg-white text-stone-950 shadow-sm border border-amber-300'
                        : 'text-stone-700'
                    }`}
                  >
                    {t.donate.eventOption}
                  </button>
                </div>

                {availableTargets.length > 0 && (
                  <select
                    value={selectedTargetId}
                    onChange={(e) => {
                      setSelectedTargetId(e.target.value);
                      const found = availableTargets.find(
                        (x) => x.id === e.target.value
                      );
                      if (found) setCustomTargetName(found.name);
                    }}
                    className="w-full px-3 py-2.5 text-sm border border-amber-200 rounded-xl bg-white"
                  >
                    {availableTargets.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  type="text"
                  required
                  value={customTargetName}
                  onChange={(e) => setCustomTargetName(e.target.value)}
                  placeholder={t.donate.customRecipient}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-amber-200 rounded-xl"
                />

                {/* Verified Receiving Details Card for selected Trust / Temple / Event */}
                {activeTrustRecipient && (
                  <div className="p-3.5 rounded-xl bg-yellow-50 border border-amber-300 space-y-1 text-xs text-stone-700">
                    <div className="flex items-center justify-between font-semibold text-amber-900">
                      <span>
                        Verified {activeTrustRecipient.entityType.toUpperCase()} Receiving Account
                      </span>
                      {activeTrustRecipient.reg80G && (
                        <span className="font-mono">
                          80G: {activeTrustRecipient.reg80G}
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-stone-900">
                      Payee UPI: {activeTrustRecipient.upiId} · Holder:{' '}
                      {activeTrustRecipient.bankAccountHolder}
                    </div>
                    {activeTrustRecipient.bankInfo && (
                      <div className="text-stone-600">
                        {activeTrustRecipient.bankInfo}
                      </div>
                    )}
                    <p className="text-stone-600">
                      {activeTrustRecipient.description}
                    </p>
                  </div>
                )}
              </div>

              {/* Amount Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-stone-700">
                  2. {t.donate.amountLabel}
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {PRESET_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmountInr(amt)}
                      className={`py-2 text-xs font-mono font-semibold rounded-xl border tabular-nums transition-colors ${
                        amountInr === amt
                          ? 'bg-stone-900 text-[#FEF08A] border-stone-900'
                          : 'bg-white text-stone-800 border-amber-200 hover:bg-yellow-50'
                      }`}
                    >
                      ₹{amt.toLocaleString('en-IN')}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={11}
                  max={10000000}
                  required
                  value={amountInr}
                  onChange={(e) => setAmountInr(Number(e.target.value))}
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-white border border-amber-200 rounded-xl"
                />
              </div>

              {/* Payment Gateway Method */}
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-stone-700">
                  3. {t.donate.methodLabel}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('UPI')}
                    className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-xl border ${
                      paymentMethod === 'UPI'
                        ? 'border-amber-500 bg-[#FEF08A] text-stone-950'
                        : 'border-amber-200 bg-white text-stone-700'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" />
                    UPI
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Card')}
                    className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-xl border ${
                      paymentMethod === 'Card'
                        ? 'border-amber-500 bg-[#FEF08A] text-stone-950'
                        : 'border-amber-200 bg-white text-stone-700'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('NetBanking')}
                    className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-xl border ${
                      paymentMethod === 'NetBanking'
                        ? 'border-amber-500 bg-[#FEF08A] text-stone-950'
                        : 'border-amber-200 bg-white text-stone-700'
                    }`}
                  >
                    <Landmark className="w-4 h-4" />
                    NetBanking
                  </button>
                </div>

                {paymentMethod === 'UPI' && (
                  <input
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="Enter your UPI ID (e.g., name@okhdfcbank)"
                    className="w-full px-3 py-2.5 text-sm bg-white border border-amber-200 rounded-xl"
                  />
                )}

                {paymentMethod === 'Card' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      required
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      placeholder="Card Number"
                      className="sm:col-span-3 px-3 py-2.5 text-sm font-mono bg-white border border-amber-200 rounded-xl"
                    />
                    <input
                      type="text"
                      required
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="MM/YY"
                      className="px-3 py-2.5 text-sm font-mono bg-white border border-amber-200 rounded-xl"
                    />
                    <input
                      type="password"
                      required
                      maxLength={4}
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      placeholder="CVV"
                      className="px-3 py-2.5 text-sm font-mono bg-white border border-amber-200 rounded-xl"
                    />
                  </div>
                )}

                {paymentMethod === 'NetBanking' && (
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-amber-200 rounded-xl bg-white"
                  >
                    <option value="HDFC Bank">HDFC Bank</option>
                    <option value="ICICI Bank">ICICI Bank</option>
                    <option value="State Bank of India">State Bank of India</option>
                    <option value="Axis Bank">Axis Bank</option>
                    <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
                  </select>
                )}
              </div>

              {errorMsg && (
                <div className="px-3.5 py-2.5 text-xs bg-red-50 border border-red-200 text-red-800 rounded-xl">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center justify-between gap-4 pt-2">
                <div className="flex items-center gap-1.5 text-xs text-stone-600">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>HMAC-verified gateway transaction</span>
                </div>
                <button
                  type="submit"
                  disabled={step === 'processing'}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors disabled:opacity-50 min-h-[44px]"
                >
                  <HeartHandshake className="w-4 h-4" />
                  {step === 'processing'
                    ? t.donate.processing
                    : `Pay ₹${Number(amountInr || 0).toLocaleString('en-IN')}`}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Private Donor Receipt Ledger */}
        <div className="lg:col-span-5 marble-card border border-amber-200/90 rounded-2xl p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-amber-700" />
            <h3 className="font-display text-lg font-semibold text-stone-900">
              {t.donate.recentReceipts}
            </h3>
          </div>

          {!userUid ? (
            <div className="p-5 bg-white border border-amber-200 rounded-xl text-sm text-stone-600 space-y-3">
              <p>Sign in with Google to view your private donation receipts.</p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="px-4 py-2 text-xs font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl"
              >
                Sign In to View Receipts
              </button>
            </div>
          ) : donations.length === 0 ? (
            <p className="text-sm text-stone-500">
              {t.donate.noReceipts}
            </p>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto">
              {donations.map((d) => (
                <div
                  key={d.id}
                  className="p-3.5 bg-white border border-amber-200 rounded-xl space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-stone-900">
                      {d.receiptCode}
                    </span>
                    <span className="font-mono font-bold text-amber-800 tabular-nums">
                      ₹{d.amountInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-stone-800">
                    {d.targetName}
                  </div>
                  <div className="text-xs text-stone-500">
                    {d.targetType === 'trust'
                      ? 'Trust Seva'
                      : d.targetType === 'temple'
                        ? 'Temple Seva'
                        : 'Event Seva'}{' '}
                    · {d.paymentMethod}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
