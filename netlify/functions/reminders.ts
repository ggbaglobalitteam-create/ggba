import { invokeCronRoute } from "../lib/invokeCronRoute";

/** Daily reminder run at 03:00 UTC (schedule defined in netlify.toml). */
export default async () => {
  await invokeCronRoute("/api/cron/reminders", "reminders");
};
