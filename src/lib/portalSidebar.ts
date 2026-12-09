export const PORTAL_SIDEBAR_PREFERENCE = "ggba-portal-sidebar";

export const portalSidebarInit = `try {
  if (localStorage.getItem(${JSON.stringify(PORTAL_SIDEBAR_PREFERENCE)}) === "collapsed") {
    document.documentElement.dataset.portalSidebar = "collapsed";
  }
} catch {}`;
