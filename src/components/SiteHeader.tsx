import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { ChartBar, ChatTeardropText, GitBranch, House, List, Newspaper, Scales, X } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import { InstallAppButton } from './PwaProvider'
import { useI18n } from '../i18n/I18nProvider'
import type { Locale, MessageKey } from '../i18n/messages'

const NAV: { to: string; icon: Icon; label: MessageKey }[] = [
  { to: '/', icon: House, label: 'navHome' },
  { to: '/bench', icon: ChartBar, label: 'navBench' },
  { to: '/local', icon: House, label: 'navLocal' },
  { to: '/find', icon: Scales, label: 'navFinder' },
  { to: '/compare', icon: Scales, label: 'navCompare' },
  { to: '/news', icon: Newspaper, label: 'navNews' },
  { to: '/tools', icon: GitBranch, label: 'navTools' },
  { to: '/prompts', icon: ChatTeardropText, label: 'navPrompts' },
]

export function SiteHeader() {
  const { t, locale, setLocale } = useI18n()
  const [menuOpen, setMenuOpen] = useState(false)
  const languages = (className: string) => (
    <div className={`overflow-hidden rounded-lg border border-white/10 ${className}`}>
      {(['en', 'tr'] as Locale[]).map(code => (
        <button key={code} type="button" onClick={() => setLocale(code)} aria-pressed={locale === code}
          className={`min-h-11 px-2.5 font-mono text-[11px] transition focus-visible:outline-2 focus-visible:outline-cyan ${locale === code ? 'bg-cyan/15 text-cyan' : 'text-mercury-mute hover:text-mercury'}`}>
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  )

  return (
    <header className="glass-header site-header sticky top-0 z-30 border-b border-white/8"
      onKeyDown={event => {
        if (event.key === 'Escape' && menuOpen) {
          setMenuOpen(false)
          event.currentTarget.querySelector<HTMLButtonElement>('[aria-controls="site-navigation"]')?.focus()
        }
      }}>
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 md:px-6 xl:flex-nowrap xl:gap-x-5">
        <NavLink to="/" onClick={() => setMenuOpen(false)} className="group flex shrink-0 flex-col" aria-label={t('brand')}>
          <span className="flex items-baseline gap-2">
            <span className="font-display text-2xl tracking-tight text-mercury">{t('brand')}</span>
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-mercury-mute sm:inline xl:hidden 2xl:inline">{t('brandSuffix')}</span>
          </span>
          <span className="hidden text-[9px] tracking-wide text-cyan md:block">Developed by Erdinç Yılmaz</span>
        </NavLink>

        <div className="ml-auto flex shrink-0 items-center gap-2 xl:order-2 xl:ml-0">
          {languages('hidden xl:flex')}
          <InstallAppButton compact />
          <button type="button" aria-expanded={menuOpen} aria-controls="site-navigation"
            aria-label={menuOpen ? t('closeMenu') : t('openMenu')}
            onClick={() => setMenuOpen(open => !open)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 px-3 text-sm text-mercury focus-visible:outline-2 focus-visible:outline-cyan xl:hidden">
            {menuOpen ? <X size={20} /> : <List size={20} />}{t('menu')}
          </button>
        </div>

        <nav id="site-navigation" aria-label={t('navigation')}
          className={`${menuOpen ? 'grid' : 'hidden'} order-3 w-full min-w-0 grid-cols-2 gap-2 border-t border-white/8 pt-3 xl:order-1 xl:flex xl:w-auto xl:flex-1 xl:items-center xl:justify-center xl:gap-0.5 xl:border-0 xl:pt-0`}>
          {NAV.map(({ to, icon: NavIcon, label }) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={() => setMenuOpen(false)}
              className={({ isActive }) => `inline-flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm transition focus-visible:outline-2 focus-visible:outline-cyan xl:gap-1.5 xl:whitespace-nowrap xl:px-2 xl:text-[13px] 2xl:px-2.5 ${isActive ? 'bg-cyan/10 text-cyan' : 'text-mercury-mute hover:bg-white/5 hover:text-mercury'}`}>
              <NavIcon size={16} weight="duotone" className="shrink-0 xl:hidden 2xl:block" />
              <span>{t(label)}</span>
            </NavLink>
          ))}
          {languages('col-span-2 flex justify-center xl:hidden')}
        </nav>
      </div>
    </header>
  )
}
