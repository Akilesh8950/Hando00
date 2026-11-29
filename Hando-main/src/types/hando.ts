export type ScreenId =
  | 'loading'
  | 'login'
  | 'signup'
  | 'terms'
  | 'language'
  | 'main'
  | 'listening'
  | 'confirm'
  | 'handover'
  | 'accepted'
  | 'declined'
  | 'deliver'
  | 'delivered'
  | 'lookup'
  | 'customers'
  | 'new_customer'
  | 'profile'
  | 'settings'
  | 'edit_profile';

export type ThemeMode = 'dark' | 'light';

export type ScreenLanguageCode = 'en' | 'hi' | 'ta';

export type VoiceLanguageCode = 'hi' | 'en' | 'ta' | 'hinglish' | 'tanglish';

export type ItemStatus =
  | 'received'
  | 'in_repair'
  | 'ready'
  | 'delivered'
  | 'on_hold'
  | 'pending_handover';

export interface TimelineEvent {
  label: string;
  time: string;
  done: boolean;
}

export interface CounterItem {
  id: string;
  tagNumber: string; // e.g. "042"
  tagCode: string; // e.g. "#H-042"
  product: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  reason: string;
  updateBy: string;
  dueToday: boolean;
  status: ItemStatus;
  charge?: number;
  declineReason?: string;
  createdAt: string;
  returnedLabel?: string;
  timeline: TimelineEvent[];
}

export interface Customer {
  id: string;
  name: string;
  initials: string;
  phone: string;
  maskedPhone: string;
  area: string;
  landmark?: string;
  note?: string;
  isNew?: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  email?: string;
  phone?: string;
  canDeliver: boolean;
}

export interface ShopProfile {
  ownerName: string;
  initials: string;
  shopName: string;
  phone: string;
  address: string;
  landmark?: string;
  note?: string;
  hours: string;
}

export interface AppSettings {
  theme: ThemeMode;
  screenLanguage: ScreenLanguageCode;
  voiceLanguages: VoiceLanguageCode[];
  spokenReadBack: boolean;
  updateReminders: boolean;
}

export interface DraftItem {
  tagNumber: string;
  tagCode: string;
  customerName: string;
  customerPhone: string;
  customerId?: string;
  product: string;
  reason: string;
  updateBy: string;
  dueToday: boolean;
  transcript: string;
}
