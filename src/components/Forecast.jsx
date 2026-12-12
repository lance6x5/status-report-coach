/**
 * The forecast vocabulary: project health as weather, always with words.
 * Green = Sunny (on track), Amber = Cloudy (at risk), Red = Storm (blocked).
 * The stored and exported status stays Green / Amber / Red.
 */
import { relativeDay } from '../lib/outlook.js';

export const FORECAST = {
  Green: { sky: 'Sunny', word: 'On track', cls: 'sunny' },
  Amber: { sky: 'Cloudy', word: 'At risk', cls: 'cloudy' },
  Red: { sky: 'Storm', word: 'Blocked', cls: 'storm' },
};

const RAYS = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4;
  const p = (r) => `${(24 + r * Math.cos(a)).toFixed(2)} ${(24 + r * Math.sin(a)).toFixed(2)}`;
  return `M${p(14)}L${p(19.5)}`;
}).join('');
const SMALL_RAYS = [200, 245, 290, 155, 335].map((deg) => {
  const a = (deg * Math.PI) / 180;
  const p = (r) => `${(18 + r * Math.cos(a)).toFixed(2)} ${(18 + r * Math.sin(a)).toFixed(2)}`;
  return `M${p(9.5)}L${p(13)}`;
}).join('');
const CLOUD = 'M15 38H35A7 7 0 0 0 36 24.1A10 10 0 0 0 17 22.5A7.75 7.75 0 0 0 15 38Z';

/** The weather symbol for a status ('' draws an empty "no reading" dial). */
export function WeatherSymbol({ status, size = 28, className = '' }) {
  const f = FORECAST[status];
  return (
    <svg className={`wx ${f ? f.cls : 'none'} ${className}`} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {status === 'Green' && (
        <g className="wx-sun">
          <path className="wx-rays" d={RAYS} />
          <circle className="wx-disc" cx="24" cy="24" r="9.5" />
        </g>
      )}
      {status === 'Amber' && (
        <>
          <g className="wx-sun">
            <path className="wx-rays" d={SMALL_RAYS} />
            <circle className="wx-disc" cx="18" cy="18" r="7" />
          </g>
          <path className="wx-cloud" d={CLOUD} />
        </>
      )}
      {status === 'Red' && (
        <>
          <path className="wx-cloud" d={CLOUD} transform="translate(0 -7)" />
          <path className="wx-bolt" d="M25.5 29L19 39.5h5l-2.5 7.5 8.5-11h-5l3-7z" />
        </>
      )}
      {!f && <circle className="wx-empty" cx="24" cy="24" r="13" />}
    </svg>
  );
}

/** Compact status: symbol + "Green · On track". */
export function ForecastBadge({ status, label }) {
  const f = FORECAST[status];
  return (
    <span className={`forecast-badge ${f ? f.cls : 'none'}`}>
      <WeatherSymbol status={status} size={20} />
      <span>{f ? `${status} · ${f.word}` : label || 'Not set'}</span>
    </span>
  );
}

/** Isobar contour lines: the background motif. Decorative only. */
function contour(cx, cy, r, k, squash = 0.62) {
  const pts = [];
  for (let i = 0; i <= 72; i++) {
    const t = (i / 72) * Math.PI * 2;
    const rr = r * (1 + 0.07 * Math.sin(3 * t + k) + 0.045 * Math.cos(2 * t - k));
    pts.push(`${(cx + rr * Math.cos(t)).toFixed(1)} ${(cy + rr * squash * Math.sin(t)).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}
const HIGH = [70, 130, 195, 265, 340, 420].map((r, i) => contour(930, 120, r, i * 0.35));
const LOW = [55, 115, 180, 250].map((r, i) => contour(170, 360, r, 1.2 + i * 0.4, 0.7));

export function Isobars({ className = '', labels = false }) {
  return (
    <svg className={`isobars ${className}`} viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {HIGH.concat(LOW).map((d, i) => (
        <path key={i} d={d} />
      ))}
      {labels && (
        <>
          <text x="930" y="132" textAnchor="middle">H</text>
          <text x="170" y="372" textAnchor="middle">L</text>
        </>
      )}
    </svg>
  );
}

const DAY = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const DATE = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

/** The five-day outlook: the next dated milestones found in the report. */
export function OutlookStrip({ items, id }) {
  return (
    <section className="outlook" aria-labelledby={id}>
      <div className="outlook-head">
        <h3 id={id}>Outlook</h3>
        <p className="small muted">{items.length ? 'Upcoming dates found in this report' : 'No upcoming dates yet'}</p>
      </div>
      {items.length ? (
        <ol className="outlook-days">
          {items.map((it) => (
            <li key={`${it.iso}-${it.label}`} className={`outlook-day ${FORECAST[it.forecast].cls}`}>
              <p className="od-when">
                <span className="od-day">{DAY.format(it.date)}</span>
                <span className="od-date">
                  <time dateTime={it.iso}>{DATE.format(it.date)}</time>
                </span>
              </p>
              <WeatherSymbol status={it.forecast} size={36} />
              <p className="od-sky">
                {FORECAST[it.forecast].sky}
                <span className="visually-hidden">: {FORECAST[it.forecast].word}</span>
              </p>
              <p className="od-label">{it.label}</p>
              <p className="od-rel small">{relativeDay(it.daysAway)}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="small muted outlook-empty">
          Put dates in your bullets, such as “Dry run on Dec 14” or “Decision needed by Friday”, and the next five appear here.
        </p>
      )}
    </section>
  );
}
