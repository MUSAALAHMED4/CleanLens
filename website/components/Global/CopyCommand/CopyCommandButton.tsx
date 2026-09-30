"use client";
import { useState, type ReactNode } from "react";
import { INSTALL_COMMAND } from "@/lib/constants";

type CopyCommandButtonProps = {
  children: ReactNode;
  okText: string;
  failText: string;
  className?: string;
  messageClassName?: string;
  /** Shown before the copy result, e.g. "Press Ctrl+P and paste". */
  hint?: ReactNode;
};

export default function CopyCommandButton({
  children, okText, failText, className, messageClassName, hint,
}: CopyCommandButtonProps) {
  const [status, setStatus] = useState<"idle" | "ok" | "fail">("idle");

  const copy = () => {
    try {
      navigator.clipboard.writeText(INSTALL_COMMAND).then(
        () => setStatus("ok"),
        () => setStatus("fail"),
      );
    } catch {
      setStatus("fail");
    }
  };

  return (
    <>
      <button className={className} type="button" onClick={copy}>
        {children}
      </button>
      <p className={messageClassName} aria-live="polite">
        {hint}{" "}
        {status === "ok" && <span className="copy-ok">{okText}</span>}
        {status === "fail" && (
          <>
            {failText} <span className="ltr mono">{INSTALL_COMMAND}</span>
          </>
        )}
      </p>
    </>
  );
}
