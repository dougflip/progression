/**
 * Share (↗): a link to the open item. The link carries the doc (never its
 * recordings) and, if wanted, its practice. Copy it, or hand it to the system's
 * share sheet where there is one. A long link also offers the JSON, for Import.
 */

import { useEffect, useState } from "react";
import { practiceSummary } from "../../core/practice";
import type { Doc, Practice } from "../../model/schema";
import { assertNever, type DeepReadonly } from "../../model/types";
import { LONG_URL, shareEnvelope, sharePracticeByDefault, shareUrl } from "../../storage/share";
import { Sheet, Switch, Where } from "../ui/controls";
import { recordings } from "../ui/format";

type R<T> = DeepReadonly<T>;

/** The device's clipboard and share sheet (passed in, so tests can fake them). */
export interface ShareDevice {
  copy: (text: string) => Promise<void>;
  /** Undefined where the Web Share API isn't available. */
  share: ((data: { title: string; url: string }) => Promise<void>) | undefined;
}

export interface ShareSheetProps {
  doc: R<Doc>;
  practice: R<Practice>;
  takeCount: number;
  /** The app's address, ending in `/`. */
  appUrl: string;
  device: ShareDevice;
  onClose: () => void;
}

type Status =
  | { kind: "idle" }
  | { kind: "copied"; what: "link" | "json" }
  | { kind: "copyFailed" }
  | { kind: "shareFailed"; message: string };

export function ShareSheet(props: ShareSheetProps) {
  const { doc, practice, takeCount, appUrl, device } = props;
  const [withPractice, setWithPractice] = useState(() => sharePracticeByDefault(practice));
  // The link for the JSON it was made from: a stale one isn't shown while the next is made.
  const [made, setMade] = useState<{ json: string; url: string }>();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const env = shareEnvelope(doc, practice, withPractice);
  const json = JSON.stringify(env);

  const url = made?.json === json ? made.url : undefined;

  useEffect(() => {
    let live = true;
    void shareUrl(appUrl, JSON.parse(json)).then((u) => live && setMade({ json, url: u }));
    return () => void (live = false);
  }, [appUrl, json]);

  const copy = (text: string, what: "link" | "json") =>
    device.copy(text).then(
      () => setStatus({ kind: "copied", what }),
      () => setStatus({ kind: "copyFailed" }),
    );
  const share = device.share;
  const summary = practiceSummary(practice);
  const long = url !== undefined && url.length > LONG_URL;

  return (
    <Sheet title="Share" onClose={props.onClose}>
      <p className="d-sub">
        A link to “{doc.title}”. It opens as a new item in the other person's library.
      </p>
      <Switch
        label="Include practice settings"
        hint={summary.length ? summary.join(", ") : "Defaults: nothing to include"}
        on={withPractice}
        onChange={setWithPractice}
      />
      <textarea
        className="text code share-url"
        aria-label="Link"
        readOnly
        rows={3}
        value={url ?? "Making the link…"}
        onFocus={(e) => e.currentTarget.select()}
      />
      <p className="d-sub tnum">
        {url === undefined ? "…" : `${url.length.toLocaleString()} characters`}
        {long && (
          <span className="warn">
            {" "}
            · Long links can break in some apps. If it doesn't open, send the JSON instead (Library
            → Import).
          </span>
        )}
      </p>
      <div className="share-acts">
        <button
          type="button"
          className="chipbtn on"
          disabled={url === undefined}
          onClick={() => url && void copy(url, "link")}
        >
          Copy link
        </button>
        {share && (
          <button
            type="button"
            className="chipbtn"
            disabled={url === undefined}
            onClick={() =>
              url &&
              share({ title: doc.title, url }).catch((e: unknown) => {
                // Closing the system sheet isn't a failure.
                if (e instanceof DOMException && e.name === "AbortError") return;
                setStatus({ kind: "shareFailed", message: String(e) });
              })
            }
          >
            Share…
          </button>
        )}
        {long && (
          <button type="button" className="chipbtn" onClick={() => void copy(json, "json")}>
            Copy JSON
          </button>
        )}
      </div>
      <StatusLine status={status} />
      <Where>
        {takeCount > 0 && `Recordings stay on this device (${recordings(takeCount)}). `}
        Never included: recordings, volume levels, playback position, app settings.
      </Where>
    </Sheet>
  );
}

function StatusLine({ status }: { status: Status }) {
  switch (status.kind) {
    case "idle":
      return null;
    case "copied":
      return (
        <p className="d-sub" role="status">
          {status.what === "link" ? "Link copied." : "JSON copied."}
        </p>
      );
    case "copyFailed":
      return (
        <p className="banner" role="alert">
          Couldn't copy. Tap the link above, select it all and copy it.
        </p>
      );
    case "shareFailed":
      return (
        <p className="banner" role="alert">
          Couldn't share: {status.message}
        </p>
      );
    default:
      return assertNever(status);
  }
}

/** The browser's clipboard and share sheet. */
export const BROWSER_SHARE: ShareDevice = {
  copy: (text) => navigator.clipboard.writeText(text),
  share:
    typeof navigator !== "undefined" && typeof navigator.share === "function"
      ? (data) => navigator.share(data)
      : undefined,
};
