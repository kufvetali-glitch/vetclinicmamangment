import { STAGE_LABEL } from "./stage";
import type { FieldDef } from "@/components/kit";
import { ANIMAL_STATUS, CASE_STATUS, EXPENSE_CAT, GOVERNORATES, PRODUCT_CAT, ROUTES_ADMIN, SEX, SPECIES } from "./format";

const gov = Object.fromEntries(GOVERNORATES.map((g) => [g, g]));

export const OWNER_FIELDS: FieldDef[] = [
  { name: "full_name", label: "الاسم الكامل", required: true },
  { name: "phone", label: "رقم الهاتف", type: "tel", required: true, placeholder: "07XXXXXXXXX" },
  { name: "email", label: "البريد الإلكتروني", type: "email" },
  { name: "governorate", label: "المحافظة", type: "select", options: gov },
  { name: "district", label: "القضاء" },
  { name: "address", label: "العنوان" },
  { name: "extra_info", label: "معلومات إضافية", type: "textarea", full: true },
  { name: "notes", label: "ملاحظات", type: "textarea", full: true },
];

export const ANIMAL_FIELDS: FieldDef[] = [
  { name: "name", label: "اسم الحيوان", required: true },
  { name: "owner_id", label: "المربي", type: "owner", required: true },
  { name: "species", label: "النوع", type: "select", options: SPECIES, required: true },
  { name: "breed", label: "السلالة" },
  { name: "sex", label: "الجنس", type: "select", options: SEX },
  { name: "birth_date", label: "تاريخ الميلاد", type: "date" },
  { name: "estimated_age", label: "العمر التقديري (إن لم يُعرف التاريخ)" },
  { name: "color", label: "اللون" },
  { name: "weight", label: "الوزن (كغ)", type: "number" },
  { name: "microchip", label: "رقم الشريحة الإلكترونية" },
  { name: "status", label: "الحالة", type: "select", options: ANIMAL_STATUS },
  { name: "photo", label: "صورة الحيوان", type: "image" },
  { name: "notes", label: "ملاحظات إضافية", type: "textarea", full: true },
];

export const VISIT_FIELDS: FieldDef[] = [
  { name: "animal_id", label: "الحيوان", type: "animal", required: true },
  { name: "visit_at", label: "تاريخ ووقت الزيارة", type: "datetime", required: true },
  { name: "complaint", label: "الشكوى الرئيسية", required: true, full: true },
  { name: "history", label: "التاريخ المرضي", type: "textarea" },
  { name: "exam", label: "الفحص السريري", type: "textarea" },
  { name: "temperature", label: "درجة الحرارة (°م)", type: "number" },
  { name: "weight", label: "الوزن (كغ)", type: "number" },
  { name: "diagnosis", label: "التشخيص", full: true },
  { name: "lab_tests", label: "الفحوصات المختبرية", type: "textarea" },
  { name: "lab_results", label: "نتائج الفحوصات", type: "textarea" },
  { name: "treatment", label: "العلاج الموصوف", type: "textarea", full: true },
  { name: "notes", label: "ملاحظات الطبيب", type: "textarea", full: true },
  { name: "follow_up", label: "موعد المراجعة القادمة", type: "date" },
  { name: "case_status", label: "حالة الحالة المرضية", type: "select", options: CASE_STATUS },
  { name: "stage", label: "مرحلة الزيارة اليوم", type: "select", options: STAGE_LABEL },
];

export const VACCINE_FIELDS: FieldDef[] = [
  { name: "animal_id", label: "الحيوان", type: "animal", required: true },
  { name: "vaccine_name", label: "اسم اللقاح", required: true },
  { name: "manufacturer", label: "الشركة المصنعة" },
  { name: "batch", label: "رقم التشغيلة Batch" },
  { name: "given_date", label: "تاريخ إعطاء اللقاح", type: "date", required: true },
  { name: "dose", label: "الجرعة" },
  { name: "route", label: "طريقة الإعطاء", type: "select", options: ROUTES_ADMIN },
  { name: "vet_name", label: "الطبيب المسؤول" },
  { name: "next_due", label: "تاريخ الجرعة القادمة", type: "date" },
  { name: "notes", label: "ملاحظات", type: "textarea", full: true },
];

export const PRODUCT_FIELDS: FieldDef[] = [
  { name: "name", label: "اسم المنتج", required: true },
  { name: "category", label: "التصنيف", type: "select", options: PRODUCT_CAT, required: true },
  { name: "manufacturer", label: "الشركة المصنعة" },
  { name: "batch", label: "رقم التشغيلة" },
  { name: "production_date", label: "تاريخ الإنتاج", type: "date" },
  { name: "expiry_date", label: "تاريخ انتهاء الصلاحية", type: "date" },
  { name: "purchase_price", label: "سعر الشراء (د.ع)", type: "number" },
  { name: "sale_price", label: "سعر البيع (د.ع)", type: "number", required: true },
  { name: "quantity", label: "الكمية الافتتاحية", type: "number" },
  { name: "min_stock", label: "الحد الأدنى للمخزون", type: "number" },
  { name: "unit", label: "الوحدة (علبة، قنينة…)" },
];

export const EXPENSE_FIELDS: FieldDef[] = [
  { name: "description", label: "الوصف", required: true, full: true },
  { name: "category", label: "التصنيف", type: "select", options: EXPENSE_CAT, required: true },
  { name: "amount", label: "المبلغ (د.ع)", type: "number", required: true },
  { name: "date", label: "التاريخ", type: "date", required: true },
];
