import type { CardFont } from "./fonts";
// Hand-written mirrors of backend/models/schemas.py — keep in sync.
export type Perm = "view" | "create" | "edit" | "delete" | "invoices" | "reports" | "staff" | "settings";
export type Role = "owner" | "admin" | "vet" | "receptionist" | "accountant";

export interface Prefs {
  secondary?: string;
  background?: string;
  dark?: boolean;
  sidebar?: "full" | "compact";
  dashboard?: "detailed" | "compact";
  display_name?: string;
  pinned?: string[];
}

export interface Member {
  id: string;
  user_id: string | null;
  clinic_id: string;
  email: string;
  first_name: string;
  second_name: string;
  surname: string;
  phone: string;
  avatar: string;
  role: Role;
  permissions: Perm[];
  status: "active" | "invited" | "disabled";
  prefs: Prefs;
  created_at: string;
}

export interface CardBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  fs: number;
  show: boolean;
  /** "" or missing = the template's own */
  color?: string;
  bg?: string;
  align?: "" | "start" | "center" | "end";
  bold?: boolean;
  /** replaces the element's own wording */
  text?: string;
  /** the second line of the clinic's header */
  text2?: string;
  font?: CardFont;
  /** the element's other text size, as a multiple of fs */
  fs2?: number | null;
  /** line height; letter and word spacing in em */
  lh?: number | null; ls?: number | null; ws?: number | null;
  /** between the element's parts (em), and the width of its field names (%) */
  gap?: number | null; lw?: number | null;
  /** inner margin, corners and border, in % of the page width */
  pad?: number | null; radius?: number | null; bw?: number | null; bc?: string;
}

/** One piece of text inside an element: a field's name, its value, a column's heading… Missing, null or "" follows the element. */
export interface PartStyle {
  color?: string; bg?: string;
  /** multiple of its usual size */
  fs?: number | null;
  bold?: boolean | null; font?: CardFont; align?: "" | "start" | "center" | "end";
  lh?: number | null; ls?: number | null; ws?: number | null;
  /** width of a table column, % */
  w?: number | null;
}

/** Text and frame of a whole card or ID; null or missing follows the template. An element's own choice wins. */
export interface CardType {
  font?: CardFont | null; scale?: number | null; lh?: number | null; ls?: number | null; ws?: number | null;
  frame_w?: number | null; corner?: number | null; mark?: boolean | null;
}

/** Every separately coloured part of the card; a missing one follows the template and the two main colours. */
export type CardColor = "text" | "label" | "frame" | "header_bg" | "header_text" | "header_line" | "title" | "name" | "photo_bg" | "photo_icon" | "head_bg" | "head_text" | "row_text" | "row_bg" | "row_alt"
  | "line" | "next_bg" | "next_text" | "next_line" | "footer_bg" | "footer_text" | "footer_line" | "qr" | "qr_text";
export type CardColors = Partial<Record<CardColor, string>>;

/** What the ID may set apart from the one-page card; null or missing follows the card. */
export interface CardTheme extends CardType {
  template?: VaccineCardDesign["template"] | null;
  primary?: string | null;
  accent?: string | null;
  bg?: string | null;
  show_logo?: boolean | null;
  hidden_fields?: string[] | null;
  labels?: Record<string, string> | null;
  colors?: CardColors | null;
  parts?: Record<string, PartStyle> | null;
}

export type PublicSectionKey = "clinic" | "photo" | "info" | "upcoming" | "vaccines" | "note" | "print";
export interface PublicSection {
  key: PublicSectionKey;
  label: string;
  show: boolean;
}
export interface PublicPageDesign {
  primary: string;
  bg: string;
  card: string;
  scale: number;
  photo_h: number;
  note: string;
  show_owner_phone: boolean;
  hidden_fields: string[];
  labels: Record<string, string>;
  sections: PublicSection[];
}

