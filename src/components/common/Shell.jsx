export function Shell({ tabs, tab, setTab, children }) {
  return (
    <div className="dashboard-layout">
      <aside className="dashboard-sidebar">
        <p className="dashboard-sidebar__label">Workspace</p>
        <nav className="dashboard-sidebar__nav" aria-label="Sections">
          {tabs.map(([key, label]) => (
            <button key={key} aria-current={tab === key} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </nav>
      </aside>
      <main className="dashboard-content">{children}</main>
    </div>
  );
}