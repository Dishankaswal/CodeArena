const RULES = [
  { name: 'Supabase privileged key literal', pattern: /\bsb_secret_[A-Za-z0-9_-]+\b/ },
  { name: 'Google API key literal', pattern: /\bAIza[A-Za-z0-9_-]{35}\b/ },
  {
    name: 'Privileged key exposed through Vite',
    pattern: /\bVITE_[A-Z0-9_]*_(?:SECRET(?:_KEY)?|API_KEY|PASSWORD)\s*(?:=|:)\s*['"]/i,
  },
]

export function inspectSource(fileName, source) {
  return RULES.filter(rule => rule.pattern.test(source)).map(
    rule => `${fileName}: ${rule.name}`,
  )
}
