import Dropdown from "./Dropdown.jsx";
import { badgeText } from "../lib/counts.js";

/** Phones: one dropdown of every screen in this section, in place of the two rows of page links. */
export default function PageSwitcher({ section, pathname, badges, onPick }) {
  const groups = section.pages.map((page) => ({
    label: page.label,
    options: page.views.map((item) => ({ value: item.to, label: item.label, count: badges[item.to] ? badgeText(badges[item.to]) : undefined }))
  }));
  const here = groups.flatMap((group) => group.options).find((option) => option.value === pathname);
  return (
    <Dropdown className="admin-switcher" label={here ? `Go to: ${here.label}` : "Go to"} groups={groups} value={here?.value} onChange={onPick}>
      <span className="dropdown__value">
        <span>{here?.label ?? "Go to…"}</span>
        {here?.count === undefined ? null : <span className="dropdown__count">{here.count}</span>}
      </span>
    </Dropdown>
  );
}
