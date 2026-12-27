/** Durable single-operator testnet case state machine. */
const hash = (x) => typeof x === "string" && /^0x[a-f0-9]{64}$/.test(x);
const address = (x) => typeof x === "string" && /^0x[a-fA-F0-9]{40}$/.test(x);

/** Each save must complete durably before any following side effect starts. */
export async function advanceTask(state, id, d) {
  const task = state.tasks[id];
  if (!task) throw Error("Unknown worker task");
  if (["deploying", "assessing", "relaying"].includes(task.phase))
    throw Error(
      "Submission outcome is unknown; manual reconciliation required",
    );
  if (["settled", "no_payment"].includes(task.phase)) return;
  if (task.phase === "queued") {
    const prepared = await d.prepare(task.claim);
    task.input = prepared;
    task.phase = "prepared";
    await d.save(state);
    return;
  }
  if (task.phase === "prepared") {
    let started = false;
    const deploymentHash = await d.deploy(task.input, async () => {
      if (started) throw Error("Duplicate deployment callback");
      const today = d.utcDay();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(today))
        throw Error("Invalid worker clock");
      const used = state.budget?.day === today ? state.budget.used : 0;
      if (
        !Number.isSafeInteger(used) ||
        used < 0 ||
        !Number.isSafeInteger(d.maxDailyDeployments) ||
        d.maxDailyDeployments < 0 ||
        (d.maxDailyDeployments !== 0 && used >= d.maxDailyDeployments)
      )
        throw Error("Daily testnet deployment budget exhausted");
      state.budget = { day: today, used: used + 1 };
      task.phase = "deploying";
      await d.save(state);
      started = true;
    });
    if (!started || !hash(deploymentHash))
      throw Error("Deployment submission is uncertain");
    task.deploymentHash = deploymentHash;
    task.phase = "deployment_submitted";
    await d.save(state);
    return;
  }
  if (task.phase === "deployment_submitted") {
    const result = await d.deployment(task.input, task.deploymentHash);
    if (result === null) return;
    if (!address(result)) throw Error("Invalid deployed case address");
    task.caseAddress = result;
    task.phase = "deployed";
    await d.save(state);
    return;
  }
  if (task.phase === "deployed") {
    let started = false;
    const assessmentHash = await d.assess(
      {
        ...task.input,
        deploymentHash: task.deploymentHash,
        caseAddress: task.caseAddress,
      },
      async () => {
        if (started) throw Error("Duplicate assessment callback");
        task.phase = "assessing";
        await d.save(state);
        started = true;
      },
    );
    if (!started || !hash(assessmentHash))
      throw Error("Assessment submission is uncertain");
    task.assessmentHash = assessmentHash;
    task.phase = "assessment_submitted";
    await d.save(state);
    return;
  }
  if (task.phase === "assessment_submitted") {
    const input = {
      ...task.input,
      expected: {
        ...task.input.expected,
        caseAddress: task.caseAddress,
        deployHash: task.deploymentHash,
        assessmentHash: task.assessmentHash,
      },
    };
    try {
      const candidate = await d.observe(input);
      if (!candidate || candidate.assessmentHash !== task.assessmentHash)
        throw Error("Observer returned a mismatched candidate");
      task.phase = "ready_to_relay";
    } catch (e) {
      if (
        !(e instanceof Error) ||
        e.message !== "Verdict does not support settlement"
      )
        throw e;
      task.phase = "no_payment";
    }
    await d.save(state);
    return;
  }
  if (task.phase === "ready_to_relay") {
    const input = {
      ...task.input,
      expected: {
        ...task.input.expected,
        caseAddress: task.caseAddress,
        deployHash: task.deploymentHash,
        assessmentHash: task.assessmentHash,
      },
    };
    task.phase = "relaying";
    await d.save(state);
    const receipt = await d.relay(input);
    if (
      !receipt ||
      receipt.network !== "stellar-testnet" ||
      !/^[a-f0-9]{64}$/.test(receipt.transactionHash ?? "")
    )
      throw Error("Settlement confirmation is unavailable");
    task.transactionHash = receipt.transactionHash;
    task.phase = "settled";
    await d.save(state);
    return;
  }
  throw Error("Unknown worker phase");
}
