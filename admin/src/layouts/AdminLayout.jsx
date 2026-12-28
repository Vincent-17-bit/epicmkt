import { useFocusTrap } from "../hooks/useFocusTrap.js";
import { LogoMark } from "@epicmkt/ui";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Fragment, Suspense, useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faAnglesLeft, faAnglesRight, faEllipsis, faRightFromBracket, faUser, faXmark } from "@fortawesome/free-solid-svg-icons";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/index.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { useAdminCounts, useLiveRefresh } from "../hooks/useAdminCounts.js";
import { badgeText, navBadges } from "../lib/counts.js";
import { initialsOf } from "../lib/initials.js";
import { buildCrumbs, isItemActive } from "../lib/breadcrumbs.js";
import PageBoundary from "../components/PageBoundary.jsx";
import MessagingModeBanner from "../components/MessagingModeBanner.jsx";
import SystemStatusCard from "../components/SystemStatusCard.jsx";
import GlobalSearch from "../components/GlobalSearch.jsx";
import { usePermissions } from "../hooks/usePermissions.js";
import useSidebar from "../hooks/useSidebar.js";
import useTableLabels from "../hooks/useTableLabels.js";
import NotificationBell from "../components/NotificationBell.jsx";
import CurrencyChip, { ConvertedNote } from "../components/CurrencyChip.jsx";
import { refreshRate, useAdminView } from "../lib/displayCurrency.js";
import ThemeToggle from "../theme/ThemeToggle.jsx";
import { navGroups, sectionsFor, tabSections } from "./navConfig.js";
import "../styles/shell.css";   // everything the signed-in screens need; the sign-in page does not download it

