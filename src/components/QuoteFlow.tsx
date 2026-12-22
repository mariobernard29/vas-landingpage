// Solicitud de cotización en tres pasos junto al globo. Se envía al CRM (función "solicitud-web");
// WhatsApp y correo quedan como alternativa, con el mensaje ya redactado.
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import QuoteGlobe from './QuoteGlobe';
import Icon from './Icon';
import { t as dict, type Lang } from '../i18n';
import { legalSlugs } from '../i18n/legal';
import { SITE } from '../config';

type Row = [icao: string, iata: string, name: string, city: string, country: string, lat: number, lng: number, rank: number];
type Airport = { code: string; iata: string; name: string; city: string; country: string; lat: number; lng: number };

const POPULAR = ['SVMI', 'SVMG', 'SVVA', 'SVMC', 'KOPF', 'KMIA', 'LEMD', 'SKBO'];
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function distanceNm(a: Airport, b: Airport) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return Math.round(2 * 3440.065 * Math.asin(Math.sqrt(h)));
}

let loading: Promise<Row[]> | null = null;
const loadAirports = () => (loading ??= fetch('/data/airports.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).catch((e) => { loading = null; throw e; }));

function AirportField({ label, placeholder, value, onChange, lang, empty, required, invalid }: {
  label: string; placeholder: string; value: Airport | null; onChange: (a: Airport | null) => void; lang: Lang; empty: string; required?: string; invalid?: string;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const countries = useMemo(() => new Intl.DisplayNames([lang], { type: 'region' }), [lang]);
  const country = (c: string) => { try { return countries.of(c) ?? c; } catch { return c; } };
  const toAirport = (r: Row): Airport => ({ code: r[0], iata: r[1], name: r[2], city: r[3], country: country(r[4]), lat: r[5], lng: r[6] });

  const list = useMemo(() => {
    const q = plain(text.trim());
    if (!q) return POPULAR.map((c) => rows.find((r) => r[0] === c)).filter(Boolean) as Row[];
    const score = (r: Row) => {
      const city = plain(r[3]);
      if (plain(r[1]) === q || plain(r[0]) === q) return 0;
      if (city.startsWith(q)) return 1 + r[7];
      if (plain(r[0]).startsWith(q)) return 4 + r[7];
      if (city.includes(q) || plain(r[2]).includes(q)) return 6 + r[7];
      if (q.length > 2 && plain(country(r[4])).startsWith(q)) return 9 + r[7];
      return 99;
    };
    return rows.map((r) => [score(r), r] as const).filter(([s]) => s < 99).sort((a, b) => a[0] - b[0]).slice(0, 7).map(([, r]) => r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, rows, countries]);

  useEffect(() => { loadAirports().then(setRows).catch(() => {}); }, []);

  const pick = (r: Row) => { onChange(toAirport(r)); setText(''); setOpen(false); };
  const shown = value ? `${value.city || value.name} (${value.iata || value.code})` : text;

  return (
    <div className="relative">
      <label className="f-label" htmlFor={id}>{label}{required && <span className="req">{required}</span>}</label>
      <input
        id={id} className="field !text-[16px]" role="combobox" aria-expanded={open} aria-controls={`${id}-l`} aria-autocomplete="list"
        aria-activedescendant={open && list[at] ? `${id}-${at}` : undefined} aria-invalid={!!invalid} aria-describedby={invalid ? `${id}-e` : undefined}
        autoComplete="off" spellCheck={false} placeholder={placeholder} value={shown}
        onFocus={(e) => { setOpen(true); setAt(0); e.currentTarget.select(); }}
        onBlur={() => {
          setOpen(false);
          // Quien escribe el código completo y pasa al siguiente campo no tiene que elegirlo de la lista
          const hit = !value && list[0];
          if (hit && [plain(hit[0]), plain(hit[1])].includes(plain(text.trim()))) pick(hit);
        }}
        onChange={(e) => { if (value) onChange(null); setText(e.target.value); setOpen(true); setAt(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt((i) => Math.min(i + 1, list.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(i - 1, 0)); }
          else if (e.key === 'Enter' && open && list[at]) { e.preventDefault(); pick(list[at]); }
          else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {invalid && <p id={`${id}-e`} className="mt-2 text-[13px] text-[#a94438]">{invalid}</p>}
      {open && rows.length > 0 && (
        <ul id={`${id}-l`} role="listbox" aria-label={label} className="absolute inset-x-0 top-full z-20 mt-1 max-h-[336px] overflow-y-auto border border-stone bg-white shadow-[0_18px_40px_rgb(17_20_24/.16)]">
          {list.map((r, i) => (
            <li key={r[0]} id={`${id}-${i}`} role="option" aria-selected={i === at}
              onMouseDown={(e) => { e.preventDefault(); pick(r); }} onMouseEnter={() => setAt(i)}
              className={`flex cursor-pointer items-center gap-4 px-4 py-2.5 ${i === at ? 'bg-paper' : ''}`}>
              <span className="w-11 shrink-0 text-[15px] font-semibold">{r[1] || r[0]}</span>
              <span className="min-w-0"><span className="block truncate text-[14px]">{[r[3], country(r[4])].filter(Boolean).join(', ')}</span><span className="block truncate text-[12.5px] text-steel">{r[2]}</span></span>
            </li>
          ))}
          {!list.length && <li className="px-4 py-3 text-[14px] text-steel">{empty}</li>}
        </ul>
      )}
    </div>
  );
}

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`min-h-11 border px-4 py-2 text-left text-[14px] transition-colors ${on ? 'border-ink bg-ink text-white' : 'border-stone bg-white text-ink hover:border-ink'}`}>{children}</button>
  );
}

export default function QuoteFlow({ lang }: { lang: Lang }) {
  const d = dict(lang);
  const q = d.quote;
  const [step, setStep] = useState(0);
  const [from, setFrom] = useState<Airport | null>(null);
  const [to, setTo] = useState<Airport | null>(null);
  const [noRoute, setNoRoute] = useState(false);
  const [f, setF] = useState({
    roundTrip: false, date: '', time: '', returnDate: '', flexible: false, pax: '', aircraft: '', services: [] as number[],
    name: '', company: '', email: '', phone: '', contactPref: 'whatsapp', message: '', website: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<null | { ok: boolean; code?: string }>(null);
  const panel = useRef<HTMLDivElement>(null);
  const opened = useRef(0);
  const [min, setMin] = useState<string>();
  const set = (k: keyof typeof f, v: unknown) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); };

  useEffect(() => {
    opened.current = Date.now();
    setMin(today());
    // Enlaces del sitio: ?servicio=6 deja marcado ese servicio
    const s = new URLSearchParams(location.search).get('servicio');
    if (s && d.serviceTypes[+s]) setF((x) => ({ ...x, services: [+s] }));
  }, [d]);

  // En el teléfono el globo queda arriba: al completar la ruta se sube para verla
  const routed = !!from && !!to;
  useEffect(() => {
    if (routed && innerWidth < 1024) scrollTo({ top: 0, behavior: 'smooth' });
  }, [routed]);
  const pin = (a: Airport | null) => (a && !noRoute ? { code: a.iata || a.code, lat: a.lat, lng: a.lng } : null);
  const pins = useMemo(() => [pin(from), pin(to)], [from, to, noRoute]); // eslint-disable-line react-hooks/exhaustive-deps

  const dist = from && to ? distanceNm(from, to) : 0;
  const mins = dist ? Math.round((dist / 430 + 0.35) * 12) * 5 : 0; // crucero típico de un jet ejecutivo

  const go = (n: number) => {
    setStep(n);
    requestAnimationFrame(() => {
      panel.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
      const top = (panel.current?.getBoundingClientRect().top ?? 0) + scrollY - 76;
      if (scrollY > top) scrollTo({ top });
    });
  };

  const check = (n: number) => {
    const e: Record<string, string> = {};
    if (n === 0 && !noRoute) {
      if (!from) e.from = q.errors.airport;
      if (!to) e.to = q.errors.airport;
      else if (from && from.code === to.code) e.to = q.errors.same;
    }
    if (n === 1) {
      if (f.returnDate && f.date && f.returnDate < f.date) e.returnDate = q.errors.returnDate;
      if (!f.services.length) e.services = q.errors.services;
    }
    if (n === 2) {
      if (!f.name.trim()) e.name = q.errors.name;
      if (!/^\S+@\S+\.\S{2,}$/.test(f.email.trim())) e.email = q.errors.email;
      const digits = f.phone.replace(/\D/g, '');
      if ((f.contactPref !== 'email' || digits) && digits.length < 7) e.phone = q.errors.phone;
    }
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    return !first;
  };

  const services = f.services.map((i) => d.serviceTypes[i]);
  const name = (a: Airport | null) => (a ? `${a.city || a.name}, ${a.country} (${[a.iata, a.code].filter(Boolean).join(' / ')})` : '');

  const lines = (code?: string): [string, string][] =>
    ([
      [q.code, code ?? ''], [q.from, noRoute ? '' : name(from)], [q.to, noRoute ? '' : name(to)], [q.date, [f.date, f.time].filter(Boolean).join(' ')],
      [q.returnDate, f.roundTrip ? f.returnDate : ''], [q.flexible, f.flexible ? q.yes : ''], [q.pax, f.pax], [q.aircraft, f.aircraft],
      [q.services, services.join(', ')], [q.name, f.name], [q.company, f.company], [q.email, f.email], [q.phone, f.phone],
    ] as [string, string][]).filter(([, v]) => v.trim());
  const waUrl = (code?: string) => `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent([q.greeting, '', ...lines(code).map(([k, v]) => `*${k}:* ${v}`), ...(f.message.trim() ? ['', f.message.trim()] : [])].join('\n'))}`;
  const mailUrl = (code?: string) => `mailto:${SITE.email}?subject=${encodeURIComponent(`${q.subject}${code ? ` ${code}` : ''}`)}&body=${encodeURIComponent([q.greeting, '', ...lines(code).map(([k, v]) => `${k}: ${v}`), ...(f.message.trim() ? ['', f.message.trim()] : [])].join('\n'))}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (step < 2) return check(step) && go(step + 1);
    if (!check(2) || sending) return;
    setSending(true);
    const spot = (a: Airport | null) => (a && !noRoute ? { code: a.code, iata: a.iata, name: a.name, city: a.city, country: a.country, lat: a.lat, lng: a.lng } : null);
    try {
      const r = await fetch(SITE.requestUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          ...f, lang, services, from: spot(from), to: spot(to), pax: Number(f.pax) || 0,
          returnDate: f.roundTrip ? f.returnDate : '', elapsed: Date.now() - opened.current,
        }),
      });
      const j = await r.json().catch(() => null);
      setResult(r.ok && j?.ok ? { ok: true, code: j.code } : { ok: false });
    } catch {
      setResult({ ok: false });
    }
    setSending(false);
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('h2')?.focus());
  };

  const err = (k: string) => (errors[k] ? <p className="mt-2 text-[13px] text-[#a94438]">{errors[k]}</p> : null);
  const input = (k: 'name' | 'company' | 'email' | 'phone' | 'aircraft' | 'date' | 'time' | 'returnDate' | 'pax', label: string, props: Record<string, unknown> = {}, req = false) => (
    <div>
      <label className="f-label" htmlFor={`q-${k}`}>{label}{req && <span className="req">{q.required}</span>}</label>
      <input className="field !text-[16px]" id={`q-${k}`} name={k} value={f[k]} aria-invalid={!!errors[k]} onChange={(e) => set(k, e.target.value)} {...props} />
      {err(k)}
    </div>
  );
  const alternatives = (code?: string) => (
    <div className="flex flex-col gap-3 sm:flex-row">
      <a href={waUrl(code)} target="_blank" rel="noopener" className="btn btn-wa flex-1">WhatsApp</a>
      <a href={mailUrl(code)} className="btn btn-line-dark flex-1"><Icon name="mail" size={17} />{q.email}</a>
    </div>
  );

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(460px,560px)]">
      {/* Globo */}
      <section className="on-dark relative h-[52svh] min-h-[380px] overflow-hidden bg-night text-white lg:sticky lg:top-[72px] lg:h-[calc(100svh-72px)]">
        <QuoteGlobe from={pins[0]} to={pins[1]} roundTrip={f.roundTrip} label={q.globe} />
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-night via-night/70 to-transparent px-4 pt-7 pb-16 sm:px-6 lg:px-10 lg:pt-12">
          <h1 className="max-w-[15ch] text-[30px] leading-[1.08] font-normal tracking-[-0.028em] text-balance md:text-[42px] xl:text-[52px]">{q.title}</h1>
        </div>
        {!noRoute && (from || to) && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-night via-night/80 to-transparent px-4 pt-16 pb-6 sm:px-6 lg:px-10 lg:pb-10" aria-live="polite">
            <div className="flex items-end gap-5 lg:gap-8">
              <div className="min-w-0"><p className="text-[30px] leading-none font-medium tracking-[-0.02em] lg:text-[44px]">{from ? from.iata || from.code : '···'}</p><p className="mt-2 truncate text-[13px] text-white/75">{from?.city || from?.name}</p></div>
              <div className="mb-7 h-px min-w-8 flex-1 bg-white/35" />
              <div className="min-w-0 text-right"><p className="text-[30px] leading-none font-medium tracking-[-0.02em] lg:text-[44px]">{to ? to.iata || to.code : '···'}</p><p className="mt-2 truncate text-[13px] text-white/75">{to?.city || to?.name}</p></div>
            </div>
            {dist > 0 && <p className="mt-4 text-[14px] text-white/80">{dist.toLocaleString(lang)} NM, {q.flight} {Math.floor(mins / 60)} h {String(mins % 60).padStart(2, '0')} min</p>}
          </div>
        )}
      </section>

      {/* Formulario */}
      <section ref={panel} className="bg-paper px-4 py-10 sm:px-6 lg:min-h-[calc(100svh-72px)] lg:px-12 lg:py-14">
        {result ? (
          <div className="flex h-full flex-col lg:justify-center">
            <h2 tabIndex={-1} className="text-[30px] leading-[1.12] tracking-[-0.022em] outline-none md:text-[36px]">{result.ok ? q.doneTitle : q.failTitle}</h2>
            <p className="lede mt-5">{result.ok ? q.doneText : q.failText}</p>
            {result.ok && result.code && <p className="mt-8 border-y border-stone py-4 text-[15px]"><span className="text-steel">{q.code}</span> <strong className="ml-2 font-semibold">{result.code}</strong></p>}
            <p className="mt-8 mb-4 text-[15px] font-medium">{result.ok ? q.doneAlso : q.failAlso}</p>
            {alternatives(result.code)}
            {!result.ok && <button type="button" onClick={() => setResult(null)} className="more mt-8 self-start"><span className="ulink">{q.back}</span></button>}
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <ol className="flex gap-6 border-b border-stone text-[14px]">
              {q.steps.map((s, i) => (
                <li key={s} className={`-mb-px border-b-2 pb-3 ${i === step ? 'border-ink font-medium' : 'border-transparent text-steel'}`} aria-current={i === step ? 'step' : undefined}>
                  {i < step ? <button type="button" className="hover:text-ink" onClick={() => go(i)}>{s}</button> : s}
                </li>
              ))}
            </ol>

            {step === 0 && (
              <div className="mt-9">
                <h2 tabIndex={-1} className="text-[26px] leading-tight tracking-[-0.02em] outline-none">{q.routeTitle}</h2>
                <p className="mt-2 text-[15px] text-steel">{q.routeText}</p>
                {!noRoute && (
                  <div className="mt-8 space-y-6">
                    <AirportField label={q.from} placeholder={q.airportPh} value={from} onChange={(a) => { setFrom(a); setErrors({}); }} lang={lang} empty={q.noAirport} invalid={errors.from} />
                    <AirportField label={q.to} placeholder={q.airportPh} value={to} onChange={(a) => { setTo(a); setErrors({}); }} lang={lang} empty={q.noAirport} invalid={errors.to} />
                    <div className="flex gap-2">
                      <Choice on={!f.roundTrip} onClick={() => set('roundTrip', false)}>{q.oneWay}</Choice>
                      <Choice on={f.roundTrip} onClick={() => set('roundTrip', true)}>{q.roundTrip}</Choice>
                    </div>
                  </div>
                )}
                <label className="mt-8 flex cursor-pointer items-center gap-3 text-[15px]">
                  <input type="checkbox" className="h-5 w-5 accent-[#2b4a6f]" checked={noRoute} onChange={(e) => { setNoRoute(e.target.checked); setErrors({}); }} />{q.noRoute}
                </label>
              </div>
            )}

            {step === 1 && (
              <div className="mt-9">
                <h2 tabIndex={-1} className="text-[26px] leading-tight tracking-[-0.02em] outline-none">{q.detailTitle}</h2>
                <div className="mt-8 grid gap-6 sm:grid-cols-2">
                  {input('date', q.date, { type: 'date', min })}
                  {input('time', q.time, { type: 'time' })}
                  {f.roundTrip && input('returnDate', q.returnDate, { type: 'date', min: f.date || min })}
                  {input('pax', q.pax, { type: 'number', min: 0, max: 400, inputMode: 'numeric' })}
                  {input('aircraft', q.aircraft, { placeholder: q.aircraftPh, maxLength: 80 })}
                </div>
                <label className="mt-6 flex cursor-pointer items-center gap-3 text-[15px]">
                  <input type="checkbox" className="h-5 w-5 accent-[#2b4a6f]" checked={f.flexible} onChange={(e) => set('flexible', e.target.checked)} />{q.flexible}
                </label>
                <fieldset className="mt-9">
                  <legend className="f-label !mb-3">{q.servicesQ}</legend>
                  <div className="flex flex-wrap gap-2">
                    {d.serviceTypes.map((s, i) => (
                      <Choice key={s} on={f.services.includes(i)} onClick={() => set('services', f.services.includes(i) ? f.services.filter((x) => x !== i) : [...f.services, i])}>{s}</Choice>
                    ))}
                  </div>
                  {err('services')}
                </fieldset>
              </div>
            )}

            {step === 2 && (
              <div className="mt-9">
                <h2 tabIndex={-1} className="text-[26px] leading-tight tracking-[-0.02em] outline-none">{q.contactTitle}</h2>
                <div className="mt-8 grid gap-6 sm:grid-cols-2">
                  {input('name', q.name, { autoComplete: 'name', maxLength: 120 }, true)}
                  {input('company', q.company, { autoComplete: 'organization', maxLength: 120 })}
                  {input('email', q.email, { type: 'email', autoComplete: 'email', maxLength: 160 }, true)}
                  {input('phone', q.phone, { type: 'tel', autoComplete: 'tel', placeholder: q.phonePh, maxLength: 40 }, f.contactPref !== 'email')}
                </div>
                <fieldset className="mt-7">
                  <legend className="f-label !mb-3">{q.prefer}</legend>
                  <div className="flex flex-wrap gap-2">
                    {(['whatsapp', 'phone', 'email'] as const).map((k) => <Choice key={k} on={f.contactPref === k} onClick={() => { set('contactPref', k); setErrors({}); }}>{q.prefs[k]}</Choice>)}
                  </div>
                </fieldset>
                <div className="mt-7">
                  <label className="f-label" htmlFor="q-message">{q.message}</label>
                  <textarea className="field min-h-32 !text-[16px]" id="q-message" rows={4} maxLength={3000} placeholder={q.messagePh} value={f.message} onChange={(e) => set('message', e.target.value)} />
                </div>
                {/* Trampa para robots: las personas no la ven */}
                <div aria-hidden="true" className="absolute -left-[9999px]"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} /></label></div>
              </div>
            )}

            <div className="mt-10 flex items-center gap-4">
              {step > 0 && <button type="button" onClick={() => go(step - 1)} className="btn btn-line-dark">{q.back}</button>}
              <button type="submit" disabled={sending} className="btn btn-dark flex-1 disabled:opacity-60">{sending ? q.sending : step < 2 ? q.next : q.send}{!sending && <Icon name="arrow" className="arr" />}</button>
            </div>
            {step === 2 && (
              <>
                <p className="mt-5 text-[13px] leading-[1.55] text-steel">{q.privacy} <a className="underline underline-offset-2 hover:text-ink" href={legalSlugs[lang].privacy}>{q.privacyLink}</a>.</p>
                <div className="mt-9 border-t border-stone pt-7">
                  <p className="mb-4 text-[15px]">{q.direct}</p>
                  {alternatives()}
                </div>
              </>
            )}
          </form>
        )}
      </section>
    </div>
  );
}
