import { Navigate, useSearchParams } from 'react-router-dom'

export function SkillsPage() {
  const [params] = useSearchParams()
  const next = new URLSearchParams(params)
  if (!next.has('kind')) next.set('kind', 'skills')
  return <Navigate to={`/tools?${next}`} replace />
}
