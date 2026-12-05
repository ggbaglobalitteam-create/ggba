import { jsonError } from "@/lib/api/routeUtils";

export async function POST() {
  return jsonError(410, "Sign in to view your application status.", "PORTAL_REQUIRED");
}