export interface LuxeRow { label: string; label_en: string; value: string; show: boolean; st?: Partial<Record<"label" | "en" | "value", PartStyle>> }
export interface LuxeEl {
  id: string;
  kind: "text" | "emblem" | "plumage" | "rule" | "box" | "image" | "photo" | "qr" | "list";
  x: number;
  y: number;
  w: number;
  h: number;
  fs: number;
  show: boolean;
  text: string;
  color: string;
  bg: string;
  align: "start" | "center" | "end";
  bold: boolean;
  font: "" | "ruqaa" | "amiri" | "reem" | "cormorant";
  palette: string[];
  art: "" | "cat" | "dog" | "falcon" | "paw" | "logo";
  image: string;
  /** Pictures only: how they fill their box, the part that shows, and their edges. */
  fit?: "" | "contain" | "cover" | "fill"; zoom?: number; px?: number; py?: number; pad?: number; radius?: number; bw?: number; bc?: string; opacity?: number; rot?: 0 | 90 | 180 | 270;
  cols: number;
  rows: LuxeRow[];
  lh?: number | null; ls?: number | null; ws?: number | null;
  /** thickness of a list's lines or a box's border, and the space between a list's columns */
  lw?: number | null; gap?: number | null;
}
export interface LuxePage { bg: string; els: LuxeEl[] }
export interface LuxeCol { key: string; label: string; label_en: string; w: number; bg?: string; color?: string; st?: Partial<Record<"head" | "en" | "cell", PartStyle>> }
export type LuxeTableColor = "page" | "head_bg" | "head_text" | "head_text_en" | "row_bg" | "row_alt" | "text" | "line" | "title";
export interface LuxeTable { id: string; title: string; title_en: string; source: "vaccines" | "visits" | "blank"; fill: boolean; ltr: boolean; heading?: boolean; pages: number; rows: number; margin?: number[]; cols: LuxeCol[]; colors?: Partial<Record<LuxeTableColor, string>>; /** the clinic's own design behind the table; `bare` prints it without the table */ art?: LuxeEl | null; bare?: boolean;
  st?: Partial<Record<"title" | "title_en" | "foot", PartStyle>>; /** in % of the page's width */ line_w?: number | null; head_pad?: number | null; cell_pad?: number | null }
export type LuxePageKey = "cover" | "clinic" | "animal" | "cover_en";
export type LuxeClinicKey = "name" | "name_en" | "address" | "address_en" | "phone" | "whatsapp" | "facebook" | "instagram";
/** Bilingual vaccine booklet; a missing page or an empty table list means the app's default. */
export interface LuxeDesign {
  /** Page keys and "t:<table id>"; empty means the usual order. */
  order?: string[];
  page_w: number;
  page_h: number;
  fold: boolean;
  landscape: boolean;
  primary: string;
  accent: string;
  paper: string;
  ink: string;
  head_bg: string;
  head_color: string;
  line_color: string;
  line: "solid" | "dashed" | "dotted";
  scale: number;
  english: boolean;
  plumage: boolean;
  foot: boolean;
  hide: ("clinic" | "animal")[];
  logo: string;
  clinic: Partial<Record<LuxeClinicKey, string>>;
  pages: Partial<Record<LuxePageKey, LuxePage>>;
  tables: LuxeTable[];
}

export interface VaccineCardDesign extends CardType {
  template: "classic" | "modern" | "minimal";
  primary: string;
  accent: string;
  title: string;
  id_title: string;
  footer: string;
  show_logo: boolean;
  hidden_fields: string[];
  layouts: Record<string, Record<string, CardBlock>>;
  bg: string;
  colors: CardColors;
  parts?: Record<string, PartStyle>;
  labels: Record<string, string>;
  stamp: string;
  themes: Partial<Record<"book" | "id", CardTheme>>;
  public?: PublicPageDesign | null;
  luxe?: LuxeDesign | null;
}

export type Section = "home" | "animals" | "visits" | "vax" | "bills" | "more" | "admin";

/** Clinic-wide look set by a manager; a missing key means the app's default. */
export interface ClinicLook {
  colors: Partial<Record<Section, string>>;
  names: Partial<Record<Section, string>>;
  hidden: ("animals" | "visits" | "vax" | "bills")[];
  blocks: Partial<Record<"quick" | "flow" | "todo" | "stats", boolean>>;
}

