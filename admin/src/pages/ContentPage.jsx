import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/index.js";
import LoadError from "../components/LoadError.jsx";
import Tabs from "../components/Tabs.jsx";
import "./content/content.css";
import LegalTab from "./content/LegalTab.jsx";
import FaqTab from "./content/FaqTab.jsx";
import SupportTab from "./content/SupportTab.jsx";

const TABS = [{ id: "legal", label: "Legal documents" }, { id: "faqs", label: "FAQs" }, { id: "support", label: "Support contacts" }];

// The text the apps show: Terms, Privacy, the FAQ page and the support contacts. The owner edits it here; every save is audited with a reason.
export default function ContentPage() {
  const [tab, setTab] = useState("legal");
  const config = useQuery({ queryKey: ["admin-content-config"], queryFn: () => api.getContentConfig(), retry: false });
  if (config.isError) return <div className="page-shell"><section className="panel"><LoadError what="the content settings" error={config.error} onRetry={config.refetch} /></section></div>;
  if (!config.data) return <div className="page-shell"><section className="panel"><p>Loading…</p></section></div>;
  return (
    <div className="page-shell">
      <section className="panel">
        <div className="panel__header"><h2 className="heading-sm sr-only">Content</h2></div>
        <p className="muted">What you save here is what the public site shows. A language or region with no text falls back to {config.data.defaultLocale}, then to the text built into the site.</p>
        <Tabs tabs={TABS} value={tab} onChange={setTab} label="Content" idPrefix="content" />
        <div id="content-panel" role="tabpanel" aria-labelledby={`content-tab-${tab}`}>
          {tab === "legal" ? <LegalTab config={config.data} /> : tab === "faqs" ? <FaqTab config={config.data} /> : <SupportTab />}
        </div>
      </section>
    </div>
  );
}
