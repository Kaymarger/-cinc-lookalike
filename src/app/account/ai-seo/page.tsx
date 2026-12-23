export default function AiSeoSettingsPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 text-[14px] text-[#333]">
      <h1 className="text-[22px] font-semibold">AI & SEO Settings</h1>
      <p className="mt-3">Manage AI discoverability and SEO settings for your consumer site.</p>
      <label className="mt-4 block">
        Site title
        <input className="mt-1 h-9 w-full border border-[#ccc] px-2" defaultValue="Greater Vancouver Area Home Search" />
      </label>
      <label className="mt-3 block">
        Meta description
        <textarea className="mt-1 h-24 w-full border border-[#ccc] p-2" defaultValue="Search homes for sale across Greater Vancouver." />
      </label>
    </main>
  );
}
