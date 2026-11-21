import { useEffect, useMemo, useState } from 'react'
import { PageShell, SkeletonBlock } from '../components/PageShell'
import { useI18n } from '../i18n/I18nProvider'
import { estimateFit, GIB, type Device, type LocalSnapshot } from '../../shared/local/models'

const copy = {
  tr: {
    title: 'Yerel AI', intro: 'Modeli cihazına göre seç. MLX ve GGUF dosyalarını bellek bütçenle karşılaştır; Hugging Face benchmark sonuçlarını ayrı incele.',
    fitTab: 'Cihazıma uygun modeller', benchTab: 'HF benchmark', device: 'Cihaz ve bellek', manual: 'Tarayıcı RAM / VRAM kapasitesini güvenilir biçimde okuyamaz. Bir örnek profil seç veya kendi değerlerini gir. Donanım bilgileri bu sayfada hesaplanır, sunucuya gönderilmez.',
    platform: 'Çalışma ortamı', choose: 'Cihaz türünü seç', apple: 'Apple Silicon · MLX / llama.cpp', gpu: 'Ayrı GPU · llama.cpp', cpu: 'CPU · llama.cpp', ram: 'Sistem / birleşik bellek (GiB)', vram: 'GPU belleği (GiB)', reserve: 'Ayrılan bellek payı (GiB)', context: 'Toplam bağlam tokenı',
    method: 'Uyum hesabı: ağırlık dosyaları × 1,15 + FP16 KV cache + 0,5 GiB çalışma payı. Kullanılabilir bellekten seçtiğin rezerv düşülür. GPU modunda yalnız VRAM kullanılır; RAM ile toplanmaz. Tek oturum varsayılır. Mimariye, sürücüye ve uygulamaya göre tüketim değişir; tahmin çalışma garantisi değildir.',
    limits: 'MLX için Apple Silicon gerekir. GGUF için llama.cpp gibi uyumlu bir çalışma ortamı gerekir. İşlemci hızı ve bellek bant genişliği ölçülmediği için token/s tahmini yapılmaz. Format uyumu, her mimarinin kurulu sürümde desteklendiği anlamına gelmez.',
    catalog: 'Model kataloğu', catalogHint: 'mlx-community ve bartowski depolarından en çok indirilen ve en son güncellenen örnekler. Tüm Hugging Face kataloğu değildir. Sıra: bellek uyumu, ardından indirme sayısı; indirme sayısı kalite puanı değildir.',
    search: 'Model veya depo ara', fitOnly: 'Yalnız sığabilenler', all: 'Tüm formatlar', model: 'Model / yapılandırma', weights: 'Ağırlıklar', memory: 'Tahmini toplam', status: 'Cihaz uyumu', downloads: 'İndirme', comfortable: 'Rahat sığar · tahmin', tight: 'Sınırda · tahmin', 'too-large': 'Bellek yetersiz', unknown: 'KV bilgisi yok · belirsiz', unsupported: 'Ortam / bağlam uyumsuz', unselected: 'Cihaz seçilmedi', none: 'Bu filtrelere uygun model yok. Belleği, formatı veya aramayı değiştir.', details: 'Dosyalar ve kaynak', updated: 'Depo güncellemesi', retrieved: 'Veri çekimi', base: 'Kaynak model', noSpeed: 'Bu yapılandırma için ölçülmüş cihaz hızı / kalite skoru yok.', available: 'Kullanılabilir', selectHint: 'Uyum önerilerini görmek için cihaz türünü seç.',
    sources: 'Kaynak durumu', stale: 'Son kaydedilen veri · yenileme bekliyor', ok: 'Güncel veri kopyası', unavailable: 'Erişilemiyor', loading: 'Hugging Face verileri alınıyor…', retry: 'Yeniden dene',
    benchTitle: 'Open LLM Leaderboard · tarihsel sonuçlar', benchHint: 'Kaynağın genel ortalamasına göre en yüksek 100 uygun kayıt. İşaretli ve Hub üzerinde bulunmayan kayıtlar alınmaz. Bunlar yayımlanan değerlendirme hassasiyetindeki kalite skorlarıdır; MLX / GGUF dönüşümlerinin veya seçtiğin cihazın ölçümleri değildir. Eski sonuçlar güncel model liderliği göstermez.',
    average: 'Ortalama', precision: 'Ölçüm hassasiyeti', date: 'Başvuru tarihi', benchmarkSearch: 'Benchmark modeli ara', scoreNote: 'Kaynağın normalize edilmiş skorları gösterilir; benchmarklar farklı ölçekler taşır. Tarihler değerlendirme tarihi olarak yorumlanmaz. Kalite sonucu farklı kuantizasyonlara aktarılmaz.', emptyBench: 'Benchmark kaynağı erişilemiyor. Yeniden dene veya kaynak bağlantısını aç.',
  },
  en: {
    title: 'Local AI', intro: 'Choose a model for your hardware. Compare MLX and GGUF weights with your memory budget, and explore Hugging Face benchmarks separately.',
    fitTab: 'Models for my device', benchTab: 'HF benchmarks', device: 'Device and memory', manual: 'Browsers cannot reliably read RAM / VRAM capacity. Choose an example profile or enter your values. Hardware inputs are calculated on this page and are not sent to the server.',
    platform: 'Runtime environment', choose: 'Choose device type', apple: 'Apple Silicon · MLX / llama.cpp', gpu: 'Dedicated GPU · llama.cpp', cpu: 'CPU · llama.cpp', ram: 'System / unified memory (GiB)', vram: 'GPU memory (GiB)', reserve: 'Reserved memory (GiB)', context: 'Total context tokens',
    method: 'Fit estimate: weight files × 1.15 + FP16 KV cache + 0.5 GiB runtime overhead. Your reserve is subtracted from available memory. GPU mode uses VRAM only, without adding system RAM. Assumes one session. Architecture, drivers and runtime affect actual use; fitting is not a guarantee of execution.',
    limits: 'MLX requires Apple Silicon. GGUF needs a compatible runtime such as llama.cpp. No tokens/s is predicted without measuring compute and memory bandwidth. Format compatibility does not guarantee architecture support in your installed version.',
    catalog: 'Model catalog', catalogHint: 'A sample of most-downloaded and recently updated repositories from mlx-community and bartowski, not the full Hub. Ordered by memory fit, then downloads; downloads are not a quality score.',
    search: 'Search models or repositories', fitOnly: 'Only models that fit', all: 'All formats', model: 'Model / configuration', weights: 'Weights', memory: 'Estimated total', status: 'Device fit', downloads: 'Downloads', comfortable: 'Fits comfortably · estimate', tight: 'Tight fit · estimate', 'too-large': 'Insufficient memory', unknown: 'Unknown KV cache · uncertain', unsupported: 'Unsupported environment / context', unselected: 'No device selected', none: 'No models match. Change memory, format or search filters.', details: 'Files and source', updated: 'Repository updated', retrieved: 'Retrieved', base: 'Source model', noSpeed: 'No measured device speed / quality score for this configuration.', available: 'Available', selectHint: 'Choose a device type to see fit recommendations.',
    sources: 'Source status', stale: 'Last saved observations · refresh pending', ok: 'Current snapshot', unavailable: 'Unavailable', loading: 'Loading Hugging Face observations…', retry: 'Retry',
    benchTitle: 'Open LLM Leaderboard · historical results', benchHint: 'Top 100 eligible entries by the published overall average. Flagged and unavailable-on-Hub entries are excluded. These quality scores were measured at the published precision; they are not measurements of MLX / GGUF conversions or your device. Old results do not establish current model leadership.',
    average: 'Average', precision: 'Evaluation precision', date: 'Submission date', benchmarkSearch: 'Search benchmark models', scoreNote: 'Published normalized scores are displayed; tests have different scales. Submission dates are not evaluation dates. Quality scores are not transferred across quantizations.', emptyBench: 'Benchmark source unavailable. Retry or open the source link.',
  },
}
const profiles: { name: string; device: Device }[] = [
  { name: 'Apple Silicon · 16 GiB', device: { backend: 'apple', ram: 16, vram: 0, reserve: 4, context: 4096 } },
  { name: 'Apple Silicon · 24 GiB', device: { backend: 'apple', ram: 24, vram: 0, reserve: 6, context: 4096 } },
  { name: 'GPU · 8 GiB VRAM', device: { backend: 'gpu', ram: 32, vram: 8, reserve: 1, context: 4096 } },
  { name: 'CPU · 16 GiB RAM', device: { backend: 'cpu', ram: 16, vram: 0, reserve: 4, context: 4096 } },
]
export function LocalPage() {
  const { locale } = useI18n(); const c = copy[locale]
  const [view, setView] = useState<'fit' | 'bench'>('fit')
  const [device, setDevice] = useState<Device>({ backend: 'apple', ram: 16, vram: 8, reserve: 4, context: 4096 })
  const [confirmed, setConfirmed] = useState(false)
  const [format, setFormat] = useState('all'); const [query, setQuery] = useState(''); const [benchQuery, setBenchQuery] = useState(''); const [fitOnly, setFitOnly] = useState(false)
  const [snapshot, setSnapshot] = useState<LocalSnapshot | null>(null)
  const [loading, setLoading] = useState(true); const [attempt, setAttempt] = useState(0)
  const [fallback, setFallback] = useState(false); const [observedAt, setObservedAt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch('/api/local-models', { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]) })
        if (!response.ok) throw new Error('unavailable')
        const data = await response.json()
        if (!Array.isArray(data.models) || !Array.isArray(data.benchmarks) || !Array.isArray(data.sources)) throw new Error('schema')
        if (!controller.signal.aborted) { setSnapshot(data); setFallback(false); setObservedAt(Date.now()) }
      } catch {
        const data = (await import('../data/local-models.json')).default as LocalSnapshot
        if (!controller.signal.aborted) { setSnapshot(data); setFallback(true); setObservedAt(Date.now()) }
      } finally { if (!controller.signal.aborted) setLoading(false) }
    }
    void load()
    return () => controller.abort()
  }, [attempt])
  const rows = useMemo(() => {
    const order = { comfortable: 0, tight: 1, unknown: 2, 'too-large': 3, unsupported: 4 }
    return (snapshot?.models ?? []).map(model => ({ model, fit: estimateFit(model, device) }))
      .filter(({ model, fit }) => (format === 'all' || model.format === format) && model.repo.toLowerCase().includes(query.toLowerCase()) && (!fitOnly || (confirmed && ['comfortable', 'tight'].includes(fit.status))))
      .sort((a,b) => (confirmed ? order[a.fit.status] - order[b.fit.status] : 0) || b.model.downloads - a.model.downloads || a.model.bytes - b.model.bytes)
  }, [snapshot, device, confirmed, format, query, fitOnly])
  const benchmarks = (snapshot?.benchmarks ?? []).filter(b => b.model.toLowerCase().includes(benchQuery.toLowerCase()))
  const field = 'w-full rounded-lg border border-white/10 bg-ink px-3 py-2 text-sm text-mercury focus:outline-2 focus:outline-cyan'
  const date = (at: string | null) => at && Number.isFinite(Date.parse(at)) ? /^\d{4}-\d{2}-\d{2}$/.test(at) ? at : new Date(at).toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-US') : '—'
  return <PageShell wide>
    <header className="mb-6"><h1 className="font-display text-4xl text-mercury md:text-5xl">{c.title}</h1><p className="mt-3 max-w-3xl text-sm leading-relaxed text-mercury-mute">{c.intro}</p></header>
    <div role="tablist" aria-label={c.title} className="mb-6 flex flex-wrap gap-2">{(['fit','bench'] as const).map(v => <button key={v} id={`local-${v}-tab`} role="tab" aria-selected={view === v} aria-controls={`local-${v}`} onClick={() => setView(v)} className={`min-h-11 rounded-full border px-5 py-2 text-sm ${view === v ? 'border-cyan/40 bg-cyan/10 text-cyan' : 'border-white/10 text-mercury-mute'}`}>{v === 'fit' ? c.fitTab : c.benchTab}</button>)}</div>
    {loading && !snapshot ? <><p className="mb-4 text-sm text-mercury-mute" role="status">{c.loading}</p><SkeletonBlock className="h-80" /></> : <>
      <div className="mb-6 flex flex-wrap items-center gap-3 text-xs text-mercury-mute"><a className="text-cyan underline" href="https://huggingface.co" target="_blank" rel="noreferrer">Hugging Face</a>{snapshot?.sources.map(s => <span key={s.id}>{s.id}: {c[fallback || s.status !== 'ok' || observedAt - Date.parse(s.fetchedAt ?? '') > 86400000 ? s.fetchedAt ? 'stale' : 'unavailable' : 'ok']} · {date(s.fetchedAt)}</span>)}<button disabled={loading} onClick={() => { setLoading(true); setAttempt(a => a+1) }} className="rounded-lg border border-white/10 px-3 py-2 text-mercury disabled:opacity-40">{c.retry}</button></div>
      {view === 'fit' ? <section id="local-fit" role="tabpanel" aria-labelledby="local-fit-tab">
        <div className="panel mb-6 rounded-2xl p-5"><h2 className="font-display text-2xl text-mercury">{c.device}</h2><p className="mt-2 max-w-3xl text-xs leading-relaxed text-mercury-mute">{c.manual}</p>
          <div className="my-4 flex flex-wrap gap-2">{profiles.map(p => <button key={p.name} onClick={() => { setDevice(p.device); setConfirmed(true) }} className="min-h-11 rounded-lg border border-white/10 px-3 text-xs text-mercury hover:border-cyan/40">{p.name}</button>)}</div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"><label className="text-xs text-mercury-mute">{c.platform}<select className={`${field} mt-2`} value={confirmed ? device.backend : ''} onChange={e => { if (e.target.value) { setDevice({ ...device, backend: e.target.value as Device['backend'] }); setConfirmed(true) } }}><option value="" disabled>{c.choose}</option>{(['apple','gpu','cpu'] as const).map(b => <option key={b} value={b}>{c[b]}</option>)}</select></label>
            {(['ram','vram','reserve','context'] as const).map(k => <label key={k} className="text-xs text-mercury-mute">{c[k]}<input type="number" min={k === 'context' ? 1 : 0} max={k === 'context' ? 1048576 : 4096} step={1} disabled={k === 'vram' && device.backend !== 'gpu'} className={`${field} mt-2 disabled:opacity-40`} value={device[k]} onChange={e => setDevice({ ...device, [k]: Math.max(0, Math.min(k === 'context' ? 1048576 : 4096, Number(e.target.value))) })} /></label>)}
          </div><p className="mt-4 text-sm text-cyan">{confirmed ? `${c.available}: ${Math.max(0, (device.backend === 'gpu' ? device.vram : device.ram) - device.reserve).toFixed(1)} GiB` : c.selectHint}</p>
          <details className="mt-4 text-xs text-mercury-mute"><summary className="cursor-pointer">{locale === 'tr' ? 'Hesaplama ve sınırlar' : 'Method and limitations'}</summary><p className="mt-3 max-w-4xl leading-relaxed">{c.method}</p><p className="mt-2 max-w-4xl leading-relaxed">{c.limits}</p><a href="https://github.com/ml-explore/mlx-lm" target="_blank" rel="noreferrer" className="mt-2 inline-block text-cyan underline">MLX LM</a></details>
        </div>
        <h2 className="font-display text-2xl text-mercury">{c.catalog} <span className="text-mercury-mute">({rows.length})</span></h2><p className="mt-2 max-w-3xl text-xs leading-relaxed text-mercury-mute">{c.catalogHint}</p>
        <div className="my-4 flex flex-wrap gap-3"><input aria-label={c.search} placeholder={c.search} value={query} onChange={e => setQuery(e.target.value)} className={`${field} sm:max-w-sm`} /><select aria-label={c.all} value={format} onChange={e => setFormat(e.target.value)} className={`${field} sm:max-w-40`}><option value="all">{c.all}</option><option>MLX</option><option>GGUF</option></select><label className="flex min-h-11 items-center gap-2 text-sm text-mercury-mute"><input type="checkbox" checked={fitOnly} onChange={e => setFitOnly(e.target.checked)} />{c.fitOnly}</label></div>
        <div className="grid gap-4 md:grid-cols-2">{rows.map(({model:m,fit}) => <article key={m.id} className="panel min-w-0 rounded-2xl p-5"><div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="rounded-md border border-white/10 px-2 py-1 text-cyan">{m.format} · {m.quant}</span><span className={confirmed && fit.status === 'comfortable' ? 'text-cyan' : 'text-mercury-mute'}>{confirmed ? c[fit.status] : c.unselected}</span></div><h3 className="mt-3 break-words text-base font-medium text-mercury"><a href={`https://huggingface.co/${m.repo}`} target="_blank" rel="noreferrer" className="hover:text-cyan">{m.repo}</a></h3><dl className="my-4 grid grid-cols-2 gap-3 text-xs"><div><dt className="text-mercury-mute">{c.weights}</dt><dd className="mt-1 font-mono text-lg text-mercury">{(m.bytes/GIB).toFixed(2)} GiB</dd></div><div><dt className="text-mercury-mute">{c.memory}</dt><dd className="mt-1 font-mono text-lg text-mercury">{confirmed && fit.required != null ? `${fit.required.toFixed(2)} GiB` : '—'}</dd></div></dl><p className="text-xs text-mercury-mute">{c.noSpeed}</p><details className="mt-3 text-xs text-mercury-mute"><summary className="cursor-pointer text-cyan">{c.details}</summary><p className="mt-2">{c.downloads}: {m.downloads.toLocaleString()} · {m.license ?? '—'}</p><p>{c.updated}: {date(m.modifiedAt)}</p><p>{c.retrieved}: {date(m.collectedAt)}</p><p className="break-all">Revision: {m.revision}</p><p>{c.base}: {m.baseModel ?? '—'}</p><p>FP16 KV cache: {fit.kv == null ? '—' : `${fit.kv.toFixed(2)} GiB`} · Context max: {m.maxContext ?? '—'}</p><ul className="mt-2 space-y-1">{m.files.map(f => <li key={f}><a className="break-all text-cyan underline" href={`https://huggingface.co/${m.repo}/blob/${m.revision}/${f}`} target="_blank" rel="noreferrer">{f}</a></li>)}</ul></details></article>)}</div>{!rows.length && <p className="panel rounded-2xl p-6 text-mercury-mute">{c.none}</p>}
      </section> : <section id="local-bench" role="tabpanel" aria-labelledby="local-bench-tab"><h2 className="font-display text-2xl text-mercury">{c.benchTitle}</h2><p className="mt-3 max-w-4xl text-sm leading-relaxed text-mercury-mute">{c.benchHint}</p><a href="https://huggingface.co/datasets/open-llm-leaderboard/contents" target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-cyan underline">Open LLM Leaderboard · Hugging Face</a><p className="mt-3 max-w-4xl text-xs text-mercury-mute">{c.scoreNote}</p><input aria-label={c.benchmarkSearch} placeholder={c.benchmarkSearch} value={benchQuery} onChange={e => setBenchQuery(e.target.value)} className={`${field} my-5 sm:max-w-md`} />
        <div className="panel overflow-x-auto rounded-2xl" role="region" aria-label={c.benchTitle} tabIndex={0}><table className="w-full text-left text-xs"><thead className="border-b border-white/10 text-mercury-mute"><tr>{[c.model,c.average,c.precision,c.date,'IFEval','BBH','MATH Lvl 5','GPQA','MUSR','MMLU-PRO'].map(h => <th key={h} className="whitespace-nowrap p-3 font-medium">{h}</th>)}</tr></thead><tbody>{benchmarks.map(b => <tr key={b.id} className="border-b border-white/8 text-mercury"><td className="min-w-64 p-3"><a href={`https://huggingface.co/${b.model}`} target="_blank" rel="noreferrer" className="text-cyan hover:underline">{b.model}</a><p className="mt-1 break-all text-[10px] text-mercury-mute">{b.revision}</p></td><td className="p-3 font-mono">{b.average.toFixed(2)}</td><td className="p-3">{b.precision}</td><td className="whitespace-nowrap p-3">{b.submittedAt ?? '—'}</td>{['IFEval','BBH','MATH Lvl 5','GPQA','MUSR','MMLU-PRO'].map(k => <td key={k} className="p-3 font-mono">{b.metrics[k]?.toFixed(2) ?? '—'}</td>)}</tr>)}</tbody></table></div>{!benchmarks.length && <p className="mt-4 text-mercury-mute">{snapshot?.benchmarks.length ? c.none : c.emptyBench}</p>}
      </section>}
    </>}
  </PageShell>
}
