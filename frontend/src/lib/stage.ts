// Where a visit stands today. Older visits (and those typed in the full form) have no stage:
// a diagnosis means the visit is over, otherwise the animal is still waiting.
import type { Rec } from "./types";

export type Stage = "wait" | "exam" | "pay" | "done";
export const STAGE_LABEL: Record<Stage, string> = { wait: "في الانتظار", exam: "عند الطبيب", pay: "جاهز للدفع", done: "انتهى" };
/** Solid fills; text contrast is 5:1 or better on each. */
export const STAGE_COLOR: Record<Stage, string> = {
  wait: "bg-[#FFC21F] text-[#3A2700]", exam: "bg-[#2F5FE0] text-white", pay: "bg-[#C2450F] text-white", done: "bg-[#1F7A45] text-white",
};
export const stageOf = (v: Rec): Stage => (v.stage in STAGE_LABEL ? (v.stage as Stage) : v.diagnosis ? "done" : "wait");

/** The one step forward from a stage; the payment stage is skipped when the clinic has no invoices. */
export function nextStage(s: Stage, invoices: boolean): { to: Stage; label: string } | null {
  if (s === "wait") return { to: "exam", label: "دخول للطبيب" };
  if (s === "exam") return { to: invoices ? "pay" : "done", label: "انتهى الفحص" };
  if (s === "pay") return { to: "done", label: "إنهاء الزيارة" };
  return null;
}
