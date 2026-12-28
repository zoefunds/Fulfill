/** Display ledger timestamps in the viewer's timezone and an unambiguous UTC form. */
export function Deadline({ label, seconds }: { label: string; seconds: bigint }) {
  const date = new Date(Number(seconds) * 1000);
  if (!Number.isFinite(date.getTime())) {
    return <p>{label}: timestamp outside supported display range ({seconds.toString()} Unix seconds).</p>;
  }
  const local = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium", timeStyle: "long",
  }).format(date);
  return (
    <p className="deadline">
      <strong>{label}</strong><br />
      <time dateTime={date.toISOString()}>{local} (local)</time><br />
      <small>{date.toUTCString()} (UTC)</small>
    </p>
  );
}
