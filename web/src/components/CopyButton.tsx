import { useState } from "react";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState("");
  return (
    <span className="copy-control">
      <button type="button" className="button soft copy-button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setStatus(`${label} copied.`);
        } catch {
          setStatus("Copy unavailable. Select and copy the displayed text.");
        }
      }}>Copy {label}</button>
      <span role="status">{status}</span>
    </span>
  );
}