export interface ExpirySettings {
  days: number;
  email: boolean;
}

export interface SheetsStatus {
  connected: boolean;
  enabled_here: boolean;
  claimed_elsewhere: boolean;
  url: string;
  last_sync: string;
  last_rows: number;
}

export interface SheetsSyncOut {
  url: string;
  rows: number;
  logged: boolean;
  last_sync: string;
}

export interface ExpiryRunOut {
  sent: number;
  items: number;
  recipients: string[];
}

export interface Clinic {
  id: string;
  name: string;
  governorate: string;
  district: string;
  address: string;
  phone: string;
  logo: string;
  created_at: string;
  vaccine_card: VaccineCardDesign | null;
  expiry: ExpirySettings | null;
  look: ClinicLook | null;
  status: string;
  expires_at: string;
  plan_name: string;
  renew_token: string;
}

export interface ShareOut {
  token: string;
  created_at: string;
}

/** animal id → public page token; animals not on the server yet are absent */
export interface SharesOut {
  tokens: Record<string, string>;
}

export interface PublicVaccine {
  vaccine_name: string;
  manufacturer: string;
  batch: string;
  dose: string;
  given_date: string;
  next_due: string;
  vet_name: string;
}

export interface PublicAnimalInfo {
  id: string;
  name: string;
  code: string;
  species: string;
  breed: string;
  sex: string;
  birth_date: string;
  estimated_age: string;
  color: string;
  weight: string;
  microchip: string;
  photo: string;
}

export interface PublicClinic {
  name: string;
  phone: string;
  address: string;
  logo: string;
  vaccine_card: VaccineCardDesign | null;
}

export interface PublicFamilyAnimal {
  animal: PublicAnimalInfo;
  token: string;
  vaccines: PublicVaccine[];
}

export interface PublicFamily {
  clinic: PublicClinic;
  owner_name: string;
  owner_phone: string;
  owner_address: string;
  animals: PublicFamilyAnimal[];
}

export interface PublicAnimal {
  clinic: PublicClinic;
  animal: PublicAnimalInfo;
  owner_name: string;
  owner_phone: string;
  vaccines: PublicVaccine[];
  follow_ups: string[];
}

export type AccountState = "active" | "pending" | "suspended" | "expired" | "deleted";

export interface MeOut {
  user_id: string;
  email: string;
  member: Member | null;
  clinic: Clinic | null;
  permissions: Perm[];
  platform_admin: boolean;
  account_state: AccountState;
  features: Record<string, boolean>;
}

export interface FeatureDef {
  key: string;
  label: string;
  description: string;
  builtin: boolean;
}

export interface FeatureIn {
  key: string;
  label: string;
  description: string;
}

export interface AdminEntry {
  email: string;
  root: boolean;
  added_by: string;
  created_at: string;
}

export interface AdminIn {
  email: string;
}

export interface AdminClinic {
  id: string;
  name: string;
  governorate: string;
  phone: string;
  created_at: string;
  status: string;
  state: AccountState;
  expires_at: string;
  features: Record<string, boolean>;
  owner_email: string;
  owner_name: string;
  members: number;
  animals: number;
  invoices: number;
  plan_name: string;
  renewal_pending: boolean;
}

export interface Plan {
  id: string;
  name: string;
  days: number;
  price: number;
  description: string;
  features: Record<string, boolean>;
}

export interface PlanIn {
  name: string;
  days: number;
  price: number;
  description: string;
  features: Record<string, boolean>;
}

export interface RenewalRequest {
  id: string;
  clinic_id: string;
  clinic_name: string;
  requested_by: string;
  at: string;
  status: string;
}

export interface PlatformAuditEntry {
  id: string;
  at: string;
  admin: string;
  action: string;
  target: string;
  target_name: string;
  detail: string;
}

export interface AdminOverview {
  clinics: AdminClinic[];
  admins: AdminEntry[];
  features: FeatureDef[];
  plans: Plan[];
  renewals: RenewalRequest[];
  me: string;
}

