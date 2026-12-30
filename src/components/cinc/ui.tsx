"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useChrome } from "./chrome-context";
import { EmailComposer, TextComposer, type MailDraft } from "./compose-mail";

export type { MailDraft };

export function Caret({ className = "text-current" }: { className?: string }) {
  return (
    <svg className={className} width="10" height="6" viewBox="0 0 10 6" aria-hidden>
      <path d="M1 1.15 5 4.85 9 1.15" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconClose({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

export function IconExpand({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M9 3h4v4M7 13H3V9M13 3 8.5 7.5M3 13l4.5-4.5" />
    </svg>
  );
}

export function IconPrev({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 12 12" fill="currentColor" aria-hidden>
      <path d="M8 2 3.5 6 8 10z" />
    </svg>
  );
}

export function IconNext({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 12 12" fill="currentColor" aria-hidden>
      <path d="M4 2 8.5 6 4 10z" />
    </svg>
  );
}

export function IconSearch({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <circle cx="7" cy="7" r="4.2" />
      <path d="M10.4 10.4 14 14" />
    </svg>
  );
}

export function IconMore({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <circle cx="8" cy="3.2" r="1.3" />
      <circle cx="8" cy="8" r="1.3" />
      <circle cx="8" cy="12.8" r="1.3" />
    </svg>
  );
}

export function IconPlus({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

export function IconGear({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <circle cx="8" cy="8" r="2.2" />
      <path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" />
    </svg>
  );
}

export const checkCls = "size-[14px] shrink-0 accent-[#60717b]";

export function Btn({
  children,
  onClick,
  kind = "ghost",
  disabled,
  type = "button",
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: "ghost" | "teal" | "blue" | "danger";
  disabled?: boolean;
  type?: "button" | "submit";
  title?: string;
}) {
  const cls =
    kind === "teal"
      ? "border-[#329bb9] bg-[#329bb9] text-white hover:bg-[#287f99]"
      : kind === "blue"
        ? "border-[#2f8fb8] bg-[#2f8fb8] text-white hover:bg-[#257aa0]"
        : kind === "danger"
          ? "border-[#d9363e] bg-white text-[#d9363e] hover:bg-[#fff5f5]"
          : "border-[#c8c8c8] bg-white text-[#444] hover:bg-[#f4f4f4]";
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-6 items-center gap-1 rounded-[2px] border px-2 text-[12px] disabled:cursor-not-allowed disabled:opacity-50 ${cls}`}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="mb-2 block text-[12px] text-[#444]">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  "h-[26px] w-full rounded-[2px] border border-[#ccc] bg-white px-2 text-[13px] outline-none focus:border-[#1c93b5]";

export function ModalFrame({
  title,
  children,
  onClose,
  wide,
  width,
  tone = "navy",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  width?: string;
  tone?: "navy" | "charcoal" | "light";
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/35 px-4 py-10" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[86vh] w-full overflow-auto rounded-md border border-[#e5e5e5] bg-white shadow-lg ${width || (wide ? "max-w-[960px]" : "max-w-[480px]")} ${tone === "light" ? "border-t-4 border-t-[#d8d8d8]" : "border-t-4 border-t-[#c8c8c8]"}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className={`flex items-center justify-between px-4 py-3 ${tone === "light" ? "border-b border-[#eee] bg-white text-[#333]" : tone === "charcoal" ? "bg-[#3a3a3a] text-white" : "bg-[#24384a] text-white"}`}>
          <h2 className={`text-[16px] font-semibold ${tone === "light" ? "text-[#333]" : "text-white"}`}>{title}</h2>
          <button type="button" className={`text-[20px] leading-none ${tone === "light" ? "text-[#666]" : "text-white"}`} onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="px-4 py-3">{children}</div>
      </div>
    </div>
  );
}

export function Menu({
  label,
  items,
  header,
  header2,
  splitAt,
  footer,
  onFooter,
  disabled,
  className = "",
  align = "start",
  buttonLabel,
}: {
  label: ReactNode;
  items: { label: string; onClick?: () => void; href?: string; danger?: boolean; disabled?: boolean }[];
  header?: string;
  header2?: string;
  splitAt?: number;
  footer?: string;
  onFooter?: () => void;
  disabled?: boolean;
  className?: string;
  align?: "start" | "end";
  buttonLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={`relative inline-block ${className}`} ref={ref}>
      <button
        type="button"
        disabled={disabled}
        aria-label={buttonLabel}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex items-center gap-1 disabled:opacity-50"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        {label}
      </button>
      {open ? (
        <div role="menu" className={`absolute z-50 mt-1 flex max-h-[260px] min-w-[220px] flex-col border border-[#d5d5d5] bg-white text-left shadow-md ${align === "end" ? "right-0" : "left-0"}`}>
          <div className="min-h-0 flex-1 overflow-auto py-1">
            {header ? <p className="px-3 py-1 text-[11px] font-bold tracking-wide text-[#888] uppercase">{header}</p> : null}
            {items.map((item, index) =>
              <span key={item.label}>
              {header2 && splitAt === index ? <p className="mt-1 border-t border-[#eee] px-3 py-1 text-[11px] font-bold tracking-wide text-[#888] uppercase">{header2}</p> : null}
              {item.href ? (
                <a
                  key={item.label}
                  href={item.href}
                  className={`block px-3 py-[6px] text-[13px] hover:bg-[#e8f6fb] ${item.danger ? "text-[#d9363e]" : "text-[#333]"}`}
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </a>
              ) : (
                <button
                  key={item.label}
                  type="button"
                  disabled={item.disabled}
                  className={`block w-full px-3 py-[6px] text-left text-[13px] hover:bg-[#e8f6fb] disabled:text-[#aaa] ${item.danger ? "text-[#d9363e]" : "text-[#333]"}`}
                  onClick={() => {
                    setOpen(false);
                    item.onClick?.();
                  }}
                >
                  {item.label}
                </button>
              )}
              </span>
            )}
          </div>
          {footer ? (
            <button
              type="button"
              className="border-t border-[#e0e0e0] bg-[#ececec] px-3 py-2 text-left text-[13px] text-[#666] hover:bg-[#e2e2e2]"
              onClick={() => {
                setOpen(false);
                onFooter?.();
              }}
            >
              {footer}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function useComposer() {
  const chrome = useChrome();
  return {
    email(to: string, onDone: (sent: boolean, value: MailDraft) => boolean | Promise<boolean | void> | void) {
      chrome.openModal(
        <EmailComposer
          to={to}
          onClose={chrome.closeModal}
          onSend={async (value) => {
            const ok = await onDone(true, value);
            if (ok !== false) chrome.closeModal();
          }}
          onDraft={(value) => {
            onDone(false, value);
            chrome.closeModal();
          }}
        />,
      );
    },
    text(to: string, onDone: (value: { to: string; body: string }) => boolean | Promise<boolean | void> | void, leadName = "", invalid = false) {
      chrome.openModal(
        <TextComposer
          to={to}
          leadName={leadName}
          invalid={invalid}
          onClose={chrome.closeModal}
          onSend={async (value) => {
            const ok = await onDone(value);
            if (ok !== false) chrome.closeModal();
          }}
        />,
      );
    },
  };
}

export function EmptyArt({ title, body }: { title: string; body: string }) {
  return (
    <div className="px-6 py-16 text-center">
      <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full bg-[#d7eef5] text-2xl">✓</div>
      <p className="text-[15px] font-semibold text-[#2a9bb8]">{title}</p>
      <p className="mt-1 text-[13px] text-[#777]">{body}</p>
    </div>
  );
}

export function PageCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`bg-white ${className}`}>{children}</div>;
}
