from typing import Annotated, Any, Literal, Optional

from pydantic import BaseModel, Field, model_validator


class Member(BaseModel):
    id: str
    user_id: Optional[str] = None
    clinic_id: str
    email: str
    first_name: str = ""
    second_name: str = ""
    surname: str = ""
    phone: str = ""
    avatar: str = ""
    role: str
    permissions: list[str] = []
    status: str
    prefs: dict[str, Any] = {}
    created_at: str = ""


HexColor = Annotated[str, Field(pattern=r"^#[0-9a-fA-F]{6}$")]
OptColor = Annotated[str, Field(pattern=r"^(#[0-9a-fA-F]{6})?$")]  # "" = the template's own colour
FieldLabels = Annotated[dict[str, Annotated[str, Field(max_length=40)]], Field(max_length=40)]


CardFont = Literal["", "plex", "arial", "readex", "ruqaa", "amiri", "reem"]
LineHeight = Annotated[float, Field(ge=0.8, le=3)]
LetterSpace = Annotated[float, Field(ge=-0.1, le=1)]  # em
WordSpace = Annotated[float, Field(ge=-0.2, le=3)]  # em


class PartStyle(BaseModel):
    """One piece of text inside an element: a field's name, its value, a column's heading… None or "" follows the element."""
    color: OptColor = ""
    bg: OptColor = ""
    fs: Optional[float] = Field(default=None, ge=0.3, le=4)  # multiple of its usual size
    bold: Optional[bool] = None
    font: CardFont = ""
    align: Literal["", "start", "center", "end"] = ""
    lh: Optional[LineHeight] = None
    ls: Optional[LetterSpace] = None
    ws: Optional[WordSpace] = None
    w: Optional[float] = Field(default=None, ge=3, le=90)  # width of a table column, %


PartStyles = Annotated[dict[Annotated[str, Field(max_length=40)], PartStyle], Field(max_length=80)]


class CardType(BaseModel):
    """Text and frame of a whole card or ID; None follows the template. An element's own choice wins."""
    font: Optional[CardFont] = None
    scale: Optional[float] = Field(default=None, ge=0.5, le=2)
    lh: Optional[LineHeight] = None
    ls: Optional[LetterSpace] = None
    ws: Optional[WordSpace] = None
    frame_w: Optional[float] = Field(default=None, ge=0, le=3)  # % of the page width
    corner: Optional[float] = Field(default=None, ge=0, le=12)
    mark: Optional[bool] = None  # the faint paw behind the ID


class CardBlock(BaseModel):
    """One element of the vaccine card, positioned in % of the page; fs = font size in % of page width."""
    x: float
    y: float
    w: float
    h: float
    fs: float = 2
    show: bool = True
    color: OptColor = ""
    bg: OptColor = ""
    align: Literal["", "start", "center", "end"] = ""
    bold: bool = False
    text: str = Field(default="", max_length=200)  # replaces the element's own wording
    text2: str = Field(default="", max_length=200)  # the second line of the clinic's header
    font: CardFont = ""
    fs2: Optional[float] = Field(default=None, ge=0.3, le=3)  # the element's other text size, as a multiple of fs
    lh: Optional[LineHeight] = None
    ls: Optional[LetterSpace] = None
    ws: Optional[WordSpace] = None
    gap: Optional[float] = Field(default=None, ge=0, le=5)  # between the element's parts, em
    lw: Optional[float] = Field(default=None, ge=5, le=80)  # width of the field names, %
    pad: Optional[float] = Field(default=None, ge=0, le=15)  # inner margin, % of the page width
    radius: Optional[float] = Field(default=None, ge=0, le=50)
    bw: Optional[float] = Field(default=None, ge=0, le=5)
    bc: OptColor = ""


# every separately coloured part of the card; a missing key follows the template and the two main colours
CardColors = dict[Literal["text", "label", "frame", "header_bg", "header_text", "header_line", "title", "name", "photo_bg", "photo_icon", "head_bg", "head_text", "row_text", "row_bg", "row_alt",
                          "line", "next_bg", "next_text", "next_line", "footer_bg", "footer_text", "footer_line", "qr", "qr_text"], OptColor]


