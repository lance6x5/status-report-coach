const NAV = [
  ['/', 'Write'],
  ['/reports', 'Saved reports'],
  ['/templates', 'Templates'],
  ['/settings', 'AI settings'],
  ['/data', 'Your data'],
  ['/about', 'About'],
];

export default function Header({ route }) {
  return (
    <header className="app-header">
      <a className="brand" href="#/" aria-label="Statuscraft home">
        <img src={`${import.meta.env.BASE_URL}mark.svg`} alt="" width="36" height="36" />
        <span className="brand-text">
          <span className="brand-name">
            Status<span className="brand-craft">craft</span>
          </span>
          <span className="brand-tagline">Rough notes in. Clear status out.</span>
        </span>
      </a>
      <nav aria-label="Main">
        <ul className="nav">
          {NAV.map(([path, label]) => (
            <li key={path}>
              <a href={`#${path}`} aria-current={route === path || (path === '/' && !NAV.some(([p]) => p === route)) ? 'page' : undefined}>
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