export interface AdminClinicPatch {
  status?: "active" | "pending" | "suspended";
  expires_at?: string;
  features?: Record<string, boolean>;
}

export interface AdminMemberPatch {
  role?: Role;
  permissions?: Perm[];
  status?: "active" | "disabled";
}

export interface AdminOk {
  ok: boolean;
  detail: string;
}

export interface OnboardingIn {
  first_name: string;
  second_name: string;
  surname: string;
  phone: string;
  clinic_name: string;
  governorate: string;
  district: string;
  address: string;
  logo: string;
}

export interface StaffIn {
  email: string;
  first_name: string;
  surname: string;
  phone: string;
  role: Exclude<Role, "owner">;
  permissions?: Perm[];
}

export interface Change {
  change_id: string;
  collection: string;
  id: string;
  op: "upsert" | "delete";
  base_version: number;
  data: Record<string, unknown>;
}

export interface ChangeResult {
  change_id: string;
  id: string;
  collection: string;
  status: "applied" | "conflict" | "forbidden" | "error";
  message: string;
  record: Rec | null;
}

export interface PushOut {
  results: ChangeResult[];
}

export interface PullOut {
  seq: number;
  records: Record<string, Rec[]>;
}

export interface Conflict {
  id: string;
  collection: string;
  record_id: string;
  code: string;
  device_id: string;
  user_name: string;
  created_at: string;
  local_data: Record<string, unknown>;
  server_data: Record<string, unknown>;
  resolved: boolean;
}

export interface RemindersIn {
  enabled: boolean;
  days: number[];
  email: boolean;
  whatsapp: boolean;
  whatsapp_ready: boolean;
}

export interface ConfirmInfo {
  clinic_name: string;
  clinic_phone: string;
  animal_name: string;
  what: string;
  target_date: string;
  status: "none" | "confirmed" | "declined" | "reschedule";
  note: string;
}

export interface ConfirmIn {
  action: "confirmed" | "declined" | "reschedule";
  note: string;
}

export interface ReminderLog {
  id: string;
  channel: string;
  response: ConfirmInfo["status"];
  response_note: string;
  kind: string;
  record_id: string;
  animal_id: string;
  animal_name: string;
  owner_name: string;
  email: string;
  target_date: string;
  days_before: number;
  status: "pending" | "sent" | "failed";
  error: string;
  sent_at: string;
}

export interface ReminderRunOut {
  sent: number;
  failed: number;
  skipped: number;
}

export interface CalendarStatus {
  connected: boolean;
  enabled_here: boolean;
  claimed_elsewhere: boolean;
  last_sync: string;
  synced: number;
  failed: number;
}

export interface CalendarSyncOut {
  synced: number;
  failed: number;
}

export interface AuditEntry {
  id: string;
  at: string;
  user_name: string;
  action: string;
  collection: string;
  record_id: string;
  code: string;
  device_id: string;
  detail: string;
}

// Local (IndexedDB) record: synced fields + domain fields. `_pending` = 1 while unsynced.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Rec = { id: string; version: number; code?: string; deleted?: boolean; _pending?: number; [k: string]: any };

export const COLLECTIONS = [
  "owners", "animals", "visits", "vaccinations", "prescriptions", "products",
  "stock_moves", "invoices", "payments", "expenses", "attachments",
] as const;
export type CollectionName = (typeof COLLECTIONS)[number];

export interface PlanStat {
  plan_id: string;
  plan_name: string;
  price: number;
  days: number;
  active: number;
  total: number;
  value: number;
}

export interface ExpiringClinic {
  id: string;
  name: string;
  owner_email: string;
  plan_name: string;
  expires_at: string;
  days_left: number;
  price: number;
  renewal_pending: boolean;
}

export interface AdminStats {
  month: string;
  total: number;
  by_state: Record<string, number>;
  by_plan: PlanStat[];
  new_this_month: number;
  active_value: number;
  expiring: ExpiringClinic[];
  expiring_value: number;
  expired_this_month: number;
}