class CardTheme(CardType):
    """What the ID may set apart from the one-page card; a missing value follows the card."""
    template: Optional[Literal["classic", "modern", "minimal"]] = None
    primary: Optional[HexColor] = None
    accent: Optional[HexColor] = None
    bg: Optional[OptColor] = None
    show_logo: Optional[bool] = None
    hidden_fields: Optional[list[str]] = None
    labels: Optional[FieldLabels] = None
    colors: Optional[CardColors] = None  # never follows the card: the ID has its own
    parts: Optional[PartStyles] = None  # as colors


class PublicSection(BaseModel):
    key: Literal["clinic", "photo", "info", "upcoming", "vaccines", "note", "print"]
    label: str = Field(default="", max_length=60)
    show: bool = True


class PublicPageDesign(BaseModel):
    """The page behind the QR. What is hidden here is also left out of the public API response."""
    primary: OptColor = ""
    bg: OptColor = ""
    card: OptColor = ""
    scale: float = Field(default=1, ge=0.8, le=1.4)
    photo_h: int = Field(default=320, ge=120, le=520)
    note: str = Field(default="", max_length=500)
    show_owner_phone: bool = False  # strangers can scan the QR, so only on the clinic's explicit choice
    hidden_fields: list[str] = []
    labels: FieldLabels = {}
    sections: list[PublicSection] = Field(default=[], max_length=7)  # in page order; empty = the app's default


ImageData = Annotated[str, Field(max_length=700_000, pattern=r"^(data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+)?$")]
PageColor = Annotated[str, Field(pattern=r"^(primary|accent|#[0-9a-fA-F]{6})?$")]  # may follow the booklet's own colours
LuxeFont = Literal["", "ruqaa", "amiri", "reem", "cormorant"]


class LuxeRow(BaseModel):
    """One line of a list: a bilingual label and a value ({name}, {whatsapp}… are filled in; empty = a line to write on)."""
    label: str = Field(default="", max_length=60)
    label_en: str = Field(default="", max_length=60)
    value: str = Field(default="", max_length=200)
    show: bool = True
    st: dict[Literal["label", "en", "value"], PartStyle] = {}


class LuxeEl(BaseModel):
    """One element of a bilingual-booklet page: place in % of the page, fs in % of its width."""
    id: str = Field(max_length=24)
    kind: Literal["text", "emblem", "plumage", "rule", "box", "image", "photo", "qr", "list"]
    x: float = Field(ge=0, le=100)
    y: float = Field(ge=0, le=100)
    w: float = Field(ge=1, le=100)
    h: float = Field(ge=0.2, le=100)
    fs: float = Field(default=4, ge=1, le=24)
    show: bool = True
    text: str = Field(default="", max_length=400)
    color: PageColor = ""
    bg: PageColor = ""
    align: Literal["start", "center", "end"] = "center"
    bold: bool = False
    font: LuxeFont = ""
    palette: list[HexColor] = Field(default=[], max_length=5)  # of the cat and dog; empty = the app's
    art: Literal["", "cat", "dog", "falcon", "paw", "logo"] = ""
    image: ImageData = ""
    # pictures: how they fill their box, the part that shows, and their edges (radius: 50 = round; bw in % of the page's width)
    fit: Literal["", "contain", "cover", "fill"] = ""
    zoom: float = Field(default=1, ge=1, le=4)
    px: float = Field(default=50, ge=0, le=100)
    py: float = Field(default=50, ge=0, le=100)
    pad: float = Field(default=0, ge=0, le=20)
    radius: float = Field(default=0, ge=0, le=50)
    bw: float = Field(default=0, ge=0, le=5)
    bc: PageColor = ""
    opacity: float = Field(default=1, ge=0.05, le=1)
    rot: Literal[0, 90, 180, 270] = 0
    cols: int = Field(default=1, ge=1, le=2)
    rows: list[LuxeRow] = Field(default=[], max_length=16)
    lh: Optional[LineHeight] = None
    ls: Optional[LetterSpace] = None
    ws: Optional[WordSpace] = None
    lw: Optional[float] = Field(default=None, ge=0, le=3)  # thickness of a list's lines or a box's border, % of the page's width
    gap: Optional[float] = Field(default=None, ge=0, le=40)  # between a list's columns, %


