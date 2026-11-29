import React, { useState } from 'react';
import { ChevronRight, Home, Plus, RotateCcw, Trash2, Volume2, X } from 'lucide-react';
import { useHando } from '../../context/HandoContext';
import { t } from '../../utils/i18n';
import { speakText } from '../../utils/speech';

export const SettingsScreen: React.FC = () => {
  const {
    shopProfile,
    settings,
    staff,
    navigate,
    goHome,
    setLanguageOrigin,
    toggleSetting,
    toggleTheme,
    addStaffMember,
    toggleStaffDeliverPermission,
    removeStaffMember,
    resetDemoData,
    clearAllRecords,
    firebaseUser,
    logout,
    showToast,
  } = useHando();

  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState('Counter Desk');
  const [newStaffEmail, setNewStaffEmail] = useState('');

  const languageSummary = (() => {
    const names: string[] = [];
    if (settings.voiceLanguages.includes('hi') || settings.voiceLanguages.includes('hinglish')) {
      names.push('Hindi');
    }
    if (settings.voiceLanguages.includes('ta') || settings.voiceLanguages.includes('tanglish')) {
      names.push('Tamil');
    }
    if (settings.voiceLanguages.includes('en')) {
      names.push('English');
    }
    return names.length ? names.join(' + ') : 'Hindi + English';
  })();

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newStaffName.trim();
    const cleanEmail = newStaffEmail.trim().toLowerCase();
    const cleanRole = newStaffRole.trim() || 'Counter Desk';

    if (!cleanName) {
      showToast('Enter staff member name');
      return;
    }

    if (!cleanEmail) {
      showToast('Enter staff Gmail address');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      showToast(t(lang, 'validGmailRequired'));
      return;
    }

    // Do NOT add self as counter staff
    const selfEmail = firebaseUser?.email?.trim().toLowerCase();
    if (selfEmail && cleanEmail === selfEmail) {
      showToast(t(lang, 'cannotAddSelf'));
      return;
    }

    const alreadyAdded = staff.some(
      (m) => (m.email || m.phone || '').trim().toLowerCase() === cleanEmail
    );
    if (alreadyAdded) {
      showToast('This staff member is already added');
      return;
    }

    addStaffMember({
      name: cleanName,
      role: cleanRole,
      email: cleanEmail,
      phone: cleanEmail,
      canDeliver: true,
    });
    setNewStaffName('');
    setNewStaffEmail('');
    showToast('Staff member added');
  };

  return (
    <div className="relative flex-1 flex flex-col gap-3 px-5 pt-7 pb-5 overflow-hidden">
      <div className="flex justify-between items-center shrink-0 gap-2">
        <div className="font-doto font-black text-[28px]">{t(lang, 'settings')}</div>
        <button
          type="button"
          onClick={goHome}
          className={`h-10 px-3 rounded-full flex items-center gap-1.5 text-xs font-medium hando-tap cursor-pointer border ${
            isDark
              ? 'bg-white/8 border-white/20 text-white'
              : 'bg-white/75 border-black/15 text-[#141416]'
          }`}
        >
          <Home className="w-3.5 h-3.5" />
          <span>{t(lang, 'home')}</span>
        </button>
      </div>

      <div className="hando-screen-flow flex flex-col gap-3 pr-0.5">
        {/* Profile & Shop Info Card */}
        <div
          className={`rounded-[28px] px-[18px] py-1 ${
            isDark ? 'hando-card-dark' : 'hando-card-light'
          }`}
        >
          <button
            type="button"
            onClick={() => navigate('edit_profile')}
            className={`w-full min-h-[68px] flex justify-between items-center gap-3 text-left bg-transparent border-0 border-b border-dotted cursor-pointer text-inherit ${
              isDark ? 'border-[#66666e]' : 'border-[#b8b8c0]'
            }`}
          >
            <span>
              <span className="block font-bold">{t(lang, 'editProfile')}</span>
              <span className={`block text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                {shopProfile.ownerName} · {t(lang, 'mobileNumber')}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-70" />
          </button>

          <button
            type="button"
            onClick={() => navigate('edit_profile')}
            className="w-full min-h-[68px] flex justify-between items-center gap-3 text-left bg-transparent border-0 cursor-pointer text-inherit"
          >
            <span>
              <span className="block font-bold">{shopProfile.shopName}</span>
              <span className={`block text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                {shopProfile.address} · {shopProfile.hours}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-70" />
          </button>
        </div>

        {/* Voice Section */}
        <div className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>{t(lang, 'voiceSection')}</div>
        <div
          className={`rounded-[28px] px-[18px] py-1 ${
            isDark ? 'hando-card-dark' : 'hando-card-light'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setLanguageOrigin('settings');
              navigate('language');
            }}
            className={`w-full min-h-[68px] flex justify-between items-center gap-3 text-left bg-transparent border-0 border-b border-dotted cursor-pointer text-inherit ${
              isDark ? 'border-[#66666e]' : 'border-[#b8b8c0]'
            }`}
          >
            <span>
              <span className="block font-bold">{t(lang, 'languageLabel')}</span>
              <span className={`block text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                {languageSummary}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-70" />
          </button>

          <div
            className={`min-h-[68px] flex justify-between items-center gap-3 border-b border-dotted ${
              isDark ? 'border-[#66666e]' : 'border-[#b8b8c0]'
            }`}
          >
            <span>
              <span className="block font-bold">{t(lang, 'spokenReadBack')}</span>
              <span className={`block text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                {t(lang, 'repeatEntryAloud')}
              </span>
            </span>
            <button
              type="button"
              onClick={() => toggleSetting('spokenReadBack')}
              aria-label="Spoken read-back"
              aria-pressed={settings.spokenReadBack}
              className="shrink-0 w-14 h-11 flex items-center bg-transparent border-0 p-0 cursor-pointer"
            >
              <span
                className={`flex items-center w-14 h-8 p-[3px] rounded-full transition-colors ${
                  settings.spokenReadBack
                    ? 'bg-[#d71921] justify-end'
                    : isDark
                    ? 'bg-white/20 justify-start'
                    : 'bg-black/20 justify-start'
                }`}
              >
                <span className="w-[26px] h-[26px] rounded-full bg-white shadow-xs" />
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const sample =
                lang === 'hi'
                  ? 'नमस्ते, रमेश कुमार का मिक्सर ग्राइंडर टैग 042 पर सेव हो गया है।'
                  : lang === 'ta'
                  ? 'வணக்கம், ரமேஷ் குமார் மிக்ஸர் கிரைண்டர் டேக் 042 சேமிக்கப்பட்டது.'
                  : 'Namaste, Ramesh Kumar mixer grinder is saved with tag 042. Sahi hai?';
              speakText(sample, lang, true);
              showToast('Playing spoken read-back test');
            }}
            className="w-full min-h-[60px] flex justify-between items-center gap-3 text-left bg-transparent border-0 cursor-pointer text-inherit"
          >
            <span>
              <span className="block font-bold">{t(lang, 'testSpokenVoice')}</span>
              <span className={`block text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                {t(lang, 'tapToHearSample')}
              </span>
            </span>
            <Volume2 className="w-5 h-5 text-[#d71921] shrink-0" />
          </button>
        </div>

        {/* Shop Section */}
        <div className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>{t(lang, 'shopSection')}</div>
        <div
          className={`rounded-[28px] px-[18px] py-1 ${
            isDark ? 'hando-card-dark' : 'hando-card-light'
          }`}
        >
          <div
            className={`min-h-[68px] flex justify-between items-center gap-3 border-b border-dotted ${
              isDark ? 'border-[#66666e]' : 'border-[#b8b8c0]'
            }`}
          >
            <span>
              <span className="block font-bold">{t(lang, 'updateReminders')}</span>
              <span className={`block text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                {t(lang, 'alertBeforeDue')}
              </span>
            </span>
            <button
              type="button"
              onClick={() => toggleSetting('updateReminders')}
              aria-label={t(lang, 'updateReminders')}
              aria-pressed={settings.updateReminders}
              className="shrink-0 w-14 h-11 flex items-center bg-transparent border-0 p-0 cursor-pointer"
            >
              <span
                className={`flex items-center w-14 h-8 p-[3px] rounded-full transition-colors ${
                  settings.updateReminders
                    ? 'bg-[#d71921] justify-end'
                    : isDark
                    ? 'bg-white/20 justify-start'
                    : 'bg-black/20 justify-start'
                }`}
              >
                <span className="w-[26px] h-[26px] rounded-full bg-white shadow-xs" />
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowStaffModal(true)}
            className={`w-full min-h-[68px] flex justify-between items-center gap-3 text-left bg-transparent border-0 border-b border-dotted cursor-pointer text-inherit ${
              isDark ? 'border-[#66666e]' : 'border-[#b8b8c0]'
            }`}
          >
            <span>
              <span className="block font-bold">{t(lang, 'counterStaff')}</span>
              <span className={`block text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                {staff.length}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-70" />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="w-full min-h-[68px] flex justify-between items-center gap-3 text-left bg-transparent border-0 cursor-pointer text-inherit"
          >
            <span>
              <span className="block font-bold">{t(lang, 'themeLabel')}</span>
              <span className={`block text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                {isDark ? 'Dark · tap to preview light' : 'Light · tap to preview dark'}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-70" />
          </button>
        </div>

        {/* Clear Records, Load Demo Data & Log out */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={clearAllRecords}
            className={`flex-1 h-11 rounded-full flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer border ${
              isDark
                ? 'bg-white/6 border-white/15 text-[#cfcfd5] hover:bg-white/10'
                : 'bg-white/80 border-black/12 text-[#3a3a40] hover:bg-white'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t(lang, 'clearRecords')}</span>
          </button>
          <button
            type="button"
            onClick={resetDemoData}
            className={`flex-1 h-11 rounded-full flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer border ${
              isDark
                ? 'bg-white/6 border-white/15 text-[#cfcfd5] hover:bg-white/10'
                : 'bg-white/80 border-black/12 text-[#3a3a40] hover:bg-white'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t(lang, 'loadDemoData')}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => (firebaseUser ? logout() : navigate('login'))}
          className="h-11 flex-none flex items-center justify-center font-bold text-[15px] text-[#d71921] cursor-pointer bg-transparent border-0"
        >
          {firebaseUser ? t(lang, 'logOut') : 'Sign in to sync your shop'}
        </button>
      </div>

      {/* Counter Staff Management Sheet */}
      {showStaffModal && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs flex items-end p-4"
          onClick={() => setShowStaffModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-h-[82%] rounded-[28px] p-5 flex flex-col gap-3 shadow-2xl overflow-hidden ${
              isDark
                ? 'bg-[#141418] border border-white/20 text-white'
                : 'bg-white border border-black/15 text-[#141416]'
            }`}
          >
            <div className="flex items-center justify-between shrink-0">
              <div className="font-doto font-black text-xl">{t(lang, 'counterStaffTitle')}</div>
              <button
                type="button"
                onClick={() => setShowStaffModal(false)}
                aria-label="Close staff modal"
                className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                  isDark ? 'bg-white/10 text-white' : 'bg-black/8 text-[#141416]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto hando-scroll flex flex-col gap-2">
              {staff.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-2xl p-3 flex items-center justify-between gap-2 ${
                    isDark ? 'bg-white/6 border border-white/12' : 'bg-[#f4f4f0] border border-black/10'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">{m.name}</div>
                    <div className={`text-xs ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                      {m.role} · {m.email || m.phone}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleStaffDeliverPermission(m.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer border ${
                        m.canDeliver
                          ? 'bg-[#d71921] text-white border-[#d71921]'
                          : isDark
                          ? 'bg-white/8 border-white/20 text-[#b9b9c0]'
                          : 'bg-white border-black/15 text-[#5f5f67]'
                      }`}
                    >
                      {m.canDeliver ? t(lang, 'canDeliver') : t(lang, 'viewOnly')}
                    </button>
                    {m.role !== 'Owner' && (
                      <button
                        type="button"
                        onClick={() => removeStaffMember(m.id)}
                        aria-label={`Remove ${m.name}`}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[#ff5a52] bg-transparent border-0 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddStaff} className="flex flex-col gap-2 pt-1 shrink-0">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder={t(lang, 'staffNamePlaceholder')}
                  className={`flex-1 h-10 rounded-xl px-3 text-sm outline-none ${
                    isDark ? 'bg-white/8 border border-white/18 text-white' : 'bg-[#f4f4f0] border border-black/12'
                  }`}
                />
                <input
                  type="text"
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value)}
                  placeholder={t(lang, 'rolePlaceholder')}
                  className={`w-28 h-10 rounded-xl px-3 text-sm outline-none ${
                    isDark ? 'bg-white/8 border border-white/18 text-white' : 'bg-[#f4f4f0] border border-black/12'
                  }`}
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={newStaffEmail}
                  onChange={(e) => setNewStaffEmail(e.target.value)}
                  placeholder={t(lang, 'staffGmailPlaceholder')}
                  className={`flex-1 h-10 rounded-xl px-3 text-sm outline-none ${
                    isDark ? 'bg-white/8 border border-white/18 text-white placeholder:text-white/40' : 'bg-[#f4f4f0] border border-black/12 placeholder:text-black/40'
                  }`}
                />
                <button
                  type="submit"
                  className="h-10 px-4 rounded-xl bg-[#d71921] text-white font-bold text-xs flex items-center gap-1 cursor-pointer hando-tap border-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t(lang, 'addBtn')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
