import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_SETTINGS,
  DEFAULT_SHOP_PROFILE,
  DEFAULT_STAFF,
  SEED_CUSTOMERS,
  SEED_ITEMS,
} from '../data/seedData';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGooglePopup,
  signOutFirebase,
} from '../lib/firebase';
import {
  clearIndexedDbData,
  enqueueOfflineAction,
  getAllCustomersFromIndexedDb,
  getAllItemsFromIndexedDb,
  getPendingOfflineActions,
  removePendingOfflineAction,
  saveAllCustomersToIndexedDb,
  saveAllItemsToIndexedDb,
  saveCustomerToIndexedDb,
  saveItemToIndexedDb,
} from '../lib/indexedDb';
import {
  AppSettings,
  CounterItem,
  Customer,
  DraftItem,
  ScreenId,
  ScreenLanguageCode,
  ShopProfile,
  StaffMember,
  ThemeMode,
  TimelineEvent,
  VoiceLanguageCode,
} from '../types/hando';
import {
  matchCustomerFuzzy,
  ParsedVoiceEntry,
  parseStatusUpdateUtterance,
} from '../utils/fuzzyMatch';
import { filterProfanity } from '../utils/profanityFilter';
import { speakText, stopSpeaking } from '../utils/speech';

const LOCAL_PREFS_KEY = 'hando_v2_prefs';
const LOCAL_DEMO_KEY = 'hando_demo_workspace';

interface LocalDemoWorkspace {
  items: CounterItem[];
  customers: Customer[];
  staff: StaffMember[];
  shopProfile: ShopProfile;
}

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function loadDemoWorkspace(): LocalDemoWorkspace {
  const defaults: LocalDemoWorkspace = {
    items: cloneValue(SEED_ITEMS),
    customers: cloneValue(SEED_CUSTOMERS),
    staff: cloneValue(DEFAULT_STAFF),
    shopProfile: { ...DEFAULT_SHOP_PROFILE },
  };

  try {
    const raw = localStorage.getItem(LOCAL_DEMO_KEY);
    if (!raw) return defaults;

    const saved = JSON.parse(raw) as Partial<LocalDemoWorkspace>;
    return {
      items: Array.isArray(saved.items) ? saved.items : defaults.items,
      customers: Array.isArray(saved.customers) ? saved.customers : defaults.customers,
      staff: Array.isArray(saved.staff) ? saved.staff : defaults.staff,
      shopProfile:
        saved.shopProfile && typeof saved.shopProfile === 'object'
          ? { ...defaults.shopProfile, ...saved.shopProfile }
          : defaults.shopProfile,
    };
  } catch (error) {
    console.warn('[Demo] Could not load saved demo workspace:', error);
    return defaults;
  }
}

export interface CallSheetState {
  name: string;
  phone: string;
  mode: 'call' | 'message';
  itemTag?: string;
}

function loadLocalPrefs(): AppSettings {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        theme: parsed.theme === 'light' ? 'light' : 'dark',
        screenLanguage:
          parsed.screenLanguage === 'hi' || parsed.screenLanguage === 'ta'
            ? parsed.screenLanguage
            : 'en',
        voiceLanguages:
          Array.isArray(parsed.voiceLanguages) && parsed.voiceLanguages.length > 0
            ? (parsed.voiceLanguages.slice(0, 5) as VoiceLanguageCode[])
            : DEFAULT_SETTINGS.voiceLanguages,
        spokenReadBack:
          typeof parsed.spokenReadBack === 'boolean'
            ? parsed.spokenReadBack
            : DEFAULT_SETTINGS.spokenReadBack,
        updateReminders:
          typeof parsed.updateReminders === 'boolean'
            ? parsed.updateReminders
            : DEFAULT_SETTINGS.updateReminders,
      };
    }
  } catch {
    // fallback
  }
  return DEFAULT_SETTINGS;
}

function clampStr(val: string, max: number, fallback = ''): string {
  const clean = filterProfanity(val.trim()).cleaned;
  if (!clean) return fallback.slice(0, max);
  return clean.slice(0, max);
}

function clampMinStr(val: string, min: number, max: number, fallback: string): string {
  const clean = val.trim().slice(0, max);
  if (clean.length < min) return fallback.slice(0, max);
  return clean;
}

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '-');
  return (clean || `id-${Date.now()}`).slice(0, 128);
}

function sanitizeTimeline(steps: TimelineEvent[]): TimelineEvent[] {
  const clipped = steps.slice(0, 20).map((s) => ({
    label: clampStr(s.label, 140, 'Update'),
    time: clampStr(s.time, 60, 'Now'),
    done: Boolean(s.done),
  }));
  return clipped.length > 0
    ? clipped
    : [{ label: 'Received', time: formatNowTime(), done: true }];
}

function formatNowTime(): string {
  const now = new Date();
  return now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SO';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return clampMinStr(phone, 4, 30, '98XXX XXX00');
  return `${digits.slice(0, 2)}XXX XXX${digits.slice(-2)}`;
}

function isTransientFirestoreError(err: unknown): boolean {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: string }).code) : '';
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    msg.includes('client is offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch')
  );
}

function mapGoogleAuthError(err: unknown): string {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: string }).code) : '';
  const rawMsg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Sign-in popup was closed. Please try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the Google sign-in popup. Please allow popups for this site.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized in Firebase Console Auth settings.';
  }
  return rawMsg || 'Google sign-in failed. Please try again.';
}

interface HandoContextValue {
  authReady: boolean;
  isAuthenticated: boolean;
  firebaseUser: User | null;
  isAuthBusy: boolean;
  isSeedingShop: boolean;
  isSavingRecord: boolean;
  authError: string | null;
  syncError: Error | null;

  currentScreen: ScreenId;
  items: CounterItem[];
  customers: Customer[];
  staff: StaffMember[];
  shopProfile: ShopProfile;
  settings: AppSettings;
  draftItem: DraftItem | null;
  canUndoDraft: boolean;
  canRedoDraft: boolean;
  selectedItemId: string | null;
  selectedCustomerId: string | null;
  preselectedCustomerForVoice: Customer | null;
  lastDeliveredItem: CounterItem | null;
  toastMessage: string | null;
  callSheet: CallSheetState | null;
  nextTagNumber: string;
  termsOrigin: 'login' | 'signup';
  languageOrigin: 'signup' | 'settings';

  clearAuthError: () => void;
  clearSyncError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  logout: () => Promise<void>;

  navigate: (screen: ScreenId, options?: { replace?: boolean }) => void;
  goBack: (fallback?: ScreenId) => void;
  goHome: () => void;
  setTermsOrigin: (origin: 'login' | 'signup') => void;
  setLanguageOrigin: (origin: 'signup' | 'settings') => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setScreenLanguage: (lang: ScreenLanguageCode) => void;
  toggleVoiceLanguage: (lang: VoiceLanguageCode) => void;
  toggleSetting: (key: 'spokenReadBack' | 'updateReminders') => void;
  updateShopProfile: (updates: Partial<ShopProfile>) => void;
  addStaffMember: (member: Omit<StaffMember, 'id'>) => void;
  toggleStaffDeliverPermission: (id: string) => void;
  removeStaffMember: (id: string) => void;

  startListening: (prefillCustomer?: Customer | null) => void;
  createDraftFromVoice: (transcript: string, parsed: ParsedVoiceEntry) => void;
  updateDraftField: (field: 'customerName' | 'product' | 'reason' | 'updateBy', value: string) => void;
  undoDraft: () => void;
  redoDraft: () => void;
  confirmDraftToHandover: () => Promise<void>;

  openHandoverForItem: (itemId: string) => void;
  acceptHandover: (itemIdOverride?: string) => Promise<void>;
  declineHandover: (reason: string, itemIdOverride?: string) => Promise<void>;
  deliverItem: (itemId: string) => Promise<void>;

  openLookup: (itemId?: string) => void;
  updateItemFromVoice: (
    itemId: string,
    utterance: string,
    aiExtracted?: Record<string, unknown> | null
  ) => { updated: boolean; summary: string };

  openCustomerProfile: (customerId: string) => void;
  addCustomer: (data: { name: string; phone: string; area: string; landmark?: string; note?: string }) => Promise<Customer>;
  updateCustomer: (id: string, updates: Partial<Customer>) => Promise<void>;

  openCallSheet: (sheet: CallSheetState) => void;
  closeCallSheet: () => void;
  showToast: (msg: string) => void;
  clearToast: () => void;
  resetDemoData: () => Promise<void>;
  clearAllRecords: () => Promise<void>;
}

const HandoContext = createContext<HandoContextValue | null>(null);