class LuxePage(BaseModel):
    bg: PageColor = ""
    els: list[LuxeEl] = Field(default=[], max_length=30)


class LuxeCol(BaseModel):
    key: str = Field(default="", max_length=20)  # field of the record; "" = left empty for writing
    label: str = Field(default="", max_length=40)
    label_en: str = Field(default="", max_length=40)
    w: float = Field(default=15, ge=4, le=80)
    bg: OptColor = ""  # this column alone; wins over the rows' colours
    color: OptColor = ""
    st: dict[Literal["head", "en", "cell"], PartStyle] = {}


class LuxeTable(BaseModel):
    id: str = Field(max_length=24)
    title: str = Field(default="", max_length=60)
    title_en: str = Field(default="", max_length=60)
    source: Literal["vaccines", "visits", "blank"] = "blank"
    fill: bool = True
    ltr: bool = False  # columns run from left to right
    heading: bool = False  # print the title above the table; it always names the list in the designer
    pages: int = Field(default=4, ge=1, le=20)
    rows: int = Field(default=4, ge=1, le=14)
    margin: list[Annotated[float, Field(ge=0, le=40)]] = Field(default=[], max_length=4)  # mm: top, right, bottom, left of the table as read; empty = automatic
    cols: list[LuxeCol] = Field(default=[], max_length=10)
    art: Optional[LuxeEl] = None  # the clinic's own design or picture behind the table, placed in % of the page as the table is read
    colors: dict[Literal["page", "head_bg", "head_text", "head_text_en", "row_bg", "row_alt", "text", "line", "title"], OptColor] = {}  # missing = the booklet's own
    bare: bool = False  # print only that design, without the table
    st: dict[Literal["title", "title_en", "foot"], PartStyle] = {}
    line_w: Optional[float] = Field(default=None, ge=0, le=2)  # % of the page's width, as are the two below
    head_pad: Optional[float] = Field(default=None, ge=0, le=6)
    cell_pad: Optional[float] = Field(default=None, ge=0, le=6)


class LuxeDesign(BaseModel):
    """Bilingual vaccine booklet: Arabic cover, optional clinic and animal pages, wide tables, English cover."""
    page_w: float = Field(default=105, ge=60, le=297)  # mm, one page
    page_h: float = Field(default=148, ge=80, le=420)
    fold: bool = True  # two pages on each side of a folded sheet
    landscape: bool = True  # tables run along the page's long side
    primary: HexColor = "#17233f"
    accent: HexColor = "#1c8c8c"
    paper: HexColor = "#ffffff"
    ink: HexColor = "#17233f"
    head_bg: OptColor = ""
    head_color: OptColor = ""
    line_color: OptColor = ""
    line: Literal["solid", "dashed", "dotted"] = "solid"
    scale: float = Field(default=1, ge=0.6, le=1.6)
    english: bool = True  # English beside the Arabic labels
    plumage: bool = False
    foot: bool = False
    hide: list[Literal["clinic", "animal"]] = Field(default=["clinic", "animal"], max_length=2)  # pages left out
    logo: ImageData = ""  # for the booklet only; empty = the clinic's own picture
    clinic: dict[Literal["name", "name_en", "address", "address_en", "phone", "whatsapp", "facebook", "instagram"], Annotated[str, Field(max_length=160)]] = {}
    pages: dict[Literal["cover", "clinic", "animal", "cover_en"], LuxePage] = {}  # missing = the app's default page
    tables: list[LuxeTable] = Field(default=[], max_length=8)  # empty = the app's default tables
    order: list[Annotated[str, Field(max_length=26)]] = Field(default=[], max_length=12)  # page keys and "t:<table id>"; empty = the usual order

    @model_validator(mode="after")
    def _pictures_fit(self):
        # the design travels with /me and is cached on the device, so all its pictures share one limit
        els = [e for p in self.pages.values() for e in p.els] + [t.art for t in self.tables if t.art]
        if len(self.logo) + sum(len(e.image) for e in els) > 3_200_000:
            raise ValueError("صور الدفتر أكبر من الحد المسموح")
        return self


