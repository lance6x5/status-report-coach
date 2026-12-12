import { Isobars } from './Forecast.jsx';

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
      <Isobars className="band-isobars" />
      <div className="band-inner">
        <a className="brand" href="#/" aria-label="Statuscraft home">
          <img src={`${import.meta.env.BASE_URL}mark.svg`} alt="" width="40" height="40" />
          <span className="brand-text">
            <span className="brand-name">Statuscraft</span>
            <span className="brand-tagline">Rough notes in. Clear status out.</span>
          </span>
        </a>
        <nav aria-label="Main" className="main-nav">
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
      </div>
    </header>
  );
}
