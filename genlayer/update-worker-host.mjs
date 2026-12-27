/** Local operator utility: change only evidence hosts while preserving the worker queue. */
import { homedir } from "node:os";
import { oracleAddress } from "./relay-case.mjs";
import {
  updateWorkerHosts,
  recoverWorkerHosts,
} from "./worker-policy-update.mjs";

try {
  const [option, host, ...extra] = process.argv.slice(2);
  if (
    extra.length ||
    !["--add", "--remove", "--recover"].includes(option) ||
    (option === "--recover" ? host !== undefined : !host)
  )
    throw Error("Use --add HOST, --remove HOST, or --recover");
  const context = {
    directory: `${homedir()}/.config/fulfill/worker`,
    policyFile: `${homedir()}/.config/fulfill/relayer-policy.json`,
    contract: process.env.FULFILL_WORKER_CONTRACT,
    oracle: await oracleAddress(),
    budget: Number(process.env.FULFILL_WORKER_DAILY_LIMIT),
  };
  const result =
    option === "--recover"
      ? await recoverWorkerHosts(context)
      : await updateWorkerHosts(context, { action: option.slice(2), host });
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(
    `Host update stopped: ${error instanceof Error ? error.message : "unknown error"}. The worker must be stopped and any pending case or journal reconciled.`,
  );
  process.exitCode = 1;
}