class VaccineCardDesign(CardType):
    template: Literal["classic", "modern", "minimal"] = "classic"
    primary: str = "#0f766e"
    accent: str = "#f59e0b"
    title: str = "شهادة تطعيم"
    id_title: str = Field(default="بطاقة تعريف حيوان", max_length=60)
    footer: str = ""
    show_logo: bool = True
    hidden_fields: list[str] = []
    layouts: dict[str, dict[str, CardBlock]] = {}  # size → block key → block (missing = default layout)
    bg: OptColor = ""
    labels: FieldLabels = {}  # field key → the clinic's own name for it
    colors: CardColors = {}
    parts: PartStyles = {}
    stamp: str = Field(default="", max_length=700_000, pattern=r"^(data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+)?$")
    themes: dict[Literal["book", "id"], CardTheme] = {}  # "book" is only read from designs saved before the old booklet was removed
    public: Optional[PublicPageDesign] = None
    luxe: Optional[LuxeDesign] = None


MenuName = Annotated[str, Field(min_length=1, max_length=24)]
Section = Literal["home", "animals", "visits", "vax", "bills", "more", "admin"]


class ClinicLook(BaseModel):
    """Clinic-wide look set by a manager. A missing key means the app's default."""
    colors: dict[Section, HexColor] = {}
    names: dict[Section, MenuName] = {}
    hidden: list[Literal["animals", "visits", "vax", "bills"]] = Field(default=[], max_length=4)  # home and more always show
    blocks: dict[Literal["quick", "flow", "todo", "stats"], bool] = {}


class ExpirySettings(BaseModel):
    days: int = Field(default=30, ge=1, le=365)
    email: bool = True


class ExpiryRunOut(BaseModel):
    sent: int
    items: int
    recipients: list[str] = []


class SheetsStatus(BaseModel):
    connected: bool
    enabled_here: bool
    claimed_elsewhere: bool
    url: str = ""
    last_sync: str = ""
    last_rows: int = 0


class SheetsSyncOut(BaseModel):
    url: str
    rows: int
    logged: bool
    last_sync: str


class Clinic(BaseModel):
    id: str
    name: str
    governorate: str = ""
    district: str = ""
    address: str = ""
    phone: str = ""
    logo: str = ""
    created_at: str = ""
    vaccine_card: Optional[VaccineCardDesign] = None
    expiry: Optional[ExpirySettings] = None
    look: Optional[ClinicLook] = None
    status: str = "active"
    expires_at: str = ""
    plan_name: str = ""
    renew_token: str = ""


class ShareOut(BaseModel):
    token: str
    created_at: str


class SharesIn(BaseModel):
    ids: list[str] = Field(max_length=500)


class SharesOut(BaseModel):
    tokens: dict[str, str]  # animal id → token; animals not on the server yet are absent


class PublicVaccine(BaseModel):
    vaccine_name: str = ""
    manufacturer: str = ""
    batch: str = ""
    dose: str = ""
    given_date: str = ""
    next_due: str = ""
    vet_name: str = ""


class PublicAnimalInfo(BaseModel):
    id: str
    name: str = ""
    code: str = ""
    species: str = ""
    breed: str = ""
    sex: str = ""
    birth_date: str = ""
    estimated_age: str = ""
    color: str = ""
    weight: str = ""
    microchip: str = ""
    photo: str = ""


class PublicClinic(BaseModel):
    name: str
    phone: str = ""
    address: str = ""
    logo: str = ""
    vaccine_card: Optional[VaccineCardDesign] = None


