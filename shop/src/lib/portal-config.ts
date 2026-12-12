// Shared by the portal booking form (client) and its API (server).
export const PORTAL_SERVICES = [
  "Vehicle Diagnostics / Check Engine Light",
  "Brake Repair",
  "Engine Repair",
  "Scheduled Maintenance",
  "Suspension Repair",
  "Electrical Repair",
  "Pre-Purchase Inspection",
  "Other",
] as const;

export const PORTAL_SLOTS = [
  { value: "morning", label: "Morning", desc: "8 AM – 12 PM" },
  { value: "afternoon", label: "Afternoon", desc: "12 PM – 5 PM" },
  { value: "evening", label: "Evening", desc: "5 PM – 7 PM" },
] as const;

export const MAX_BOOKING_DAYS_AHEAD = 90;
export const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;

// Customers can reschedule or cancel a confirmed appointment on their own only
// up to this many hours before it starts; inside the window they call.
export const CHANGE_CUTOFF_HOURS = 24;
