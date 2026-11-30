'use client'

import { useMemo } from 'react'
import Wizard, { WizardLoading, type Answers, type Step } from './Wizard'
import { buildContact } from './contactSteps'
import { submitRequest } from '@/lib/submitRequest'
import { useForm } from '@/lib/useForms'
import type { FormStep } from '@/lib/forms'
import type { HospitalChoice } from '@/lib/forms'
import { useCommunityPlace, useCommunitySlug } from '@/lib/communityContext'

const ANYWHERE = 'anywhere'

// The question list itself is data-driven (see src/data/forms.js, seeded into
// the `form` table, editable from /admin's Forms tab) — this component just
// resolves the one step whose options come from live data (not something to
// store/edit as text) and wires the collected answers into the submission
// payload the Volunteers sheet tab expects.

// Step ids read into named submission fields below. Anything answered under an
// id NOT in this set (i.e. a question an admin added through /admin) falls
// into `formData.extra` instead, so it still reaches the sheet's trailing JSON
// column even though nothing named it ahead of time.
const KNOWN_IDS = new Set([
  'waysToHelp', 'name', 'contact', 'preferredContact',
  'meals_kosher',
  'visit_days', 'visit_time', 'visit_gender', 'visit_age',
  'ride_passengers',
  'host_rooms', 'host_beds', 'host_address',
  'waysToHelpOther', 'areas', 'notes',
  'phone', 'email', 'company', 'turnstileToken',
])

// FormStep (loaded from the DB/fallback data as plain JSON) is structurally a
// Step, but TS can't see through the JSON boundary to know every 'single'/
// 'multi' step actually carries `options` — the admin editor and seed data
// both guarantee that invariant, so the cast is safe.
function toWizardSteps(steps: FormStep[], hospitals: readonly HospitalChoice[], region: string): Step[] {
  const resolved = steps.map((s) =>
    s.optionsSource === 'hospitals'
      ? {
          ...s,
          options: [
            ...hospitals.map((h) => ({ value: h.id, label: h.name })),
            { value: ANYWHERE, label: `Anywhere in the ${region} area` },
          ],
        }
      : s,
  )
  return resolved as unknown as Step[]
}

type Props = {
  preselect?: string[]
  /** The community's hospitals, its listings in a hospital kind of page. */
  hospitals: readonly HospitalChoice[]
  onClose: () => void
}

export default function VolunteerWizard({ preselect, hospitals, onClose }: Props) {
  const activeCommunity = useCommunitySlug()
  const form = useForm('volunteer')
  const { region } = useCommunityPlace()
  const steps = useMemo(() => (form ? toWizardSteps(form.steps, hospitals, region) : []), [form, hospitals, region])
  const initial: Answers = preselect && preselect.length ? { waysToHelp: preselect } : {}

  const handleSubmit = async (a: Answers) => {
    const str = (id: string) => (typeof a[id] === 'string' ? (a[id] as string) : '')
    const arr = (id: string) => (Array.isArray(a[id]) ? (a[id] as string[]) : [])

    const contact = { ...buildContact(a), hospitalId: '', unitFloorRoom: '' }

    const extra: Record<string, unknown> = {}
    for (const [id, value] of Object.entries(a)) {
      if (!KNOWN_IDS.has(id) && value !== undefined && value !== '') extra[id] = value
    }

    // Volunteer signups land in the "Volunteers" sheet tab, which reads these
    // top-level fields (the rest is kept verbatim in the trailing JSON column).
    const volunteer: Record<string, unknown> = {
      waysToHelp: arr('waysToHelp'),
      waysToHelpOther: str('waysToHelpOther'),
      hospitals: arr('areas'),
      availability: [],
      hasCar: '',
      notes: str('notes'),
      meals: { kosherStandard: str('meals_kosher') },
      visiting: {
        days: arr('visit_days'),
        timeOfDay: arr('visit_time'),
        gender: str('visit_gender'),
        ageGroup: str('visit_age'),
      },
      transportation: { maxPassengers: str('ride_passengers') },
      housing: {
        numberOfRooms: str('host_rooms'),
        numberOfBeds: str('host_beds'),
        address: str('host_address'),
      },
    }
    if (Object.keys(extra).length > 0) volunteer.extra = extra

    await submitRequest(activeCommunity, 'Volunteer', contact, volunteer, str('company'), str('turnstileToken'))
  }

  if (!form) return <WizardLoading onClose={onClose} />

  return (
    <Wizard
      steps={steps}
      initial={initial}
      onSubmit={handleSubmit}
      onClose={onClose}
      submitLabel={form.submitLabel}
      successTitle={form.successTitle}
      successMessage={form.successMessage}
      formLabel="Volunteer"
    />
  )
}