export default function AdminLayout() {
  const { can } = usePermissions();
  const { admin, demo, signOut } = useAuth();
  const { pathname } = useLocation();
  const { title: pageTitle, crumbs } = buildCrumbs(pathname, navGroups);
  const counts = useAdminCounts();
  const unreadMessages = useQuery({ queryKey: ["admin-unread-messages"], queryFn: () => api.getUnreadMessages(), refetchInterval: 60_000, retry: false });
  const badges = { ...navBadges(counts.data), "/admin/messages": unreadMessages.data || 0 };
  useLiveRefresh();
  const displayName = admin?.displayName || admin?.email || "Admin";
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef(null);
  const moreButtonRef = useRef(null);
  // The More sheet is a dialog: focus moves into it, Tab stays in it, Escape closes it and focus returns to the button.
  useFocusTrap(moreRef, moreOpen, { onEscape: () => setMoreOpen(false), returnTo: moreButtonRef });
  const { collapsed, toggle: toggleSidebar } = useSidebar();
  const [tip, setTip] = useState(null);
  const contentRef = useRef(null);
  const mainRef = useRef(null);
  // Switching currency redraws the page, which clears anything typed and not saved. Remember that something was typed on this page.
  const view = useAdminView();
  const typed = useRef(false);
  useEffect(() => {
    typed.current = false;
  }, [pathname]);
  useEffect(() => {
    refreshRate();
  }, []);
  const confirmLeave = () => {
    if (!typed.current) return true;
    const ok = window.confirm("You have typed something on this page that is not saved. Switching currency redraws the page and clears it. Switch anyway?");
    if (ok) typed.current = false;
    return ok;
  };
  useTableLabels(contentRef);
  // Each page starts at its top. On phones the whole column scrolls; on wider screens only the content does.
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [pathname]);
  useEffect(() => setMoreOpen(false), [pathname]);
  useEffect(() => setTip(null), [pathname, collapsed]);
  useEffect(() => {
    document.title = `${pageTitle} · EpicMKT Admin`;
  }, [pageTitle]);
  useEffect(() => {
    if (!moreOpen) return undefined;
    const onKey = (event) => event.key === "Escape" && setMoreOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moreOpen]);
  useEffect(() => {
    if (!tip) return undefined;
    const onKey = (event) => event.key === "Escape" && setTip(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tip]);

  // Only what the role can open, with the badge counts of each page's views added up.
  const sum = (items) => items.reduce((total, item) => total + (badges[item.to] || 0), 0);
  const hints = (items) => items.filter((item) => badges[item.to]).map((item) => item.hint).filter(Boolean).join(", ");
  const sections = sectionsFor(can).map((section) => {
    const pages = section.pages.map((page) => ({
      ...page,
      count: sum(page.views),
      hint: hints(page.views),
      active: page.views.some((item) => isItemActive(item, pathname)),
    }));
    const views = pages.flatMap((page) => page.views);
    return { ...section, pages, count: sum(views), hint: hints(views), to: pages[0].to, active: pages.some((page) => page.active) };
  });
  const current = sections.find((section) => section.active);
  const tabItems = sections.filter((section) => tabSections.includes(section.label));
  const currentPage = current?.pages.find((page) => page.active);
  const moreSections = sections.filter((section) => !tabSections.includes(section.label));
  const moreActive = moreSections.some((section) => section.active);
  const moreBadge = moreSections.reduce((sum, section) => sum + section.count, 0);

  // The collapsed rail shows a name tooltip on mouse hover and on keyboard focus only. A tap just navigates, so
  // nothing here depends on hover. Labels stay in the page for screen readers either way.
  const showTip = (event, label) => {
    if (!collapsed) return;
    const box = event.currentTarget.getBoundingClientRect();
    setTip({ label, top: box.top + box.height / 2, left: box.right });
  };
  const showTipOnMouse = (event, label) => {
    if (event.pointerType === "mouse") showTip(event, label);
  };
  const showTipOnKeyboardFocus = (event, label) => {
    let keyboard = false;
    try {
      keyboard = event.currentTarget.matches(":focus-visible");
    } catch {
      keyboard = false;
    }
    if (keyboard) showTip(event, label);
  };
  const hideTip = () => setTip(null);
  const tipHandlers = (label) => ({
    onPointerEnter: (event) => showTipOnMouse(event, label),
    onPointerLeave: hideTip,
    onFocus: (event) => showTipOnKeyboardFocus(event, label),
    onBlur: hideTip,
  });

  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <div className={`admin-app ${collapsed ? "admin-app--collapsed" : ""}`}>
      <a className="skip-link" href="#admin-content">Skip to content</a>

      <header className="admin-header">
        <Link to="/admin" className="admin-brand" aria-label="EpicMKT Admin, home">
          <LogoMark size={28} />
          <span className="admin-brand__name"><strong>EpicMKT</strong> Admin</span>
        </Link>
        <div className="admin-header__right">
          <GlobalSearch />
          <CurrencyChip confirmLeave={confirmLeave} />
          <NotificationBell />
          <ThemeToggle />
          <Link
            to="/admin/account"
            className="admin-avatar"
            aria-label={`${initialsOf(displayName)}, account of ${displayName}`}
            title={admin?.role ? `${displayName} (${admin.role}): account and password` : displayName}
          >
            {initialsOf(displayName)}
          </Link>
          {demo ? null : (
            <button type="button" className="admin-theme-toggle admin-wide-only" onClick={signOut}>
              Sign out
            </button>
          )}
        </div>
      </header>

      <div className="admin-body">
        <div className="admin-rail">
          <aside id="admin-sidebar" className="admin-sidebar">
            <nav className="admin-sidebar__nav" aria-label="Admin navigation">
              <div className="admin-nav-group">
                {sections.map((section) => {
                  const text = badgeText(section.count);
                  return (
                    <Link
                      key={section.label}
                      to={section.to}
                      className={`admin-nav-item ${section.active ? "is-active" : ""}`}
                      aria-current={section.active ? (section.pages.length > 1 ? "true" : "page") : undefined}
                      {...tipHandlers(section.label)}
                    >
                      <span className="admin-nav-item__icon"><FontAwesomeIcon icon={section.icon} fixedWidth /></span>
                      <span className="admin-nav-item__label">{section.label}</span>
                      {text ? (
                        <span className="admin-nav-item__badge">
                          {text}
                          <span className="sr-only"> {section.hint}</span>
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </nav>

            <div className="admin-sidebar__footer">
              <button
                type="button"
                className="admin-sidebar-toggle"
                aria-expanded={!collapsed}
                aria-controls="admin-sidebar"
                onClick={toggleSidebar}
                {...tipHandlers(toggleLabel)}
              >
                <span className="admin-nav-item__icon"><FontAwesomeIcon icon={collapsed ? faAnglesRight : faAnglesLeft} fixedWidth /></span>
                <span className="admin-sidebar-toggle__label">{toggleLabel}</span>
              </button>
              <SystemStatusCard />
            </div>
          </aside>
        </div>

      {tip ? <div className="admin-tooltip" role="presentation" style={{ "--tip-top": `${tip.top}px`, "--tip-left": `${tip.left}px` }}>{tip.label}</div> : null}

        <div className="admin-main" ref={mainRef}>
          <div className="admin-pagehead">
            <div className="admin-crumbs">
              {crumbs.length > 1 ? (
                <nav className="admin-breadcrumbs" aria-label="Breadcrumb">
                  <ol>
                    {crumbs.map((crumb, index) => {
                      const last = index === crumbs.length - 1;
                      return (
                        <li key={`${crumb.label}-${index}`}>
                          {crumb.to && !last ? <Link to={crumb.to}>{crumb.label}</Link> : <span aria-current={last ? "page" : undefined}>{crumb.label}</span>}
                        </li>
                      );
                    })}
                  </ol>
                </nav>
              ) : null}
              <h1 className="admin-page-title">{pageTitle}</h1>
            </div>
          </div>

          {current && current.pages.length > 1 ? (
            <nav className="admin-subnav" aria-label={`${current.label} pages`}>
              {current.pages.map((page) => {
                const text = badgeText(page.count);
                return (
                  <Link key={page.label} to={page.to} className={`admin-subnav__link ${page.active ? "is-active" : ""}`} aria-current={page.active ? "page" : undefined}>
                    {page.label}
                    {text ? <span className="admin-subnav__count">{text}<span className="sr-only"> {page.hint}</span></span> : null}
                  </Link>
                );
              })}
            </nav>
          ) : null}

          {currentPage && currentPage.views.length > 1 ? (
            <nav className="admin-views" aria-label={`${currentPage.label} views`}>
              {currentPage.views.map((item) => {
                const text = badgeText(badges[item.to]);
                return (
                  <NavLink key={item.to} to={item.to} className={({ isActive }) => `admin-views__link ${isActive ? "is-active" : ""}`}>
                    {item.label}
                    {text ? <span className="admin-subnav__count">{text}<span className="sr-only"> {item.hint}</span></span> : null}
                  </NavLink>
                );
              })}
            </nav>
          ) : null}

          <main className="admin-content" id="admin-content" tabIndex={-1} ref={contentRef} onInputCapture={() => { typed.current = true; }}>
            <ConvertedNote />
            <MessagingModeBanner />
            <Fragment key={view}><PageBoundary key={pathname}><Suspense fallback={<p className="muted page-loading" role="status">Loading…</p>}><Outlet /></Suspense></PageBoundary></Fragment>
          </main>
        </div>
      </div>

      {moreOpen ? <button type="button" className="admin-backdrop" aria-label="Close menu" tabIndex={-1} onClick={() => setMoreOpen(false)} /> : null}

      {moreOpen ? (
        <div className="admin-more" id="admin-more-menu" ref={moreRef} role="dialog" aria-modal="true" aria-label="More">
          <div className="admin-more__head">
            <p className="admin-more__heading">All pages</p>
            <button type="button" className="admin-more__close" aria-label="Close" onClick={() => setMoreOpen(false)}>
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </div>
          <div className="admin-more__body">
            {moreSections.map((section) => (
              <div key={section.label} className="admin-more__section">
                <p className="admin-more__title">{section.label}</p>
                <div className="admin-more__grid">
                  {section.pages.map((page) => {
                    const text = badgeText(page.count);
                    return (
                      <Link key={page.label} to={page.to} className={`admin-more__item ${page.active ? "is-active" : ""}`} aria-current={page.active ? "page" : undefined}>
                        <span className="admin-more__icon" aria-hidden="true">
                          <FontAwesomeIcon icon={page.tileIcon} />
                        </span>
                        <span>{page.label}</span>
                        {text ? <b className="admin-more__badge" aria-hidden="true">{text}</b> : null}
                        {text ? <span className="sr-only">{text} {page.hint}</span> : null}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="admin-more__foot">
            <ThemeToggle variant="menu" />
            <Link to="/admin/account" className="admin-more__item">
              <FontAwesomeIcon icon={faUser} fixedWidth />
              <span>Account</span>
            </Link>
            {demo ? null : (
              <button type="button" className="admin-more__item" onClick={signOut}>
                <FontAwesomeIcon icon={faRightFromBracket} fixedWidth />
                <span>Sign out</span>
              </button>
            )}
          </div>
        </div>
      ) : null}

      <nav className="admin-tabbar" aria-label="Main">
        {tabItems.map((section) => {
          const text = badgeText(section.count);
          return (
            <Link key={section.label} to={section.to} className={`admin-tab ${section.active ? "is-active" : ""}`} aria-current={section.active ? "true" : undefined}>
              <span className="admin-tab__icon">
                <FontAwesomeIcon icon={section.icon} fixedWidth />
                {text ? <b className="admin-tab__badge">{text}</b> : null}
              </span>
              <span className="admin-tab__label">{section.label}</span>
            </Link>
          );
        })}
        {moreSections.length ? (
          <button type="button" className={`admin-tab ${moreActive || moreOpen ? "is-active" : ""}`} ref={moreButtonRef} aria-expanded={moreOpen} aria-haspopup="dialog" aria-controls={moreOpen ? "admin-more-menu" : undefined} onClick={() => setMoreOpen((value) => !value)}>
            <span className="admin-tab__icon">
              <FontAwesomeIcon icon={faEllipsis} fixedWidth />
              {moreBadge ? <b className="admin-tab__badge">{badgeText(moreBadge)}</b> : null}
            </span>
            <span className="admin-tab__label">More</span>
          </button>
        ) : null}
      </nav>
    </div>
  );
}
