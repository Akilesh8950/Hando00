import React, { useEffect, useRef, useState } from 'react';
import { Home, Maximize2, Minimize2, Moon, Phone, MessageSquare, RotateCcw, Sun, X } from 'lucide-react';
import { useHando } from '../context/HandoContext';

export const PhoneFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    isAuthenticated,
    currentScreen,
    goHome,
    shopProfile,
    settings,
    toggleTheme,
    resetDemoData,
    toastMessage,
    clearToast,
    callSheet,
    closeCallSheet,
    showToast,
  } = useHando();
  const isDark = settings.theme === 'dark';

  const [fitToScreen, setFitToScreen] = useState(true);
  const [scale, setScale] = useState(1);
  const screenViewportRef = useRef<HTMLDivElement>(null);
  const [isDesktop, setIsDesktop] = useState(
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );

  useEffect(() => {
    const computeScale = () => {
      const desktop = window.innerWidth >= 640;
      setIsDesktop(desktop);
      if (!desktop) {
        setScale(1);
        return;
      }
      if (!fitToScreen) {
        setScale(1);
        return;
      }
      const availH = window.innerHeight - 76;
      const availW = window.innerWidth - 32;
      const next = Math.min(1, availH / 864, availW / 410);
      setScale(Math.max(0.62, Number(next.toFixed(3))));
    };
    computeScale();
    window.addEventListener('resize', computeScale);
    return () => window.removeEventListener('resize', computeScale);
  }, [fitToScreen]);

  useEffect(() => {
    if (screenViewportRef.current) screenViewportRef.current.scrollTop = 0;
  }, [currentScreen]);

  return (
    <div
      className={`fixed inset-0 overflow-hidden flex flex-col items-center justify-center transition-colors duration-300 ${
        isDark ? 'bg-[#050507] text-white' : 'bg-[#e3e3de] text-[#141416]'
      }`}
    >
      {/* Fixed Desktop / Tablet preview controls bar */}
      <div className="hidden sm:flex shrink-0 items-center justify-between gap-3 w-full max-w-[420px] px-2 pt-2.5 pb-2">
        <div className="flex items-center gap-2">
          <img
            src={
              isDark
                ? '/assets/aistudio/ea15e6599af2a70c35e22e0188bb83ed_a614474e.png'
                : '/assets/aistudio/976d5d1a66327d88502dca8968a74796_d275cd44.png'
            }
            alt="Hando"
            className="w-5 h-5 object-contain"
          />
          <span className="font-doto text-xs font-bold tracking-wider opacity-80">HANDO · 390×844</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFitToScreen((v) => !v)}
            aria-label={fitToScreen ? 'Use 100% scale' : 'Fit phone to screen'}
            title={fitToScreen ? 'Switch to 100% scale' : 'Fit to screen'}
            className={`h-8 px-2.5 rounded-full text-xs font-medium flex items-center gap-1.5 border transition cursor-pointer ${
              isDark
                ? 'bg-white/8 border-white/15 text-white hover:bg-white/14'
                : 'bg-white/80 border-black/15 text-[#141416] hover:bg-white'
            }`}
          >
            {fitToScreen ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
            <span>{fitToScreen ? 'Fit' : '100%'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Preview light theme' : 'Preview dark theme'}
            className={`h-8 px-2.5 rounded-full text-xs font-medium flex items-center gap-1.5 border transition cursor-pointer ${
              isDark
                ? 'bg-white/8 border-white/15 text-white hover:bg-white/14'
                : 'bg-white/80 border-black/15 text-[#141416] hover:bg-white'
            }`}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{isDark ? 'Light' : 'Dark'}</span>
          </button>
          {isAuthenticated && currentScreen !== 'main' && currentScreen !== 'loading' && (
            <button
              type="button"
              onClick={goHome}
              aria-label="Return to Home"
              title="Return to Home"
              className={`h-8 px-2.5 rounded-full text-xs font-medium flex items-center gap-1 border transition cursor-pointer ${
                isDark
                  ? 'bg-white/8 border-white/15 text-white hover:bg-white/14'
                  : 'bg-white/80 border-black/15 text-[#141416] hover:bg-white'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
          )}
          {isAuthenticated && (
            <button
              type="button"
              onClick={resetDemoData}
              aria-label="Load sample demo data"
              title="Load sample demo data"
              className={`h-8 px-2.5 rounded-full text-xs font-medium flex items-center gap-1 border transition cursor-pointer ${
                isDark
                  ? 'bg-white/8 border-white/15 text-white hover:bg-white/14'
                  : 'bg-white/80 border-black/15 text-[#141416] hover:bg-white'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Demo</span>
            </button>
          )}
        </div>
      </div>

      {/* Fixed-position centered stage for the simulated mobile screen */}
      <div className="flex-1 w-full flex items-center justify-center overflow-hidden">
        <div
          className="relative w-full h-full sm:flex-none"
          style={
            isDesktop
              ? { width: `${Math.round(390 * scale)}px`, height: `${Math.round(844 * scale)}px` }
              : undefined
          }
        >
          <div
            className={`relative w-full h-full sm:w-[390px] sm:h-[844px] sm:rounded-[44px] overflow-hidden ${
              isDark ? 'dark hando-dots-dark text-white' : 'hando-dots-light text-[#141416]'
            } sm:ring-[10px] ${
              isDark
                ? 'sm:ring-[#18181d] sm:shadow-[0_28px_80px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.12)]'
                : 'sm:ring-[#1f1f24] sm:shadow-[0_28px_70px_rgba(0,0,0,0.28),0_0_0_1px_rgba(0,0,0,0.18)]'
            }`}
            style={{
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          >
            {/* Subtle earpiece speaker notch on desktop frame */}
            <div
              aria-hidden="true"
              className="hidden sm:block absolute top-2 left-1/2 -translate-x-1/2 w-[84px] h-[5px] rounded-full bg-white/15 z-40 pointer-events-none"
            />

            {/* Main Screen Viewport */}
            <div
              ref={screenViewportRef}
              className="hando-screen-viewport relative w-full h-full flex flex-col overflow-y-auto overflow-x-hidden hando-scroll"
            >
              {children}
            </div>

            {/* In-frame Toast Notification */}
            {toastMessage && (
              <div className="absolute top-5 left-4 right-4 z-50 flex justify-center pointer-events-none">
                <button
                  type="button"
                  onClick={clearToast}
                  className="pointer-events-auto max-w-full px-4 py-2.5 rounded-full text-xs font-medium shadow-xl flex items-center gap-2 bg-[#d71921] text-white border border-white/25 cursor-pointer"
                >
                  <span className="truncate">{toastMessage}</span>
                  <X className="w-3.5 h-3.5 shrink-0 opacity-85" />
                </button>
              </div>
            )}

            {/* In-frame Call / Message Bottom Sheet */}
            {callSheet && (
              <div
                className="absolute inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end p-4"
                onClick={closeCallSheet}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`w-full rounded-[28px] p-5 flex flex-col gap-3.5 shadow-2xl ${
                    isDark
                      ? 'bg-[#141418] border border-white/20 text-white'
                      : 'bg-white border border-black/15 text-[#141416]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-full bg-[#d71921] text-white flex items-center justify-center">
                        {callSheet.mode === 'call' ? (
                          <Phone className="w-5 h-5" />
                        ) : (
                          <MessageSquare className="w-5 h-5" />
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-base">
                          {callSheet.mode === 'call' ? `Call ${callSheet.name}` : `Message ${callSheet.name}`}
                        </div>
                        <div className={`text-xs ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                          +91 {callSheet.phone}
                          {callSheet.itemTag ? ` · ${callSheet.itemTag}` : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={closeCallSheet}
                      aria-label="Close"
                      className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                        isDark ? 'bg-white/10 text-white' : 'bg-black/8 text-[#141416]'
                      }`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {callSheet.mode === 'message' ? (
                    <div className="flex flex-col gap-2">
                      {[
                        `Namaste ${callSheet.name.split(' ')[0]} ji, aapka item counter par ready hai. Pickup ke liye aa sakte hain.`,
                        `Hello ${callSheet.name.split(' ')[0]}, status update from ${shopProfile.shopName}.`,
                      ].map((msg, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            showToast(`Message copied/prepared for ${callSheet.name}`);
                            closeCallSheet();
                          }}
                          className={`text-left text-xs leading-relaxed p-3 rounded-2xl border cursor-pointer hando-tap ${
                            isDark
                              ? 'bg-white/8 border-white/15 hover:bg-white/12'
                              : 'bg-[#f4f4f0] border-black/10 hover:bg-[#ebebea]'
                          }`}
                        >
                          “{msg}”
                        </button>
                      ))}
                    </div>
                  ) : (
                    <a
                      href={`tel:+91${callSheet.phone.replace(/\D/g, '').slice(0, 15)}`}
                      onClick={() => {
                        showToast(`Dialing +91 ${callSheet.phone}...`);
                        closeCallSheet();
                      }}
                      className="h-12 rounded-full bg-[#d71921] text-white font-bold text-sm flex items-center justify-center gap-2 hando-tap"
                    >
                      <Phone className="w-4 h-4" />
                      <span>Dial +91 {callSheet.phone}</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