export const HandoProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialPrefs = useMemo(() => loadLocalPrefs(), []);
  const initialDemoWorkspace = useMemo(() => loadDemoWorkspace(), []);

  const [authReady, setAuthReady] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [isSeedingShop, setIsSeedingShop] = useState(false);
  const [isSavingRecord, setIsSavingRecord] = useState(false);
  const [workspaceReadyUid, setWorkspaceReadyUid] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<Error | null>(null);

  const activeUidRef = useRef<string | null>(null);
  const workspacePromisesRef = useRef<Record<string, Promise<void> | undefined>>({});
  const pendingItemWritesRef = useRef<Map<string, Promise<void>>>(new Map());

  const [currentScreen, setCurrentScreen] = useState<ScreenId>('main');
  const [history, setHistory] = useState<ScreenId[]>([]);

  const [items, setItems] = useState<CounterItem[]>(initialDemoWorkspace.items);
  const [customers, setCustomers] = useState<Customer[]>(initialDemoWorkspace.customers);
  const [staff, setStaff] = useState<StaffMember[]>(initialDemoWorkspace.staff);
  const [shopProfile, setShopProfile] = useState<ShopProfile>(initialDemoWorkspace.shopProfile);
  const [settings, setSettings] = useState<AppSettings>(initialPrefs);

  const [draftItem, setDraftItem] = useState<DraftItem | null>(null);
  const [confirmUndoStack, setConfirmUndoStack] = useState<DraftItem[]>([]);
  const [confirmRedoStack, setConfirmRedoStack] = useState<DraftItem[]>([]);

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [preselectedCustomerForVoice, setPreselectedCustomerForVoice] = useState<Customer | null>(null);
  const [lastDeliveredItem, setLastDeliveredItem] = useState<CounterItem | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [callSheet, setCallSheet] = useState<CallSheetState | null>(null);
  const [termsOrigin, setTermsOrigin] = useState<'login' | 'signup'>('login');
  const [languageOrigin, setLanguageOrigin] = useState<'signup' | 'settings'>('settings');

  const clearSyncError = useCallback(() => {
    setSyncError(null);
  }, []);

  const captureFirestoreError = useCallback(
    (err: unknown, op: OperationType, path: string | null) => {
      if (isTransientFirestoreError(err)) {
        console.warn(`Transient Firestore error (${op} ${path}):`, err);
        setToastMessage('Connection issue — retrying in background');
        return;
      }
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        const errorObj = wrapped instanceof Error ? wrapped : new Error(String(wrapped));
        setSyncError(errorObj);
      }
    },
    []
  );

  // Persist local UI prefs
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(
        LOCAL_DEMO_KEY,
        JSON.stringify({ items, customers, staff, shopProfile })
      );
    } catch (error) {
      console.error('[Demo] Could not save demo workspace locally:', error);
      setToastMessage('Demo changes could not be saved in this browser');
    }
  }, [customers, items, shopProfile, staff]);

  useEffect(() => {
    if (!toastMessage) return;
    const id = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(id);
  }, [toastMessage]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const clearToast = useCallback(() => setToastMessage(null), []);
  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const writeStarterRecordsForShop = useCallback(
    async (uid: string, ownerName: string, ownerPhone: string) => {
      const custBatch = writeBatch(db);
      for (const c of SEED_CUSTOMERS) {
        const payload: Record<string, unknown> = {
          ownerId: uid,
          name: clampStr(c.name, 120),
          initials: clampStr(c.initials, 4),
          phone: clampMinStr(c.phone, 4, 30, '98000 00000'),
          maskedPhone: clampMinStr(c.maskedPhone, 4, 30, '98XXX XXX00'),
          area: clampStr(c.area, 160),
          isNew: Boolean(c.isNew),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (c.note && c.note.trim()) payload.note = clampStr(c.note, 300);
        custBatch.set(doc(db, 'shops', uid, 'customers', sanitizeId(c.id)), payload);
      }
      await custBatch.commit();

      const itemsAndStaffBatch = writeBatch(db);
      for (const it of SEED_ITEMS) {
        const payload: Record<string, unknown> = {
          ownerId: uid,
          tagNumber: clampStr(it.tagNumber, 12),
          tagCode: clampMinStr(it.tagCode, 2, 16, '#H-001'),
          product: clampStr(it.product, 140),
          customerId: sanitizeId(it.customerId),
          customerName: clampStr(it.customerName, 120),
          customerPhone: clampMinStr(it.customerPhone, 4, 30, '98000 00000'),
          reason: clampStr(it.reason, 240),
          updateBy: clampStr(it.updateBy, 80),
          dueToday: Boolean(it.dueToday),
          status: it.status,
          createdAtLabel: clampStr(it.createdAt, 60, 'Today'),
          timeline: sanitizeTimeline(it.timeline),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (typeof it.charge === 'number') payload.charge = it.charge;
        if (it.declineReason) payload.declineReason = clampStr(it.declineReason, 200);
        if (it.returnedLabel) payload.returnedLabel = clampStr(it.returnedLabel, 80);
        itemsAndStaffBatch.set(doc(db, 'shops', uid, 'items', sanitizeId(it.id)), payload);
      }

      itemsAndStaffBatch.set(doc(db, 'shops', uid, 'staff', 'st-owner'), {
        ownerId: uid,
        name: clampStr(ownerName, 100, 'Shop Owner'),
        role: 'Owner',
        phone: clampMinStr(ownerPhone, 4, 30, 'Not set'),
        canDeliver: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const st of DEFAULT_STAFF.slice(1)) {
        itemsAndStaffBatch.set(doc(db, 'shops', uid, 'staff', sanitizeId(st.id)), {
          ownerId: uid,
          name: clampStr(st.name, 100),
          role: clampStr(st.role, 80),
          phone: clampMinStr(st.phone || '98110 00000', 4, 30, '98110 00000'),
          canDeliver: Boolean(st.canDeliver),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await itemsAndStaffBatch.commit();
    },
    []
  );

  // Initialize workspace and seed starter counter records per signed-in user (serialized per uid)
  const ensureCleanShopWorkspace = useCallback(
    async (user: User): Promise<void> => {
      const uid = user.uid;
      const existingTask = workspacePromisesRef.current[uid];
      if (existingTask) {
        return existingTask;
      }

      const task = (async () => {
        const shopRef = doc(db, 'shops', uid);
        const ownerName = clampStr(user.displayName || 'Shop Owner', 100, 'Shop Owner');
        const initials = clampStr(getInitials(ownerName), 4, 'SO');
        const phone = clampMinStr(
          user.phoneNumber ? user.phoneNumber.replace(/^\+91/, '') : 'Not set',
          4,
          30,
          'Not set'
        );
        const shopName = clampStr(
          user.displayName ? `${user.displayName.split(' ')[0]}'s Counter` : 'My Hando Counter',
          120,
          'My Hando Counter'
        );

        try {
          const existingSnap = await getDoc(shopRef);
          if (!existingSnap.exists()) {
            setIsSeedingShop(true);
            await setDoc(shopRef, {
              ownerId: uid,
              ownerName,
              initials,
              shopName,
              phone,
              address: 'Main Market',
              hours: '9:00 AM – 9:00 PM',
              theme: settings.theme,
              screenLanguage: settings.screenLanguage,
              voiceLanguages: settings.voiceLanguages.slice(0, 5),
              spokenReadBack: settings.spokenReadBack,
              updateReminders: settings.updateReminders,
              seeded: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            await writeStarterRecordsForShop(uid, ownerName, phone);
          } else {
            const shopData = existingSnap.data();
            if (shopData?.seeded !== true) {
              const itemsSnap = await getDocs(
                query(collection(db, 'shops', uid, 'items'), where('ownerId', '==', uid))
              );
              const custSnap = await getDocs(
                query(collection(db, 'shops', uid, 'customers'), where('ownerId', '==', uid))
              );
              if (itemsSnap.empty && custSnap.empty) {
                setIsSeedingShop(true);
                await writeStarterRecordsForShop(
                  uid,
                  String(shopData?.ownerName || ownerName),
                  String(shopData?.phone || phone)
                );
              }
              await updateDoc(shopRef, {
                seeded: true,
                updatedAt: serverTimestamp(),
              });
            }
          }
          setWorkspaceReadyUid(uid);
        } catch (err) {
          delete workspacePromisesRef.current[uid];
          captureFirestoreError(err, OperationType.WRITE, `shops/${uid}`);
        } finally {
          setIsSeedingShop(false);
        }
      })();

      workspacePromisesRef.current[uid] = task;
      return task;
    },
    [
      captureFirestoreError,
      settings.screenLanguage,
      settings.spokenReadBack,
      settings.theme,
      settings.updateReminders,
      settings.voiceLanguages,
      writeStarterRecordsForShop,
    ]
  );

  // Hydrate user records from local IndexedDB immediately on mount or user login (offline-first)
  useEffect(() => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;

    void (async () => {
      try {
        const [localItems, localCustomers] = await Promise.all([
          getAllItemsFromIndexedDb(uid),
          getAllCustomersFromIndexedDb(uid),
        ]);
        if (localItems.length > 0) {
          setItems((curr) => (curr.length === 0 ? localItems : curr));
          console.log(`[IndexedDB] Hydrated ${localItems.length} item(s) from IndexedDB for user ${uid}`);
        }
        if (localCustomers.length > 0) {
          setCustomers((curr) => (curr.length === 0 ? localCustomers : curr));
          console.log(`[IndexedDB] Hydrated ${localCustomers.length} customer(s) from IndexedDB for user ${uid}`);
        }
      } catch (err) {
        console.warn('[IndexedDB] Initial hydration error:', err);
      }
    })();
  }, [firebaseUser]);

  // Offline sync queue processor whenever internet connection is restored
  const syncOfflineQueue = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;

    try {
      const pending = await getPendingOfflineActions(uid);
      if (pending.length === 0) return;

      console.log(`[Online Sync] Internet connection detected! Synchronizing ${pending.length} pending offline record(s) to cloud...`);
      showToast(`Online: Syncing ${pending.length} offline update(s)...`);

      for (const action of pending) {
        try {
          if (action.type === 'set_item') {
            await setDoc(doc(db, 'shops', uid, 'items', action.targetId), {
              ...action.data,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await removePendingOfflineAction(action.id);
            console.log(`[Online Sync] Synced item ${action.targetId} to cloud.`);
          } else if (action.type === 'update_item') {
            await updateDoc(doc(db, 'shops', uid, 'items', action.targetId), {
              ...action.data,
              updatedAt: serverTimestamp(),
            });
            await removePendingOfflineAction(action.id);
            console.log(`[Online Sync] Synced item update ${action.targetId} to cloud.`);
          } else if (action.type === 'set_customer') {
            await setDoc(doc(db, 'shops', uid, 'customers', action.targetId), {
              ...action.data,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await removePendingOfflineAction(action.id);
            console.log(`[Online Sync] Synced customer ${action.targetId} to cloud.`);
          }
        } catch (syncErr) {
          console.warn(`[Online Sync] Could not sync action ${action.id}:`, syncErr);
        }
      }
      showToast('All offline records synchronized with cloud!');
    } catch (err) {
      console.warn('[Online Sync] Failed processing offline queue:', err);
    }
  }, [firebaseUser, showToast]);

  useEffect(() => {
    window.addEventListener('online', syncOfflineQueue);
    if (typeof navigator !== 'undefined' && navigator.onLine && firebaseUser) {
      void syncOfflineQueue();
    }
    return () => {
      window.removeEventListener('online', syncOfflineQueue);
    };
  }, [firebaseUser, syncOfflineQueue]);

  // Browser caching of user records & minimalist cookies
  useEffect(() => {
    if (!firebaseUser) return;
    try {
      const raw = localStorage.getItem(`hando_cache_${firebaseUser.uid}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.items) && Array.isArray(parsed.customers)) {
          setItems((curr) => (curr.length === 0 ? parsed.items : curr));
          setCustomers((curr) => (curr.length === 0 ? parsed.customers : curr));
          if (parsed.shopProfile) setShopProfile(parsed.shopProfile);
          console.log(`[Hando Cache] Loaded ${parsed.items.length} items and ${parsed.customers.length} customers from browser cache for user ${firebaseUser.uid}`);
        }
      }
    } catch {
      // ignore
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) return;
    try {
      const cachePayload = { items, customers, shopProfile, updatedAt: Date.now() };
      localStorage.setItem(`hando_cache_${firebaseUser.uid}`, JSON.stringify(cachePayload));
      console.log(`[Hando Records] Cached ${items.length} items and ${customers.length} customers for user ${firebaseUser.uid} in browser`);
    } catch {
      // ignore
    }
  }, [customers, firebaseUser, items, shopProfile]);

  // Firebase Auth listener (tab-isolated via browserSessionPersistence; ignores same-UID token refreshes)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (user) {
        const isSameUser = activeUidRef.current === user.uid;
        activeUidRef.current = user.uid;
        
        // Minimalist session cookies
        document.cookie = `hando_session=active; path=/; max-age=604800; SameSite=Lax`;
        document.cookie = `hando_uid=${encodeURIComponent(user.uid)}; path=/; max-age=604800; SameSite=Lax`;

        console.log(`[Hando Auth] User logged in successfully:`, {
          uid: user.uid,
          email: user.email || 'No email',
          name: user.displayName || 'Shop Owner',
        });

        if (!isSameUser) {
          setItems([]);
          setCustomers([]);
          setStaff([]);
          setDraftItem(null);
          setConfirmUndoStack([]);
          setConfirmRedoStack([]);
          setSelectedItemId(null);
          setSelectedCustomerId(null);
          setPreselectedCustomerForVoice(null);
          setLastDeliveredItem(null);
          void ensureCleanShopWorkspace(user);
        }
      } else {
        const wasSignedIn = activeUidRef.current !== null;
        activeUidRef.current = null;
        setWorkspaceReadyUid(null);
        if (wasSignedIn) {
          setItems(cloneValue(SEED_ITEMS));
          setCustomers(cloneValue(SEED_CUSTOMERS));
          setStaff(cloneValue(DEFAULT_STAFF));
          setShopProfile({ ...DEFAULT_SHOP_PROFILE });
        }
        setDraftItem(null);
        setSelectedItemId(null);
        setSelectedCustomerId(null);

        // Clear minimalist cookies
        document.cookie = 'hando_session=; path=/; max-age=0';
        document.cookie = 'hando_uid=; path=/; max-age=0';
        console.log('[Hando Auth] User logged out, session & cookies cleared.');
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Firestore real-time listeners (strictly gated on authReady && firebaseUser && workspaceReadyUid === uid)
  useEffect(() => {
    if (!authReady || !firebaseUser || workspaceReadyUid !== firebaseUser.uid) return;
    const uid = firebaseUser.uid;

    const shopRef = doc(db, 'shops', uid);
    const unsubShop = onSnapshot(
      shopRef,
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        setShopProfile({
          ownerName: String(d.ownerName || 'Shop Owner'),
          initials: String(d.initials || 'SO'),
          shopName: String(d.shopName || 'My Hando Counter'),
          phone: String(d.phone || 'Not set'),
          address: String(d.address || 'Main Market'),
          hours: String(d.hours || '9:00 AM – 9:00 PM'),
        });
        setSettings({
          theme: d.theme === 'light' ? 'light' : 'dark',
          screenLanguage:
            d.screenLanguage === 'hi' || d.screenLanguage === 'ta' ? d.screenLanguage : 'en',
          voiceLanguages:
            Array.isArray(d.voiceLanguages) && d.voiceLanguages.length > 0
              ? (d.voiceLanguages as VoiceLanguageCode[])
              : DEFAULT_SETTINGS.voiceLanguages,
          spokenReadBack: Boolean(d.spokenReadBack),
          updateReminders: Boolean(d.updateReminders),
        });
      },
      (err) => captureFirestoreError(err, OperationType.GET, `shops/${uid}`)
    );

    const custQuery = query(collection(db, 'shops', uid, 'customers'), where('ownerId', '==', uid));
    const unsubCustomers = onSnapshot(
      custQuery,
      (snap) => {
        const next: Customer[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            name: String(d.name || ''),
            initials: String(d.initials || 'CU'),
            phone: String(d.phone || ''),
            maskedPhone: String(d.maskedPhone || ''),
            area: String(d.area || ''),
            note: typeof d.note === 'string' ? d.note : undefined,
            isNew: Boolean(d.isNew),
          };
        });
        next.sort((a, b) => (a.isNew === b.isNew ? a.name.localeCompare(b.name) : a.isNew ? -1 : 1));
        setCustomers(next);
        void saveAllCustomersToIndexedDb(next, uid);
      },
      (err) => captureFirestoreError(err, OperationType.LIST, `shops/${uid}/customers`)
    );

    const itemQuery = query(collection(db, 'shops', uid, 'items'), where('ownerId', '==', uid));
    const unsubItems = onSnapshot(
      itemQuery,
      (snap) => {
        const next: CounterItem[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            tagNumber: String(d.tagNumber || '001'),
            tagCode: String(d.tagCode || '#H-001'),
            product: String(d.product || ''),
            customerId: String(d.customerId || ''),
            customerName: String(d.customerName || ''),
            customerPhone: String(d.customerPhone || ''),
            reason: String(d.reason || ''),
            updateBy: String(d.updateBy || ''),
            dueToday: Boolean(d.dueToday),
            status: d.status as CounterItem['status'],
            charge: typeof d.charge === 'number' ? d.charge : undefined,
            declineReason: typeof d.declineReason === 'string' ? d.declineReason : undefined,
            returnedLabel: typeof d.returnedLabel === 'string' ? d.returnedLabel : undefined,
            createdAt: String(d.createdAtLabel || 'Today'),
            timeline: Array.isArray(d.timeline) ? (d.timeline as TimelineEvent[]) : [],
          };
        });
        next.sort((a, b) => parseInt(b.tagNumber, 10) - parseInt(a.tagNumber, 10));
        setItems(next);
        void saveAllItemsToIndexedDb(next, uid);
      },
      (err) => captureFirestoreError(err, OperationType.LIST, `shops/${uid}/items`)
    );

    const staffQuery = query(collection(db, 'shops', uid, 'staff'), where('ownerId', '==', uid));
    const unsubStaff = onSnapshot(
      staffQuery,
      (snap) => {
        const next: StaffMember[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            name: String(d.name || ''),
            role: String(d.role || ''),
            phone: String(d.phone || ''),
            canDeliver: Boolean(d.canDeliver),
          };
        });
        setStaff(next);
      },
      (err) => captureFirestoreError(err, OperationType.LIST, `shops/${uid}/staff`)
    );

    return () => {
      unsubShop();
      unsubCustomers();
      unsubItems();
      unsubStaff();
    };
  }, [authReady, captureFirestoreError, firebaseUser, workspaceReadyUid]);

  const nextTagNumber = useMemo(() => {
    let maxNum = 0;
    for (const it of items) {
      const n = parseInt(it.tagNumber, 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
    return String(maxNum + 1).padStart(3, '0');
  }, [items]);

  const navigate = useCallback(
    (screen: ScreenId, options?: { replace?: boolean }) => {
      stopSpeaking();
      if (!options?.replace) {
        setHistory((prev) => [...prev.slice(-12), currentScreen]);
      }
      setCurrentScreen(screen);
    },
    [currentScreen]
  );

  const goBack = useCallback((fallback: ScreenId = 'main') => {
    stopSpeaking();
    setHistory((prev) => {
      if (prev.length === 0) {
        setCurrentScreen(fallback);
        return prev;
      }
      const copy = [...prev];
      const target = copy.pop() ?? fallback;
      setCurrentScreen(target);
      return copy;
    });
  }, []);

  const goHome = useCallback(() => {
    stopSpeaking();
    setPreselectedCustomerForVoice(null);
    setHistory([]);
    setCurrentScreen('main');
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    setIsAuthBusy(true);
    try {
      const cred = await signInWithGooglePopup();
      activeUidRef.current = cred.user.uid;
      await ensureCleanShopWorkspace(cred.user);
      setHistory([]);
      setCurrentScreen('main');
      showToast(`Signed in as ${cred.user.displayName || cred.user.email || 'Shop Owner'}`);
      return true;
    } catch (err) {
      const msg = mapGoogleAuthError(err);
      setAuthError(msg);
      showToast(msg);
      return false;
    } finally {
      setIsAuthBusy(false);
    }
  }, [ensureCleanShopWorkspace, showToast]);

  const logout = useCallback(async () => {
    stopSpeaking();
    try {
      if (firebaseUser) {
        await signOutFirebase();
      }
    } catch {
      // ignore
    }
    activeUidRef.current = null;
    setWorkspaceReadyUid(null);
    setItems([]);
    setCustomers([]);
    setStaff([]);
    setShopProfile(DEFAULT_SHOP_PROFILE);
    setDraftItem(null);
    setSelectedItemId(null);
    setSelectedCustomerId(null);
    setHistory([]);
    setCurrentScreen('login');
    showToast('Logged out of counter');
  }, [firebaseUser, showToast]);

  const persistSettings = useCallback(
    (next: AppSettings) => {
      if (!firebaseUser) return;
      const path = `shops/${firebaseUser.uid}`;
      void ensureCleanShopWorkspace(firebaseUser)
        .then(() =>
          updateDoc(doc(db, 'shops', firebaseUser.uid), {
            theme: next.theme,
            screenLanguage: next.screenLanguage,
            voiceLanguages: next.voiceLanguages.slice(0, 5),
            spokenReadBack: next.spokenReadBack,
            updateReminders: next.updateReminders,
            updatedAt: serverTimestamp(),
          })
        )
        .catch((err) => captureFirestoreError(err, OperationType.UPDATE, path));
    },
    [captureFirestoreError, ensureCleanShopWorkspace, firebaseUser]
  );

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      setSettings((prev) => {
        const next = { ...prev, theme };
        persistSettings(next);
        return next;
      });
    },
    [persistSettings]
  );

  const toggleTheme = useCallback(() => {
    setSettings((prev) => {
      const next: AppSettings = { ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' };
      persistSettings(next);
      return next;
    });
  }, [persistSettings]);

  const setScreenLanguage = useCallback(
    (lang: ScreenLanguageCode) => {
      setSettings((prev) => {
        const next = { ...prev, screenLanguage: lang };
        persistSettings(next);
        return next;
      });
    },
    [persistSettings]
  );

  const toggleVoiceLanguage = useCallback(
    (lang: VoiceLanguageCode) => {
      setSettings((prev) => {
        const exists = prev.voiceLanguages.includes(lang);
        if (exists && prev.voiceLanguages.length === 1) return prev;
        const next: AppSettings = {
          ...prev,
          voiceLanguages: exists
            ? prev.voiceLanguages.filter((l) => l !== lang)
            : [...prev.voiceLanguages, lang].slice(0, 5),
        };
        persistSettings(next);
        return next;
      });
    },
    [persistSettings]
  );

  const toggleSetting = useCallback(
    (key: 'spokenReadBack' | 'updateReminders') => {
      setSettings((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        persistSettings(next);
        return next;
      });
    },
    [persistSettings]
  );

  const updateShopProfile = useCallback(
    (updates: Partial<ShopProfile>) => {
      setShopProfile((prev) => {
        const ownerName = clampStr(updates.ownerName ?? prev.ownerName, 100, prev.ownerName || 'Shop Owner');
        const next: ShopProfile = {
          ownerName,
          initials: clampStr(updates.initials ?? getInitials(ownerName), 4, prev.initials || 'SO'),
          shopName: clampStr(updates.shopName ?? prev.shopName, 120, prev.shopName || 'My Hando Counter'),
          phone: clampMinStr(updates.phone ?? prev.phone, 4, 30, prev.phone || 'Not set'),
          address: clampStr(updates.address ?? prev.address, 200, prev.address || 'Main Market'),
          landmark: updates.landmark !== undefined ? (updates.landmark.trim() ? clampStr(updates.landmark, 160) : undefined) : prev.landmark,
          note: updates.note !== undefined ? (updates.note.trim() ? clampStr(updates.note, 300) : undefined) : prev.note,
          hours: clampStr(updates.hours ?? prev.hours, 80, prev.hours || '9:00 AM – 9:00 PM'),
        };
        if (firebaseUser) {
          const path = `shops/${firebaseUser.uid}`;
          const payload: Record<string, unknown> = {
            ownerName: next.ownerName,
            initials: next.initials,
            shopName: next.shopName,
            phone: next.phone,
            address: next.address,
            hours: next.hours,
            updatedAt: serverTimestamp(),
          };
          if (next.landmark) payload.landmark = next.landmark;
          if (next.note) payload.note = next.note;
          void ensureCleanShopWorkspace(firebaseUser)
            .then(() =>
              updateDoc(doc(db, 'shops', firebaseUser.uid), payload)
            )
            .catch((err) => captureFirestoreError(err, OperationType.UPDATE, path));
        }
        return next;
      });
    },
    [captureFirestoreError, ensureCleanShopWorkspace, firebaseUser]
  );

  const addStaffMember = useCallback(
    (member: Omit<StaffMember, 'id'>) => {
      const id = sanitizeId(`st-${Date.now()}`);
      const email = member.email ? clampStr(member.email.trim().toLowerCase(), 120) : undefined;
      const phone = member.phone ? clampMinStr(member.phone, 4, 30, '98110 00000') : (email || 'N/A');
      const nextMember: StaffMember = {
        id,
        name: clampStr(member.name, 100, 'Counter Staff'),
        role: clampStr(member.role, 80, 'Counter Desk'),
        email,
        phone,
        canDeliver: Boolean(member.canDeliver),
      };
      setStaff((prev) => [...prev, nextMember]);
      if (firebaseUser) {
        const path = `shops/${firebaseUser.uid}/staff/${id}`;
        const payload: Record<string, unknown> = {
          ownerId: firebaseUser.uid,
          name: nextMember.name,
          role: nextMember.role,
          phone: nextMember.phone,
          canDeliver: nextMember.canDeliver,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (email) payload.email = email;
        void ensureCleanShopWorkspace(firebaseUser)
          .then(() =>
            setDoc(doc(db, 'shops', firebaseUser.uid, 'staff', id), payload)
          )
          .catch((err) => captureFirestoreError(err, OperationType.CREATE, path));
      }
    },
    [captureFirestoreError, ensureCleanShopWorkspace, firebaseUser]
  );

  const toggleStaffDeliverPermission = useCallback(
    (id: string) => {
      const target = staff.find((m) => m.id === id);
      const nextCanDeliver = target ? !target.canDeliver : true;
      setStaff((prev) => prev.map((m) => (m.id === id ? { ...m, canDeliver: nextCanDeliver } : m)));
      if (firebaseUser) {
        const path = `shops/${firebaseUser.uid}/staff/${id}`;
        void updateDoc(doc(db, 'shops', firebaseUser.uid, 'staff', id), {
          canDeliver: nextCanDeliver,
          updatedAt: serverTimestamp(),
        }).catch((err) => captureFirestoreError(err, OperationType.UPDATE, path));
      }
    },
    [captureFirestoreError, firebaseUser, staff]
  );

  const removeStaffMember = useCallback(
    (id: string) => {
      setStaff((prev) => prev.filter((m) => m.id !== id));
      if (firebaseUser) {
        const path = `shops/${firebaseUser.uid}/staff/${id}`;
        void deleteDoc(doc(db, 'shops', firebaseUser.uid, 'staff', id)).catch((err) =>
          captureFirestoreError(err, OperationType.DELETE, path)
        );
      }
    },
    [captureFirestoreError, firebaseUser]
  );

  const startListening = useCallback(
    (prefillCustomer: Customer | null = null) => {
      setPreselectedCustomerForVoice(prefillCustomer);
      setHistory((prev) => [...prev.slice(-12), currentScreen]);
      setCurrentScreen('listening');
    },
    [currentScreen]
  );

  const createDraftFromVoice = useCallback(
    (transcript: string, parsed: ParsedVoiceEntry) => {
      const customerName = parsed.customerName || preselectedCustomerForVoice?.name || 'Walk-in Customer';
      const matchedCustomer =
        preselectedCustomerForVoice ||
        customers
          .map((c) => ({ c, score: matchCustomerFuzzy(c, customerName) }))
          .sort((a, b) => b.score - a.score)
          .find((entry) => entry.score >= 0.7)?.c;

      const draft: DraftItem = {
        tagNumber: nextTagNumber,
        tagCode: `#H-${nextTagNumber}`,
        customerName: clampStr(matchedCustomer?.name ?? customerName, 120),
        customerPhone: clampStr(matchedCustomer?.phone ?? '98000 00000', 30),
        customerId: matchedCustomer?.id,
        product: clampStr(parsed.product || 'Counter item', 140),
        reason: clampStr(parsed.reason || 'Inspection / repair', 240),
        updateBy: clampStr(parsed.updateBy || 'Today, 6:00 PM', 80),
        dueToday: parsed.updateBy ? parsed.dueToday : true,
        transcript:
          transcript.trim() ||
          `${customerName} - ${parsed.product || 'Counter item'}, ${parsed.reason || 'inspection'}`,
      };

      setDraftItem(draft);
      setConfirmUndoStack([]);
      setConfirmRedoStack([]);
      setCurrentScreen('confirm');
    },
    [customers, nextTagNumber, preselectedCustomerForVoice]
  );

  const updateDraftField = useCallback(
    (field: 'customerName' | 'product' | 'reason' | 'updateBy', value: string) => {
      setDraftItem((prev) => {
        if (!prev) return prev;
        setConfirmUndoStack((u) => [...u, prev]);
        setConfirmRedoStack([]);
        const next: DraftItem = { ...prev, [field]: filterProfanity(value).cleaned };
        if (field === 'customerName') {
          const matched = customers
            .map((c) => ({ c, score: matchCustomerFuzzy(c, value) }))
            .sort((a, b) => b.score - a.score)
            .find((entry) => entry.score >= 0.75)?.c;
          if (matched) {
            next.customerId = matched.id;
            next.customerPhone = matched.phone;
          } else {
            next.customerId = undefined;
          }
        }
        if (field === 'updateBy') {
          next.dueToday = /today|aaj|innikku|6 pm|5 pm|7 pm/i.test(value);
        }
        return next;
      });
    },
    [customers]
  );

  const undoDraft = useCallback(() => {
    setConfirmUndoStack((prevUndo) => {
      if (prevUndo.length === 0) return prevUndo;
      const previous = prevUndo[prevUndo.length - 1];
      setDraftItem((curr) => {
        if (curr) setConfirmRedoStack((r) => [...r, curr]);
        return previous;
      });
      return prevUndo.slice(0, -1);
    });
  }, []);

  const redoDraft = useCallback(() => {
    setConfirmRedoStack((prevRedo) => {
      if (prevRedo.length === 0) return prevRedo;
      const next = prevRedo[prevRedo.length - 1];
      setDraftItem((curr) => {
        if (curr) setConfirmUndoStack((u) => [...u, curr]);
        return next;
      });
      return prevRedo.slice(0, -1);
    });
  }, []);

  const confirmDraftToHandover = useCallback(async () => {
    if (!draftItem || isSavingRecord) return;
    stopSpeaking();
    setIsSavingRecord(true);

    try {
      if (firebaseUser) {
        await ensureCleanShopWorkspace(firebaseUser);
      }

      let customerId = draftItem.customerId;
      let customerPhone = clampMinStr(draftItem.customerPhone, 4, 30, '98000 00000');
      const cleanCustomerName = clampStr(draftItem.customerName, 120, 'Customer');

      if (!customerId) {
        const existing = customers.find((c) => c.name.toLowerCase() === cleanCustomerName.toLowerCase());
        if (existing) {
          customerId = existing.id;
          customerPhone = clampMinStr(existing.phone, 4, 30, '98000 00000');
        }
      }

      const ownerId = firebaseUser?.uid || 'offline-user';
      const finalCustomerId = sanitizeId(customerId || `cust-${Date.now()}`);
      const ensureCustomerRecord = async () => {
        const existingInList = customers.find((c) => c.id === finalCustomerId);
        const created: Customer = existingInList ?? {
          id: finalCustomerId,
          name: cleanCustomerName,
          initials: clampStr(getInitials(cleanCustomerName), 4, 'CU'),
          phone: customerPhone,
          maskedPhone: clampMinStr(maskPhone(customerPhone), 4, 30, '98XXX XXX00'),
          area: 'Walk-in counter',
          isNew: true,
        };
        if (!existingInList) {
          setCustomers((prev) => [created, ...prev]);
        }
        void saveCustomerToIndexedDb(created, ownerId);

        if (firebaseUser) {
          const custRef = doc(db, 'shops', firebaseUser.uid, 'customers', finalCustomerId);
          const custPath = `shops/${firebaseUser.uid}/customers/${finalCustomerId}`;
          const custPayload = {
            ownerId: firebaseUser.uid,
            name: clampStr(created.name, 120, 'Customer'),
            initials: clampStr(created.initials, 4, 'CU'),
            phone: clampMinStr(created.phone, 4, 30, '98000 00000'),
            maskedPhone: clampMinStr(created.maskedPhone, 4, 30, '98XXX XXX00'),
            area: clampStr(created.area, 160, 'Walk-in counter'),
            isNew: Boolean(created.isNew),
          };

          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            void enqueueOfflineAction({
              id: `create_cust_${finalCustomerId}`,
              ownerId: firebaseUser.uid,
              type: 'set_customer',
              targetId: finalCustomerId,
              data: custPayload,
            });
          } else {
            try {
              const custSnap = await getDoc(custRef);
              if (!custSnap.exists()) {
                await setDoc(custRef, {
                  ...custPayload,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            } catch (err) {
              captureFirestoreError(err, OperationType.CREATE, custPath);
              void enqueueOfflineAction({
                id: `create_cust_${finalCustomerId}`,
                ownerId: firebaseUser.uid,
                type: 'set_customer',
                targetId: finalCustomerId,
                data: custPayload,
              });
            }
          }
        }
      };

      await ensureCustomerRecord();

      const nowTime = formatNowTime();
      const safeTagNum = clampStr(draftItem.tagNumber, 12, nextTagNumber);
      const safeTagCode = clampMinStr(draftItem.tagCode, 2, 16, `#H-${safeTagNum}`);
      const itemId = sanitizeId(`item-${safeTagNum}-${Date.now()}`);
      const formattedUpdateBy = clampStr(
        draftItem.dueToday && !draftItem.updateBy.startsWith('Due')
          ? `Due ${draftItem.updateBy.replace(/^Today,\s*/i, 'today, ')}`
          : draftItem.updateBy,
        80,
        'Due today'
      );

      const newItem: CounterItem = {
        id: itemId,
        tagNumber: safeTagNum,
        tagCode: safeTagCode,
        product: clampStr(draftItem.product, 140, 'Counter item'),
        customerId: finalCustomerId,
        customerName: cleanCustomerName,
        customerPhone,
        reason: clampStr(draftItem.reason, 240, 'Inspection / repair'),
        updateBy: formattedUpdateBy,
        dueToday: draftItem.dueToday,
        status: 'pending_handover',
        createdAt: clampStr(nowTime, 60, 'Today'),
        timeline: sanitizeTimeline([
          { label: 'Recorded by voice', time: nowTime, done: true },
          { label: 'Awaiting handover tick', time: 'Now', done: false },
        ]),
      };

      setItems((prev) => {
        const withoutDup = prev.filter(
          (it) => it.tagNumber !== safeTagNum || it.status !== 'pending_handover'
        );
        return [newItem, ...withoutDup];
      });
      setSelectedItemId(newItem.id);
      setPreselectedCustomerForVoice(null);
      setCurrentScreen('handover');

      // Persist locally in IndexedDB immediately
      void saveItemToIndexedDb(newItem, ownerId);

      if (firebaseUser) {
        const itemPath = `shops/${firebaseUser.uid}/items/${newItem.id}`;
        const itemPayload = {
          ownerId: firebaseUser.uid,
          tagNumber: newItem.tagNumber,
          tagCode: newItem.tagCode,
          product: newItem.product,
          customerId: newItem.customerId,
          customerName: newItem.customerName,
          customerPhone: newItem.customerPhone,
          reason: newItem.reason,
          updateBy: newItem.updateBy,
          dueToday: newItem.dueToday,
          status: newItem.status,
          createdAtLabel: newItem.createdAt,
          timeline: newItem.timeline,
        };

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          void enqueueOfflineAction({
            id: `create_item_${newItem.id}`,
            ownerId: firebaseUser.uid,
            type: 'set_item',
            targetId: newItem.id,
            data: itemPayload,
          });
          showToast('Recorded item saved locally (offline)');
        } else {
          const writePromise = setDoc(doc(db, 'shops', firebaseUser.uid, 'items', newItem.id), {
            ...itemPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
            .catch((err) => {
              captureFirestoreError(err, OperationType.CREATE, itemPath);
              void enqueueOfflineAction({
                id: `create_item_${newItem.id}`,
                ownerId: firebaseUser.uid,
                type: 'set_item',
                targetId: newItem.id,
                data: itemPayload,
              });
            })
            .finally(() => {
              pendingItemWritesRef.current.delete(newItem.id);
            });
          pendingItemWritesRef.current.set(newItem.id, writePromise);
          await writePromise;
        }
      }
    } finally {
      setIsSavingRecord(false);
    }
  }, [
    captureFirestoreError,
    customers,
    draftItem,
    ensureCleanShopWorkspace,
    firebaseUser,
    isSavingRecord,
    nextTagNumber,
  ]);

  const openHandoverForItem = useCallback(
    (itemId: string) => {
      setSelectedItemId(itemId);
      setHistory((prev) => [...prev.slice(-12), currentScreen]);
      setCurrentScreen('handover');
    },
    [currentScreen]
  );

  const acceptHandover = useCallback(
    async (itemIdOverride?: string) => {
      const targetId = itemIdOverride ?? selectedItemId;
      if (!targetId || isSavingRecord) return;
      const target = items.find((it) => it.id === targetId);
      if (!target || target.status === 'delivered') return;

      setIsSavingRecord(true);
      try {
        const nowTime = formatNowTime();
        const nextTimeline = sanitizeTimeline([
          { label: 'Received at counter', time: nowTime, done: true },
          { label: 'Handover confirmed', time: nowTime, done: true },
          {
            label: 'Update due',
            time: clampStr(target.updateBy.replace(/^Due today,\s*/i, ''), 60, 'Today'),
            done: false,
          },
        ]);

        const updatedItem: CounterItem = {
          ...target,
          status: 'received',
          declineReason: undefined,
          timeline: nextTimeline,
        };

        setItems((prev) =>
          prev.map((it) => (it.id === targetId ? updatedItem : it))
        );
        setSelectedItemId(targetId);
        setDraftItem(null);
        setCurrentScreen('accepted');

        const ownerId = firebaseUser?.uid || 'offline-user';
        void saveItemToIndexedDb(updatedItem, ownerId);

        if (firebaseUser) {
          const updatePayload: Record<string, unknown> = {
            status: 'received',
            timeline: nextTimeline,
          };

          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            void enqueueOfflineAction({
              id: `update_item_${targetId}_${Date.now()}`,
              ownerId: firebaseUser.uid,
              type: 'update_item',
              targetId,
              data: updatePayload,
            });
            showToast('Handover confirmed locally (offline)');
          } else {
            const pending = pendingItemWritesRef.current.get(targetId);
            if (pending) await pending;

            const path = `shops/${firebaseUser.uid}/items/${targetId}`;
            const itemRef = doc(db, 'shops', firebaseUser.uid, 'items', targetId);
            try {
              const snap = await getDoc(itemRef);
              if (snap.exists()) {
                const payload: Record<string, unknown> = {
                  ...updatePayload,
                  updatedAt: serverTimestamp(),
                };
                if (snap.data()?.declineReason !== undefined) {
                  payload.declineReason = deleteField();
                }
                await updateDoc(itemRef, payload);
              } else {
                await setDoc(itemRef, {
                  ownerId: firebaseUser.uid,
                  tagNumber: clampStr(target.tagNumber, 12, '001'),
                  tagCode: clampMinStr(target.tagCode, 2, 16, '#H-001'),
                  product: clampStr(target.product, 140, 'Counter item'),
                  customerId: sanitizeId(target.customerId),
                  customerName: clampStr(target.customerName, 120, 'Customer'),
                  customerPhone: clampMinStr(target.customerPhone, 4, 30, '98000 00000'),
                  reason: clampStr(target.reason, 240, 'Inspection'),
                  updateBy: clampStr(target.updateBy, 80, 'Due today'),
                  dueToday: Boolean(target.dueToday),
                  status: 'received',
                  createdAtLabel: clampStr(target.createdAt, 60, 'Today'),
                  timeline: nextTimeline,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            } catch (err) {
              captureFirestoreError(err, OperationType.UPDATE, path);
              void enqueueOfflineAction({
                id: `update_item_${targetId}_${Date.now()}`,
                ownerId: firebaseUser.uid,
                type: 'update_item',
                targetId,
                data: updatePayload,
              });
            }
          }
        }
      } finally {
        setIsSavingRecord(false);
      }
    },
    [captureFirestoreError, firebaseUser, isSavingRecord, items, selectedItemId, showToast]
  );

  const declineHandover = useCallback(
    async (reason: string, itemIdOverride?: string) => {
      const targetId = itemIdOverride ?? selectedItemId;
      if (!targetId || isSavingRecord) return;
      const target = items.find((it) => it.id === targetId);
      if (!target || target.status === 'delivered') return;

      setIsSavingRecord(true);
      try {
        const cleanReason = clampStr(reason, 200, 'Declined at counter');
        const nowTime = formatNowTime();
        const nextTimeline = sanitizeTimeline([
          ...target.timeline.filter((t) => t.done),
          { label: `On hold · ${cleanReason}`, time: nowTime, done: true },
        ]);

        const updatedItem: CounterItem = {
          ...target,
          status: 'on_hold',
          declineReason: cleanReason,
          timeline: nextTimeline,
        };

        setItems((prev) =>
          prev.map((it) => (it.id === targetId ? updatedItem : it))
        );
        setDraftItem(null);
        showToast(`Entry put on hold: ${cleanReason}`);
        setHistory([]);
        setCurrentScreen('main');

        const ownerId = firebaseUser?.uid || 'offline-user';
        void saveItemToIndexedDb(updatedItem, ownerId);

        if (firebaseUser) {
          const updatePayload: Record<string, unknown> = {
            status: 'on_hold',
            declineReason: cleanReason,
            timeline: nextTimeline,
          };

          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            void enqueueOfflineAction({
              id: `update_item_${targetId}_${Date.now()}`,
              ownerId: firebaseUser.uid,
              type: 'update_item',
              targetId,
              data: updatePayload,
            });
          } else {
            const pending = pendingItemWritesRef.current.get(targetId);
            if (pending) await pending;

            const path = `shops/${firebaseUser.uid}/items/${targetId}`;
            const itemRef = doc(db, 'shops', firebaseUser.uid, 'items', targetId);
            try {
              const snap = await getDoc(itemRef);
              if (snap.exists()) {
                await updateDoc(itemRef, {
                  ...updatePayload,
                  updatedAt: serverTimestamp(),
                });
              } else {
                await setDoc(itemRef, {
                  ownerId: firebaseUser.uid,
                  tagNumber: clampStr(target.tagNumber, 12, '001'),
                  tagCode: clampMinStr(target.tagCode, 2, 16, '#H-001'),
                  product: clampStr(target.product, 140, 'Counter item'),
                  customerId: sanitizeId(target.customerId),
                  customerName: clampStr(target.customerName, 120, 'Customer'),
                  customerPhone: clampMinStr(target.customerPhone, 4, 30, '98000 00000'),
                  reason: clampStr(target.reason, 240, 'Inspection'),
                  updateBy: clampStr(target.updateBy, 80, 'Due today'),
                  dueToday: Boolean(target.dueToday),
                  status: 'on_hold',
                  declineReason: cleanReason,
                  createdAtLabel: clampStr(target.createdAt, 60, 'Today'),
                  timeline: nextTimeline,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            } catch (err) {
              captureFirestoreError(err, OperationType.UPDATE, path);
              void enqueueOfflineAction({
                id: `update_item_${targetId}_${Date.now()}`,
                ownerId: firebaseUser.uid,
                type: 'update_item',
                targetId,
                data: updatePayload,
              });
            }
          }
        }
      } finally {
        setIsSavingRecord(false);
      }
    },
    [captureFirestoreError, firebaseUser, isSavingRecord, items, selectedItemId, showToast]
  );

  const deliverItem = useCallback(
    async (itemId: string) => {
      if (isSavingRecord) return;
      const nowTime = formatNowTime();
      const target = items.find((i) => i.id === itemId);
      if (!target || target.status === 'delivered') return;

      setIsSavingRecord(true);
      try {
        const nextTimeline = sanitizeTimeline([
          ...target.timeline.filter((t) => t.done),
          { label: 'Delivered to customer', time: nowTime, done: true },
        ]);

        const updated: CounterItem = {
          ...target,
          status: 'delivered',
          dueToday: false,
          returnedLabel: 'Returned today',
          updateBy: 'Delivered today',
          timeline: nextTimeline,
        };
        setItems((prev) => prev.map((it) => (it.id === itemId ? updated : it)));
        setLastDeliveredItem(updated);
        setCurrentScreen('delivered');

        const ownerId = firebaseUser?.uid || 'offline-user';
        void saveItemToIndexedDb(updated, ownerId);

        if (firebaseUser) {
          const updatePayload: Record<string, unknown> = {
            status: 'delivered',
            dueToday: false,
            returnedLabel: 'Returned today',
            updateBy: 'Delivered today',
            timeline: nextTimeline,
          };

          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            void enqueueOfflineAction({
              id: `update_item_${itemId}_${Date.now()}`,
              ownerId: firebaseUser.uid,
              type: 'update_item',
              targetId: itemId,
              data: updatePayload,
            });
            showToast('Delivery recorded locally (offline)');
          } else {
            const pending = pendingItemWritesRef.current.get(itemId);
            if (pending) await pending;

            const path = `shops/${firebaseUser.uid}/items/${itemId}`;
            try {
              await updateDoc(doc(db, 'shops', firebaseUser.uid, 'items', itemId), {
                ...updatePayload,
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              captureFirestoreError(err, OperationType.UPDATE, path);
              void enqueueOfflineAction({
                id: `update_item_${itemId}_${Date.now()}`,
                ownerId: firebaseUser.uid,
                type: 'update_item',
                targetId: itemId,
                data: updatePayload,
              });
            }
          }
        }
      } finally {
        setIsSavingRecord(false);
      }
    },
    [captureFirestoreError, firebaseUser, isSavingRecord, items, showToast]
  );

  const openLookup = useCallback(
    (itemId?: string) => {
      if (itemId) setSelectedItemId(itemId);
      setHistory((prev) => [...prev.slice(-12), currentScreen]);
      setCurrentScreen('lookup');
    },
    [currentScreen]
  );

  const updateItemFromVoice = useCallback(
    (
      itemId: string,
      utterance: string,
      aiExtracted?: Record<string, unknown> | null
    ): { updated: boolean; summary: string } => {
      const parsed = parseStatusUpdateUtterance(utterance);
      const nowTime = formatNowTime();
      const target = items.find((it) => it.id === itemId);
      if (!target) return { updated: false, summary: 'Item not found' };
      if (target.status === 'delivered') {
        showToast('Delivered items cannot be modified');
        return { updated: false, summary: 'Item already delivered' };
      }

      const aiStatusRaw = typeof aiExtracted?.status === 'string' ? aiExtracted.status : '';
      const validStatuses = new Set(['received', 'in_repair', 'ready', 'on_hold']);
      const aiStatus = validStatuses.has(aiStatusRaw)
        ? (aiStatusRaw as CounterItem['status'])
        : undefined;
      const aiCharge =
        typeof aiExtracted?.charge === 'number' &&
        Number.isFinite(aiExtracted.charge) &&
        aiExtracted.charge > 0
          ? Math.min(1000000, Math.round(aiExtracted.charge))
          : undefined;
      const aiLabel =
        typeof aiExtracted?.timelineLabel === 'string' && aiExtracted.timelineLabel.trim()
          ? aiExtracted.timelineLabel.trim()
          : undefined;
      const aiUpdateBy =
        typeof aiExtracted?.updateBy === 'string' && aiExtracted.updateBy.trim()
          ? aiExtracted.updateBy.trim()
          : undefined;

      const nextStatus = aiStatus ?? parsed.status ?? target.status;
      const rawCharge = aiCharge ?? parsed.charge ?? target.charge;
      const nextCharge =
        typeof rawCharge === 'number' && Number.isFinite(rawCharge) && rawCharge >= 0
          ? Math.min(1000000, Math.round(rawCharge))
          : undefined;
      const nextUpdateBy = clampStr(
        aiUpdateBy ?? parsed.updateBy ?? target.updateBy,
        80,
        target.updateBy || 'Updated today'
      );
      const nextDueToday = nextStatus === 'ready' ? false : target.dueToday;
      const label = clampStr(aiLabel || parsed.timelineLabel || utterance.trim(), 140, 'Status updated');

      const doneSteps = target.timeline.filter((step) => step.done);
      const rawTimeline: TimelineEvent[] = [...doneSteps, { label, time: nowTime, done: true }];
      if (nextStatus !== 'ready' && nextStatus !== 'delivered' && nextStatus !== 'on_hold') {
        rawTimeline.push({
          label: 'Update due',
          time: clampStr(target.updateBy, 60, 'Today'),
          done: false,
        });
      }
      const nextTimeline = sanitizeTimeline(rawTimeline);

      const updatedItem: CounterItem = {
        ...target,
        status: nextStatus,
        charge: nextCharge,
        updateBy: nextUpdateBy,
        dueToday: nextDueToday,
        timeline: nextTimeline,
      };

      setItems((prev) =>
        prev.map((it) => (it.id === itemId ? updatedItem : it))
      );

      const ownerId = firebaseUser?.uid || 'offline-user';
      void saveItemToIndexedDb(updatedItem, ownerId);

      if (firebaseUser) {
        const path = `shops/${firebaseUser.uid}/items/${itemId}`;
        const updatePayload: Record<string, unknown> = {
          status: nextStatus,
          updateBy: nextUpdateBy,
          dueToday: nextDueToday,
          timeline: nextTimeline,
        };
        if (typeof nextCharge === 'number' && Number.isFinite(nextCharge)) {
          updatePayload.charge = nextCharge;
        }

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          void enqueueOfflineAction({
            id: `update_item_${itemId}_${Date.now()}`,
            ownerId: firebaseUser.uid,
            type: 'update_item',
            targetId: itemId,
            data: updatePayload,
          });
        } else {
          const pending = pendingItemWritesRef.current.get(itemId);
          void Promise.resolve(pending)
            .then(() =>
              updateDoc(doc(db, 'shops', firebaseUser.uid, 'items', itemId), {
                ...updatePayload,
                updatedAt: serverTimestamp(),
              })
            )
            .catch((err) => {
              captureFirestoreError(err, OperationType.UPDATE, path);
              void enqueueOfflineAction({
                id: `update_item_${itemId}_${Date.now()}`,
                ownerId: firebaseUser.uid,
                type: 'update_item',
                targetId: itemId,
                data: updatePayload,
              });
            });
        }
      }

      const spoken =
        nextStatus === 'ready'
          ? `${target.product} marked ready${nextCharge ? ` for ₹${nextCharge}` : ''}.`
          : `Updated ${target.tagCode}: ${label}`;
      speakText(spoken, settings.screenLanguage, settings.spokenReadBack);
      showToast(spoken);
      return { updated: true, summary: spoken };
    },
    [captureFirestoreError, firebaseUser, items, settings.screenLanguage, settings.spokenReadBack, showToast]
  );

  const openCustomerProfile = useCallback(
    (customerId: string) => {
      setSelectedCustomerId(customerId);
      setHistory((prev) => [...prev.slice(-12), currentScreen]);
      setCurrentScreen('profile');
    },
    [currentScreen]
  );

  const addCustomer = useCallback(
    async (data: { name: string; phone: string; area: string; landmark?: string; note?: string }) => {
      const cleanName = clampStr(data.name, 120, 'New Customer');
      const cleanPhone = clampMinStr(data.phone, 4, 30, '98000 00000');
      const cleanLandmark = data.landmark?.trim() ? clampStr(data.landmark, 160) : undefined;
      const cleanArea = clampStr(data.area || cleanLandmark || 'Local market', 160, 'Local market');
      const cleanNote = data.note?.trim() ? clampStr(data.note, 300) : undefined;
      const id = sanitizeId(`cust-${Date.now()}`);

      const created: Customer = {
        id,
        name: cleanName,
        initials: clampStr(getInitials(cleanName), 4, 'CU'),
        phone: cleanPhone,
        maskedPhone: clampMinStr(maskPhone(cleanPhone), 4, 30, '98XXX XXX00'),
        area: cleanArea,
        landmark: cleanLandmark || cleanArea,
        note: cleanNote,
        isNew: true,
      };
      setCustomers((prev) => [created, ...prev]);

      const ownerId = firebaseUser?.uid || 'offline-user';
      void saveCustomerToIndexedDb(created, ownerId);

      if (firebaseUser) {
        await ensureCleanShopWorkspace(firebaseUser);
        const path = `shops/${firebaseUser.uid}/customers/${id}`;
        const payload: Record<string, unknown> = {
          ownerId: firebaseUser.uid,
          name: created.name,
          initials: created.initials,
          phone: created.phone,
          maskedPhone: created.maskedPhone,
          area: created.area,
          isNew: true,
        };
        if (created.landmark) payload.landmark = created.landmark;
        if (cleanNote) payload.note = cleanNote;

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          void enqueueOfflineAction({
            id: `create_cust_${id}`,
            ownerId: firebaseUser.uid,
            type: 'set_customer',
            targetId: id,
            data: payload,
          });
          showToast('Customer saved locally (offline)');
        } else {
          try {
            await setDoc(doc(db, 'shops', firebaseUser.uid, 'customers', id), {
              ...payload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            captureFirestoreError(err, OperationType.CREATE, path);
            void enqueueOfflineAction({
              id: `create_cust_${id}`,
              ownerId: firebaseUser.uid,
              type: 'set_customer',
              targetId: id,
              data: payload,
            });
          }
        }
      }

      showToast(`${created.name} added to customers`);
      return created;
    },
    [captureFirestoreError, ensureCleanShopWorkspace, firebaseUser, showToast]
  );

  const updateCustomer = useCallback(
    async (id: string, updates: Partial<Customer>) => {
      const existing = customers.find((c) => c.id === id);
      if (!existing) return;

      const cleanName = updates.name !== undefined ? clampStr(updates.name, 120, existing.name) : existing.name;
      const cleanPhone = updates.phone !== undefined ? clampMinStr(updates.phone, 4, 30, existing.phone) : existing.phone;
      const cleanLandmark = updates.landmark !== undefined ? (updates.landmark.trim() ? clampStr(updates.landmark, 160) : undefined) : existing.landmark;
      const cleanArea = updates.area !== undefined ? clampStr(updates.area, 160, existing.area) : (cleanLandmark || existing.area);
      const cleanNote = updates.note !== undefined ? (updates.note.trim() ? clampStr(updates.note, 300) : undefined) : existing.note;
      const initials = updates.name !== undefined ? clampStr(getInitials(cleanName), 4, existing.initials) : existing.initials;
      const maskedPhone = updates.phone !== undefined ? clampMinStr(maskPhone(cleanPhone), 4, 30, existing.maskedPhone) : existing.maskedPhone;

      const updatedCustomer: Customer = {
        ...existing,
        name: cleanName,
        initials,
        phone: cleanPhone,
        maskedPhone,
        area: cleanArea,
        landmark: cleanLandmark || cleanArea,
        note: cleanNote,
      };

      setCustomers((prev) => prev.map((c) => (c.id === id ? updatedCustomer : c)));

      // Also update customerName and customerPhone on active items for this customer
      if (updates.name || updates.phone) {
        setItems((prev) =>
          prev.map((it) =>
            it.customerId === id
              ? {
                  ...it,
                  customerName: cleanName,
                  customerPhone: cleanPhone,
                }
              : it
          )
        );
      }

      const ownerId = firebaseUser?.uid || 'offline-user';
      void saveCustomerToIndexedDb(updatedCustomer, ownerId);

      if (firebaseUser) {
        const path = `shops/${firebaseUser.uid}/customers/${id}`;
        const payload: Record<string, unknown> = {
          name: updatedCustomer.name,
          initials: updatedCustomer.initials,
          phone: updatedCustomer.phone,
          maskedPhone: updatedCustomer.maskedPhone,
          area: updatedCustomer.area,
          isNew: Boolean(updatedCustomer.isNew),
          updatedAt: serverTimestamp(),
        };
        if (updatedCustomer.landmark) payload.landmark = updatedCustomer.landmark;
        if (cleanNote) payload.note = cleanNote;

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          void enqueueOfflineAction({
            id: `update_cust_${id}_${Date.now()}`,
            ownerId: firebaseUser.uid,
            type: 'set_customer',
            targetId: id,
            data: payload,
          });
          showToast('Profile updated locally (offline)');
        } else {
          try {
            await updateDoc(doc(db, 'shops', firebaseUser.uid, 'customers', id), payload);
          } catch (err) {
            captureFirestoreError(err, OperationType.UPDATE, path);
            void enqueueOfflineAction({
              id: `update_cust_${id}_${Date.now()}`,
              ownerId: firebaseUser.uid,
              type: 'set_customer',
              targetId: id,
              data: payload,
            });
          }
        }
      }

      showToast('Profile updated');
    },
    [captureFirestoreError, customers, firebaseUser, showToast]
  );

  const openCallSheet = useCallback((sheet: CallSheetState) => {
    setCallSheet(sheet);
  }, []);

  const closeCallSheet = useCallback(() => {
    setCallSheet(null);
  }, []);

  const clearAllRecords = useCallback(async () => {
    stopSpeaking();
    setDraftItem(null);
    setConfirmUndoStack([]);
    setConfirmRedoStack([]);
    setPreselectedCustomerForVoice(null);
    setLastDeliveredItem(null);
    setSelectedItemId(null);
    setSelectedCustomerId(null);

    void clearIndexedDbData(firebaseUser?.uid || 'offline-user');

    if (firebaseUser) {
      const uid = firebaseUser.uid;
      await ensureCleanShopWorkspace(firebaseUser);
      try {
        for (const sub of ['items', 'customers'] as const) {
          const subQ = query(collection(db, 'shops', uid, sub), where('ownerId', '==', uid));
          const snap = await getDocs(subQ);
          if (!snap.empty) {
            for (let i = 0; i < snap.docs.length; i += 400) {
              const delBatch = writeBatch(db);
              snap.docs.slice(i, i + 400).forEach((d) => delBatch.delete(d.ref));
              await delBatch.commit();
            }
          }
        }
        await updateDoc(doc(db, 'shops', uid), {
          seeded: true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        captureFirestoreError(err, OperationType.DELETE, `shops/${uid}`);
      }
    } else {
      setItems([]);
      setCustomers([]);
    }
    showToast('All counter items and customers cleared');
  }, [captureFirestoreError, ensureCleanShopWorkspace, firebaseUser, showToast]);

  const resetDemoData = useCallback(async () => {
    stopSpeaking();
    setDraftItem(null);
    setConfirmUndoStack([]);
    setConfirmRedoStack([]);
    setPreselectedCustomerForVoice(null);
    setLastDeliveredItem(null);

    if (firebaseUser) {
      const uid = firebaseUser.uid;
      setIsSeedingShop(true);
      try {
        await ensureCleanShopWorkspace(firebaseUser);
        for (const sub of ['items', 'customers', 'staff'] as const) {
          const subQ = query(collection(db, 'shops', uid, sub), where('ownerId', '==', uid));
          const snap = await getDocs(subQ);
          if (!snap.empty) {
            for (let i = 0; i < snap.docs.length; i += 400) {
              const delBatch = writeBatch(db);
              snap.docs.slice(i, i + 400).forEach((d) => delBatch.delete(d.ref));
              await delBatch.commit();
            }
          }
        }

        await writeStarterRecordsForShop(
          uid,
          shopProfile.ownerName || firebaseUser.displayName || 'Shop Owner',
          shopProfile.phone || 'Not set'
        );
        await updateDoc(doc(db, 'shops', uid), {
          seeded: true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        captureFirestoreError(err, OperationType.WRITE, `shops/${uid}`);
      } finally {
        setIsSeedingShop(false);
      }
    } else {
      setItems(SEED_ITEMS);
      setCustomers(SEED_CUSTOMERS);
      setStaff(DEFAULT_STAFF);
    }

    setSelectedItemId(SEED_ITEMS[0].id);
    setSelectedCustomerId(SEED_CUSTOMERS[0].id);
    showToast('Sample demo counter data loaded (12 active items)');
  }, [
    captureFirestoreError,
    ensureCleanShopWorkspace,
    firebaseUser,
    shopProfile.ownerName,
    shopProfile.phone,
    showToast,
    writeStarterRecordsForShop,
  ]);

  const value: HandoContextValue = {
    authReady,
    isAuthenticated: Boolean(firebaseUser),
    firebaseUser,
    isAuthBusy,
    isSeedingShop,
    isSavingRecord,
    authError,
    syncError,
    currentScreen,
    items,
    customers,
    staff,
    shopProfile,
    settings,
    draftItem,
    canUndoDraft: confirmUndoStack.length > 0,
    canRedoDraft: confirmRedoStack.length > 0,
    selectedItemId,
    selectedCustomerId,
    preselectedCustomerForVoice,
    lastDeliveredItem,
    toastMessage,
    callSheet,
    nextTagNumber,
    termsOrigin,
    languageOrigin,
    clearAuthError,
    clearSyncError,
    signInWithGoogle,
    logout,
    navigate,
    goBack,
    goHome,
    setTermsOrigin,
    setLanguageOrigin,
    setTheme,
    toggleTheme,
    setScreenLanguage,
    toggleVoiceLanguage,
    toggleSetting,
    updateShopProfile,
    addStaffMember,
    toggleStaffDeliverPermission,
    removeStaffMember,
    startListening,
    createDraftFromVoice,
    updateDraftField,
    undoDraft,
    redoDraft,
    confirmDraftToHandover,
    openHandoverForItem,
    acceptHandover,
    declineHandover,
    deliverItem,
    openLookup,
    updateItemFromVoice,
    openCustomerProfile,
    addCustomer,
    updateCustomer,
    openCallSheet,
    closeCallSheet,
    showToast,
    clearToast,
    resetDemoData,
    clearAllRecords,
  };

  return <HandoContext.Provider value={value}>{children}</HandoContext.Provider>;
};

export function useHando(): HandoContextValue {
  const ctx = useContext(HandoContext);
  if (!ctx) throw new Error('useHando must be used inside HandoProvider');
  return ctx;
}
