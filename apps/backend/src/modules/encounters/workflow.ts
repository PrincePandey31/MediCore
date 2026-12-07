// These are record-keeping transitions, not clinical treatment rules.
export function canStartEncounter(status: string) { return status === "CHECKED_IN"; }
export function canCloseEncounter(appointmentStatus: string, encounterStatus: string) {
  return appointmentStatus === "IN_PROGRESS" && encounterStatus === "OPEN";
}
export function canChangeMedication(from: string, to: string) {
  return (from === "ORDERED" && (to === "IN_PROGRESS" || to === "CANCELLED")) ||
    (from === "IN_PROGRESS" && (to === "COMPLETED" || to === "CANCELLED"));
}
export function doctorCanAccess(assigned: boolean, consent: boolean, activeCare: boolean) {
  return assigned && consent && activeCare;
}