class PublicAnimal(BaseModel):
    clinic: PublicClinic
    animal: PublicAnimalInfo
    owner_name: str = ""
    owner_phone: str = ""  # only when the clinic turned it on
    vaccines: list[PublicVaccine] = []
    follow_ups: list[str] = []


class PublicFamilyAnimal(BaseModel):
    animal: PublicAnimalInfo
    token: str = ""  # the animal's own public page, for the QR printed on the family card
    vaccines: list[PublicVaccine] = []


class PublicFamily(BaseModel):
    clinic: PublicClinic
    owner_name: str = ""
    owner_phone: str = ""
    owner_address: str = ""
    animals: list[PublicFamilyAnimal] = []


class MeOut(BaseModel):
    user_id: str
    email: str
    member: Optional[Member] = None
    clinic: Optional[Clinic] = None
    permissions: list[str] = []
    platform_admin: bool = False
    account_state: str = "active"
    features: dict[str, bool] = {}


class FeatureDef(BaseModel):
    key: str
    label: str
    description: str = ""
    builtin: bool = False


class FeatureIn(BaseModel):
    key: str = Field(pattern=r"^[a-z][a-z0-9_]{1,30}$")
    label: str = Field(min_length=2, max_length=60)
    description: str = Field(default="", max_length=200)


class AdminEntry(BaseModel):
    email: str
    root: bool = False
    added_by: str = ""
    created_at: str = ""


