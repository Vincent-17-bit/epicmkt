import { useState } from "react";
import { api } from "../../api/index.js";
import Button from "../../components/Button.jsx";
import { useToast } from "../../components/Toast.jsx";
import { fileSizeLabel, proofErrorText } from "../../lib/moderation.js";

// The proofs a seller attached to a flag. A signed URL lives for 60 seconds and every opening is audited, so the URL is
// asked for on each click and never kept: no link is rendered, nothing is cached.
export default function ProofFiles({ files = [], allowed = true, why = "" }) {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  if (!files.length) return null;

  async function open(file) {
    setBusy(file.id);
    try {
      const { url } = await api.getFlagProofUrl({ attachmentId: file.id });
      const win = window.open(url, "_blank", "noopener,noreferrer");
      if (!win) toast.push({ message: "Your browser blocked the new tab. Allow pop-ups for this site and press Open again.", tone: "error" });
    } catch (failure) {
      toast.push({ message: proofErrorText(failure?.code), tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <ul className="proof-files" aria-label="Seller proofs">
      {files.map((file) => {
        const ready = file.status === "ready";
        return (
          <li key={file.id}>
            <span>{file.original_name}</span>{" "}
            <span className="muted">{[file.mime?.split("/")[1]?.toUpperCase(), fileSizeLabel(file.size_bytes)].filter(Boolean).join(" · ")}</span>{" "}
            {ready ? (
              <Button size="sm" disabled={!allowed || busy === file.id} title={allowed ? "" : why} onClick={() => open(file)} aria-label={`Open proof ${file.original_name}`}>
                {busy === file.id ? "Opening…" : "Open"}
              </Button>
            ) : <span className="muted">Being checked</span>}
          </li>
        );
      })}
    </ul>
  );
}
