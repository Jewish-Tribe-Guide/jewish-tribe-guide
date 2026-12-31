import Screen from './Screen'

// The admin is static output, so a screen with a name in its address says
// some to build ahead (as categories/[[...id]]); the rest on first visit.
export function generateStaticParams() {
  return [{ step: ['categories'] }, { step: ['places'] }]
}

export default function Page() {
  return <Screen />
}
