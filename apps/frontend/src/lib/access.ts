export const roles = ["PATIENT", "RECEPTIONIST", "DOCTOR", "NURSE", "LAB_TECHNICIAN", "BILLING_OFFICER", "ADMIN"] as const;
export type Role = typeof roles[number];
export type Profile = { id: string; role: Role; patientId: string | null; staffId: string | null };
export type Session = { token: string; profile: Profile };
export const roleNames: Record<Role, string> = { PATIENT: "Patient", RECEPTIONIST: "Receptionist", DOCTOR: "Doctor", NURSE: "Nurse", LAB_TECHNICIAN: "Lab technician", BILLING_OFFICER: "Billing officer", ADMIN: "Administrator" };
export const navigation = {
  PATIENT: ["Appointments", "Waiting list", "My records", "Consent", "Invoices", "My profile", "Providers", "Departments"],
  RECEPTIONIST: ["Patients", "Appointments", "Waiting list", "Providers", "Departments"],
  DOCTOR: ["Appointments", "Encounters", "Waiting list", "Providers", "Departments"],
  NURSE: ["Providers", "Departments"],
  LAB_TECHNICIAN: ["Lab queue", "Providers", "Departments"],
  BILLING_OFFICER: ["Invoices", "Providers", "Departments"],
  ADMIN: ["Departments", "Staff", "Providers", "Audit log", "Analytics"],
} as const satisfies Record<Role, readonly string[]>;
export function tabs(role: Role): readonly string[] { return navigation[role]; }
export function canOpen(role: Role, page: string) { return tabs(role).includes(page); }
export function localInstant(value: string) { const date = new Date(value); if (!Number.isFinite(date.getTime())) throw new Error("Choose a valid date and time."); return date.toISOString(); }
export function amountMinor(value: string) {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) throw new Error("Enter a positive rupee amount with up to two decimals.");
  const [whole, fraction = ""] = value.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (amount <= 0 || amount > 2147483647) throw new Error("Amount outside supported range.");
  return amount;
}
