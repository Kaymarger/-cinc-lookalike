"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EmailField } from "@/components/email-field";
import { useDemoAuth } from "@/lib/demo-auth";
import { useLeads } from "@/lib/leads";

type Mode = "signup" | "login";

type Ctx = {
  openSignup: (reason?: "photos") => void;
  openLogin: () => void;
};

const AuthModalContext = createContext<Ctx | null>(null);

export function useAuthModal() {
  const ctx = useContext(AuthModalContext);
  if (!ctx) throw new Error("useAuthModal must be used within AuthModalProvider");
  return ctx;
}

export function AuthModalProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [signupReason, setSignupReason] = useState<"photos" | "account">("account");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("login") !== "1") return;
    setMode("login");
    params.delete("login");
    const next = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${next ? `?${next}` : ""}`);
  }, []);
  useEffect(() => {
    if (!mode) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  return (
    <AuthModalContext.Provider
      value={{
        openSignup: (reason) => {
          setSignupReason(reason === "photos" ? "photos" : "account");
          setMode("signup");
        },
        openLogin: () => setMode("login"),
      }}
    >
      {children}
      {mode && <AuthDialog mode={mode} signupReason={signupReason} onMode={setMode} onClose={() => setMode(null)} />}
    </AuthModalContext.Provider>
  );
}

function Field({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const className = "mb-3 h-11 w-full border border-[#dbe3e8] px-3 text-sm text-[#1f2930] outline-none focus:border-[#1976d2]";
  if (props.type === "email") {
    return <EmailField aria-label={label} placeholder={label} className={className} {...props} />;
  }
  return (
    <input
      aria-label={label}
      placeholder={label}
      className={className}
      {...props}
    />
  );
}

function AuthDialog({
  mode,
  signupReason,
  onMode,
  onClose,
}: {
  mode: Mode;
  signupReason: "photos" | "account";
  onMode: (mode: Mode) => void;
  onClose: () => void;
}) {
  const { signUp, signIn } = useDemoAuth();
  const { capture, leads } = useLeads();
  const router = useRouter();
  const [error, setError] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [confirmed, setConfirmed] = useState("");

  async function onSignup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name") || "").trim();
    const email = String(data.get("email") || "").trim();
    const phone = String(data.get("phone") || "").trim();
    if (!name || !email || !phone) {
      setError("Name, email, and phone are required.");
      return;
    }
    if (data.get("consent") !== "on") {
      setError("Please agree to be contacted. That consent is required.");
      return;
    }
    if (leads.some((lead) => lead.email.trim().toLowerCase() === email.toLowerCase())) {
      onMode("login");
      setError("Welcome back. Sign in with the phone you used as your password. We kept this email on the existing lead.");
      return;
    }
    const here = `${window.location.pathname}${window.location.search}`;
    const device = window.matchMedia("(max-width: 800px)").matches ? "mobile" : "desktop";
    signUp(name, email, phone);
    setConfirmed(name);
    void capture({
      name,
      email,
      phone,
      smsOptIn: true,
      source: "registration",
      intent: "buyer",
      consent: true,
      notes: `Free Access signup from ${here}. CASL consent captured at registration.`,
      attribution: {
        landingPath: here,
        device,
        timeframe: String(data.get("timeframe") || ""),
        firstTimeBuyer: data.get("firstTime") === "on",
        preApproved: data.get("preApproved") === "on",
      },
    }).then((result) => {
      if (!result.existing) return;
      setConfirmed("");
      onMode("login");
      setError("Welcome back. Sign in instead of starting a second lead.");
    });
  }

  function browseBack() {
    const path = `${window.location.pathname}${window.location.search}`;
    const stay = path.startsWith("/homedetails") || path.startsWith("/search") || path.startsWith("/featured") || path.startsWith("/open-houses");
    onClose();
    if (!stay) router.push("/search");
  }

  async function onLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email") || "").trim();
    const code = String(data.get("code") || "").trim();
    const response = await fetch("/api/account/login-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(codeSent ? { email, code } : { email }),
    });
    const payload = (await response.json().catch(() => null)) as { ok?: boolean; verified?: boolean; message?: string } | null;
    if (!response.ok || !payload?.ok) {
      setError(payload?.message || "We could not sign you in.");
      return;
    }
    if (!payload.verified) {
      setCodeSent(true);
      return;
    }
    signIn(email);
    const known = leads.find((lead) => lead.email.toLowerCase() === email.toLowerCase());
    setConfirmed(known?.name || email.split("@")[0]);
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/45 px-4 py-10">
      <button
        type="button"
        className="absolute inset-0"
        aria-label="Close sign in"
        onClick={onClose}
      />
      <div role="dialog" aria-modal="true" aria-label={mode === "login" ? "Log In" : "Free Access"} className="relative z-[1] w-full max-w-[460px] bg-white px-6 py-7 shadow-xl sm:px-8">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-2 right-2 inline-flex h-10 w-10 items-center justify-center text-2xl leading-none text-[#7b97aa]"
          aria-label="Close"
        >
          ×
        </button>
        {confirmed ? (
          <div className="py-4 text-center">
            <p className="text-xs font-bold tracking-[1px] text-[#1976d2] uppercase">
              You&apos;re in
            </p>
            <h2 className="mt-2 font-[family-name:var(--font-display)] text-[28px] font-normal text-[#1f2930]">
              Welcome, {confirmed}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#354652]">
              You can browse full listing details and save homes. An agent will follow up using the contact details you entered.
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <button
                type="button"
                className="h-10 bg-[#1976d2] text-sm font-bold tracking-wide text-white uppercase hover:bg-[#145ca4]"
                onClick={browseBack}
              >
                Browse homes
              </button>
              <button
                type="button"
                className="h-10 border border-[#1976d2] text-sm font-bold tracking-wide text-[#1976d2] uppercase"
                onClick={() => {
                  onClose();
                  router.push("/dashboard");
                }}
              >
                Go to dashboard
              </button>
            </div>
          </div>
        ) : mode === "signup" ? (
          <>
            <h2 className="text-center font-[family-name:var(--font-display)] text-[28px] font-normal text-[#1f2930]">
              Free Access
            </h2>
            <p className="mt-2 text-center text-[13px] text-[#354652]">
              Save your homes and pick them up on your next visit.
            </p>
            <form onSubmit={onSignup} className="mt-5">
              <Field label="Full Name" name="name" required />
              <Field label="Email" name="email" type="email" required />
              <Field
                label="Phone"
                name="phone"
                type="tel"
                required
              />
              <label className="mb-2 block text-left text-[12px] text-[#354652]">
                Timeframe
                <select name="timeframe" className="mt-1 h-10 w-full border border-[#dbe3e8] px-2 text-sm">
                  <option value="">Not sure yet</option>
                  <option>0-3 months</option>
                  <option>3-6 months</option>
                  <option>6-12 months</option>
                  <option>12+ months</option>
                </select>
              </label>
              <label className="mb-2 flex items-center gap-2 text-left text-[12px] text-[#354652]"><input name="firstTime" type="checkbox" /> First-time home buyer</label>
              <label className="mb-3 flex items-center gap-2 text-left text-[12px] text-[#354652]"><input name="preApproved" type="checkbox" /> Mortgage pre-approved</label>
              {error && <p className="mb-2 text-center text-sm text-red-600" role="alert">{error}</p>}
              <label className="mb-3 flex items-start gap-2 text-left text-[11px] leading-snug text-[#354652]">
                <input name="consent" type="checkbox" required className="mt-0.5" />
                <span>
                  I agree that Archibald Real Estate Group may contact me by phone, email, or text about homes. Consent is not a condition of any purchase. Reply STOP to opt out of texts. See the{" "}
                  <Link href="/privacy" className="underline" onClick={onClose}>Privacy Policy</Link>.
                </span>
              </label>
              <p className="text-center">
                <button
                  type="submit"
                  className="text-2xl text-[#09c] hover:underline"
                >
                  {signupReason === "photos" ? "Continue to Photos >" : "Create my account >"}
                </button>
              </p>
              <p className="mt-3 text-center text-sm italic underline">
                <button type="button" onClick={() => onMode("login")}>
                  Already have an account?
                </button>
              </p>
              <p className="mt-4 text-center text-[10px] leading-snug text-[#354652]">
                By clicking &quot;{signupReason === "photos" ? "Continue To Photos" : "Create my account"}&quot;, you agree to the{" "}
                <Link href="/terms" className="font-bold underline" onClick={onClose}>
                  Terms of Use
                </Link>{" "}
                and{" "}
                <Link href="/privacy" className="font-bold underline" onClick={onClose}>
                  Privacy Policy
                </Link>
                . You can withdraw consent at any time.
              </p>
            </form>
          </>
        ) : (
          <>
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-normal text-[#1f2930]">
              Log In
            </h2>
            <form onSubmit={onLogin} className="mt-4">
              <label className="mb-1 block text-sm text-[#354652]" htmlFor="signin-email">
                Email
              </label>
              <Field label="Email" id="signin-email" name="email" type="email" required />
              {codeSent ? (
                <Field label="6-digit code" id="signin-code" name="code" required />
              ) : null}
              {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
              <button
                type="submit"
                className="h-10 w-full bg-[#1976d2] text-sm font-bold tracking-wide text-white uppercase hover:bg-[#145ca4]"
              >
                {codeSent ? "Sign in" : "Email me a code"}
              </button>
            </form>
            <p className="mt-4 text-sm text-[#1976d2]">
              <Link href="/account/forgotpassword" onClick={onClose} className="hover:underline">
                Forgot your password?
              </Link>
              <span className="text-[#354652]">
                {" "}
                · No account?{" "}
                <button type="button" className="underline" onClick={() => onMode("signup")}>
                  Sign Up!
                </button>
              </span>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
