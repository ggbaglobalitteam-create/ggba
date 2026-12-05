import { invokeCronRoute } from "../lib/invokeCronRoute";

export default async function () {
  await invokeCronRoute("/api/cron/document-assessment", "document assessment");
}
