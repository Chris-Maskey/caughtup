import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("fetch due sources", { minutes: 1 }, internal.sources.dispatch, {});
crons.daily("delete posts older than 90 days", { hourUTC: 4, minuteUTC: 0 }, internal.sources.prune, {});
export default crons;
