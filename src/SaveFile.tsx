import { Download, Share, ExternalLink } from "lucide-react";
export type Prepared = { file: File; complete: () => void };
export function canShare(file: File) {
  try {
    return (
      typeof navigator.share === "function" &&
      !!navigator.canShare?.({ files: [file] })
    );
  } catch {
    return false;
  }
}
function urlFor(file: File) {
  const url = URL.createObjectURL(file);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return url;
}
export function downloadFile(file: File) {
  const a = document.createElement("a");
  a.href = urlFor(file);
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
}
export function SaveFile({
  prepared,
  error,
}: {
  prepared: Prepared;
  error: (message: string) => void;
}) {
  const { file, complete } = prepared;
  const share = canShare(file),
    pdf = file.type === "application/pdf";
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  function send() {
    try {
      navigator
        .share({ files: [file], title: file.name })
        .then(complete)
        .catch(failed);
    } catch (e) {
      failed(e);
    }
  }
  function failed(e: unknown) {
    if ((e as Error)?.name !== "AbortError")
      error("Could not share this file. Try downloading it instead.");
  }
  return (
    <>
      <h2>Ready to save</h2>
      <p className="break-all">{file.name}</p>
      {ios && pdf && (
        <p>
          Repeated downloads can fail in Safari 26.x.{" "}
          {share
            ? "Use Share / Save PDF, then Save to Files."
            : "Open the PDF in a new tab and use the browser’s Share menu."}
        </p>
      )}
      {share && (
        <button className="primary" onClick={send}>
          <Share />
          Share / Save {pdf ? "PDF" : "ZIP"}
        </button>
      )}
      <button
        className={share ? "" : "primary"}
        onClick={() => {
          try {
            downloadFile(file);
            complete();
          } catch {
            error("Download failed. Try another save option.");
          }
        }}
      >
        <Download />
        Download {pdf ? "PDF" : "ZIP"}
      </button>
      {pdf && (
        <button
          onClick={() => {
            const tab = window.open(urlFor(file), "_blank");
            if (tab) tab.opener = null;
            else error("Allow pop-ups to open this PDF.");
          }}
        >
          <ExternalLink />
          Open PDF in new tab
        </button>
      )}
    </>
  );
}
