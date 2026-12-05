import { invokeCronRoute } from "../lib/invokeCronRoute";

export default async function () {
  await invokeCronRoute("/api/cron/whatsapp", "whatsapp");
}