class AdminIn(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class AdminClinic(BaseModel):
    id: str
    name: str
    governorate: str = ""
    phone: str = ""
    created_at: str = ""
    status: str = "active"
    state: str = "active"
    expires_at: str = ""
    features: dict[str, bool] = {}
    owner_email: str = ""
    owner_name: str = ""
    members: int = 0
    animals: int = 0
    invoices: int = 0
    plan_name: str = ""
    renewal_pending: bool = False


class Plan(BaseModel):
    id: str
    name: str
    days: int
    price: int = 0
    description: str = ""
    features: dict[str, bool] = {}


class PlanIn(BaseModel):
    name: str = Field(min_length=2, max_length=40)
    days: int = Field(ge=1, le=3650)
    price: int = Field(default=0, ge=0, le=1_000_000_000)
    description: str = Field(default="", max_length=200)
    features: dict[str, bool] = {}


class PlanStat(BaseModel):
    plan_id: str
    plan_name: str
    price: int = 0
    days: int = 0
    active: int = 0
    total: int = 0
    value: int = 0  # active clinics × plan price


class ExpiringClinic(BaseModel):
    id: str
    name: str
    owner_email: str = ""
    plan_name: str = ""
    expires_at: str
    days_left: int
    price: int = 0
    renewal_pending: bool = False


class AdminStats(BaseModel):
    month: str
    total: int
    by_state: dict[str, int]
    by_plan: list[PlanStat]
    new_this_month: int
    active_value: int
    expiring: list[ExpiringClinic]
    expiring_value: int
    expired_this_month: int


class RenewalRequest(BaseModel):
    id: str
    clinic_id: str
    clinic_name: str = ""
    requested_by: str = ""
    at: str
    status: str = "pending"


class PlatformAuditEntry(BaseModel):
    id: str
    at: str
    admin: str
    action: str
    target: str = ""
    target_name: str = ""
    detail: str = ""


class AdminOverview(BaseModel):
    clinics: list[AdminClinic]
    admins: list[AdminEntry]
    features: list[FeatureDef]
    plans: list[Plan] = []
    renewals: list[RenewalRequest] = []
    me: str


class AdminClinicPatch(BaseModel):
    status: Optional[Literal["active", "pending", "suspended"]] = None
    expires_at: Optional[str] = Field(default=None, pattern=r"^(\d{4}-\d{2}-\d{2})?$")
    features: Optional[dict[str, bool]] = None


class AdminMemberPatch(BaseModel):
    role: Optional[Literal["owner", "admin", "vet", "receptionist", "accountant"]] = None
    permissions: Optional[list[str]] = None
    status: Optional[Literal["active", "disabled"]] = None


class AdminOk(BaseModel):
    ok: bool = True
    detail: str = ""


class OnboardingIn(BaseModel):
    first_name: str = Field(min_length=1)
    second_name: str = ""
    surname: str = Field(min_length=1)
    phone: str = Field(min_length=5)
    clinic_name: str = Field(min_length=2)
    governorate: str = Field(min_length=1)
    district: str = ""
    address: str = ""
    logo: str = ""


class ProfileIn(BaseModel):
    first_name: str = Field(min_length=1)
    second_name: str = ""
    surname: str = ""
    phone: str = ""
    avatar: str = ""


class PrefsIn(BaseModel):
    prefs: dict[str, Any]


class ClinicIn(BaseModel):
    name: str = Field(min_length=2)
    governorate: str = ""
    district: str = ""
    address: str = ""
    phone: str = ""
    logo: str = ""


class StaffIn(BaseModel):
    email: str = Field(min_length=5)
    first_name: str = Field(min_length=1)
    surname: str = ""
    phone: str = ""
    role: Literal["admin", "vet", "receptionist", "accountant"]
    permissions: Optional[list[str]] = None


class StaffPatch(BaseModel):
    role: Optional[Literal["admin", "vet", "receptionist", "accountant"]] = None
    permissions: Optional[list[str]] = None
    status: Optional[Literal["active", "disabled"]] = None


class Change(BaseModel):
    change_id: str
    collection: str
    id: str
    op: Literal["upsert", "delete"] = "upsert"
    base_version: int = 0
    data: dict[str, Any] = {}


class PushIn(BaseModel):
    device_id: str
    changes: list[Change]


class ChangeResult(BaseModel):
    change_id: str
    id: str
    collection: str
    status: Literal["applied", "conflict", "forbidden", "error"]
    message: str = ""
    record: Optional[dict[str, Any]] = None


class PushOut(BaseModel):
    results: list[ChangeResult]


class PullOut(BaseModel):
    seq: int
    records: dict[str, list[dict[str, Any]]]


class Conflict(BaseModel):
    id: str
    collection: str
    record_id: str
    code: str = ""
    device_id: str = ""
    user_name: str = ""
    created_at: str
    local_data: dict[str, Any]
    server_data: dict[str, Any]
    resolved: bool = False


class ResolveIn(BaseModel):
    resolution: Literal["server", "mine"]


class RemindersIn(BaseModel):
    enabled: bool = True
    days: list[int] = [7, 3, 1]
    email: bool = True
    whatsapp: bool = False
    whatsapp_ready: bool = False  # read-only: provider keys present on the server


class ConfirmInfo(BaseModel):
    clinic_name: str
    clinic_phone: str = ""
    animal_name: str
    what: str
    target_date: str
    status: Literal["none", "confirmed", "declined", "reschedule"]
    note: str = ""


class ConfirmIn(BaseModel):
    action: Literal["confirmed", "declined", "reschedule"]
    note: str = Field(default="", max_length=300)


class ReminderLog(BaseModel):
    id: str
    channel: str = "email"
    response: str = "none"
    response_note: str = ""
    kind: str
    record_id: str
    animal_id: str = ""
    animal_name: str = ""
    owner_name: str = ""
    email: str = ""
    target_date: str
    days_before: int
    status: Literal["pending", "sent", "failed"]
    error: str = ""
    sent_at: str


class ReminderRunOut(BaseModel):
    sent: int
    failed: int
    skipped: int


class CalendarStatus(BaseModel):
    connected: bool
    enabled_here: bool
    claimed_elsewhere: bool
    last_sync: str = ""
    synced: int = 0
    failed: int = 0


class CalendarSyncOut(BaseModel):
    synced: int
    failed: int


class AuditEntry(BaseModel):
    id: str
    at: str
    user_name: str = ""
    action: str
    collection: str
    record_id: str = ""
    code: str = ""
    device_id: str = ""
    detail: str = ""
