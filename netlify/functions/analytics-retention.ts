import { invokeCronRoute } from "../lib/invokeCronRoute";

/** Weekly analytics cleanup at 04:00 UTC on Sunday (schedule in netlify.toml). */
export default async () => {
  await invokeCronRoute("/api/cron/analytics-retention", "analytics-retention");
};
