import type { Metadata } from "next";
import { AgentProfile } from "@/components/agent-profile";
import { CamelotPageHeader } from "@/components/camelot-page-header";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Contact Casey Archibald at Archibald Real Estate Group — Greater Vancouver Area Home Search.",
};

export default function ContactPage() {
  return (
    <div className="bg-white">
      <CamelotPageHeader />
      <section className="mx-auto max-w-[720px] px-4 py-10">
        <h1 className="text-3xl text-[#222]">Contact</h1>
        <p className="mt-3 text-[15px] text-[#444]">Call (604) 363-7858 or send a message.</p>
        <p className="mt-2 text-[14px] text-[#666]">300 - 1195 W Broadway, Vancouver, BC V6H 3X5</p>
      </section>
      <section className="mx-auto max-w-[720px] px-4 pb-10">
        <AgentProfile heading="Send a message" showInquiry showBio={false} contactOnly />
      </section>
    </div>
  );
}
