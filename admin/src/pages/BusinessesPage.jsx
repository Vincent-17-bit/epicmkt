import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { faFileArrowDown, faFilter, faStore, faTrashCan } from "@fortawesome/free-solid-svg-icons";
import { api } from "../api/index.js";
import Button from "../components/Button.jsx";
import DataTable from "../components/DataTable/index.js";
import Tabs from "../components/Tabs.jsx";
import { useToast } from "../components/Toast.jsx";
import { exportThroughServer } from "../lib/serverExport.js";
import EmptyState from "../components/EmptyState.jsx";
import { usePermissions } from "../hooks/usePermissions.js";
import ReportDialog from "./businesses/ReportDialog.jsx";
import BulkBar from "./businesses/BulkBar.jsx";
import Filters from "./businesses/Filters.jsx";
import { columns } from "./businesses/columns.jsx";
import { TABS, countFilters, emptyFilters } from "./businesses/filters.js";
import "./businesses/businesses.css";

const DEFAULT_SORT = { key: "paidUntil", dir: "asc" };
const ID_PREFIX = "businesses";

export default function BusinessesPage() {
  const toast = useToast();
  const { can } = usePermissions();
  const [reportFor, setReportFor] = useState(null); // how to fetch what the table shows, while the window is open
  const [params] = useSearchParams();
  const initialSearch = params.get("q") ?? "";
  const [tab, setTab] = useState("all");
  const [filters, setFilters] = useState(emptyFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const extra = useMemo(() => ({ tab, filters }), [tab, filters]);
  const activeFilters = countFilters(filters);

  const options = useQuery({
    queryKey: ["business-options"],
    queryFn: () => api.getBusinessFilterOptions(),
    staleTime: Infinity,
  });

  const counts = useQuery({
    queryKey: ["business-table", "counts", filters],
    queryFn: () => api.getBusinessTabCounts({ extra: { filters } }),
    placeholderData: (previous) => previous,
  });

  const narrowed = tab !== "all" || activeFilters > 0;
  const showAll = () => {
    setTab("all");
    setFilters(emptyFilters);
  };

  const applyExtra = (state) => {
    setTab(state?.tab ?? "all");
    // Only known filters: a view saved earlier may carry one that no longer has a control.
    setFilters(Object.fromEntries(Object.entries(emptyFilters).map(([key, empty]) => [key, state?.filters?.[key] ?? empty])));
  };

  return (
    <div className="page-shell">
      <Tabs tabs={TABS} value={tab} onChange={setTab} counts={counts.data} label="Business status" idPrefix={ID_PREFIX} />

      <div id={`${ID_PREFIX}-panel`} role="tabpanel" aria-labelledby={`${ID_PREFIX}-tab-${tab}`}>
        <DataTable
          columns={columns}
          queryKey={["business-table", "rows"]}
          storageKey="businesses"
          layoutVersion={2}
          fetchPage={api.listBusinesses}
          fetchAll={api.listAllBusinesses}
          defaultSort={DEFAULT_SORT}
          extra={extra}
          onExtraChange={applyExtra}
          exportName="businesses"
          exportAction={(all) => exportThroughServer({ dataset: "businesses", ids: all.map((row) => row.id), toast })}
          searchPlaceholder="Search name, phone, seller ID, slug, owner"
          initialSearch={initialSearch}
          what="businesses"
          emptyState={
            tab === "deleted" ? (
              <EmptyState icon={faTrashCan} title="The recycle bin is empty">Businesses you delete wait here before they are removed for good.</EmptyState>
            ) : narrowed ? (
              <EmptyState icon={faStore} title="No businesses match" action={{ label: "Show all businesses", onClick: showAll }}>
                Nothing fits this tab, these filters and your search.
              </EmptyState>
            ) : (
              <EmptyState icon={faStore} title="No businesses match" action={{ label: "Review applications", to: "/admin/applications" }}>
                A business appears here once its application is approved and paid, or when your search matches one.
              </EmptyState>
            )
          }
          selectable
          csv={false}
          toolbarPanel={filtersOpen && options.data ? <Filters value={filters} onChange={setFilters} options={options.data} /> : null}
          toolbar={(fetchShown) => (
            <>
              <Button size="sm" icon={faFilter} aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)}>
                {activeFilters ? `Filters (${activeFilters})` : "Filters"}
              </Button>
              {can("businesses.export") ? (
                <Button size="sm" icon={faFileArrowDown} onClick={() => setReportFor(() => fetchShown)}>Download</Button>
              ) : null}
            </>
          )}
          renderBulk={({ rows, ids, clear }) =>
            options.data ? <BulkBar rows={rows} ids={ids} clear={clear} tab={tab} options={options.data} /> : null
          }
        />
      </div>
      {reportFor ? <ReportDialog fetchShown={reportFor} filters={filters} filterCount={activeFilters} onClose={() => setReportFor(null)} /> : null}
    </div>
  );
}
