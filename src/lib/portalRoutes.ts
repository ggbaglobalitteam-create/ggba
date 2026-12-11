export const PORTAL_LOGIN_ROUTE = "/portal/login";
export const APPLICATION_STATUS_ROUTE = "/portal/applicant/status";
export const APPOINTMENT_BOOKING_ROUTE = "/portal/applicant/booking";

export function isPortalShellRoute(pathname: string) {
  return /^\/portal\/(admin|agent|applicant|institution|assignments|tutorials)(\/|$)/.test(pathname);
}
