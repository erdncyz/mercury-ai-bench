import { useI18n } from '../i18n/I18nProvider'
import type { ModelPricing } from '../types/models'

export function PriceMeta({ pricing }: { pricing: ModelPricing }) {
  const { t, locale } = useI18n()
  const provenance = pricing.provenance
  if (!provenance || [pricing.price_unit, pricing.price_1m_blended_3_to_1, pricing.price_1m_input_tokens, pricing.price_1m_output_tokens].every((price) => price == null)) return null
  const at = Date.parse(provenance.collectedAt ?? '')
  const date = Number.isFinite(at) ? new Date(at).toLocaleDateString(locale === 'tr' ? 'tr-TR' : 'en-US') : t('priceDateUnknown')
  return (
    <p className={`mt-1 text-[11px] ${provenance.estimated ? 'text-gold' : 'text-mercury-mute'}`}>
      {provenance.estimated ? t('estimatedPriceShort') : provenance.source}
      {' · '}{date}
    </p>
  )
}
