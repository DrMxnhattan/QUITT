"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { savePerson, type PersonState } from "@/app/actions";
import type { Country } from "@/lib/countries";
import { OLDEST_BIRTH, ageOn, isBirthDate, type PersonInput } from "@/lib/person";

export type PersonChoices = { countries: Country[]; today: string };

export function PersonFields({ values = {}, countries, today }: PersonChoices & { values?: Partial<PersonInput> }) {
  const [birthDate, setBirthDate] = useState(values.birthDate ?? "");
  const age = isBirthDate(birthDate, today) ? ageOn(today, birthDate) : null;
  return (
    <>
      <div className="field">
        <label htmlFor="names">Nombres</label>
        <input className="input capitals" id="names" name="names" autoComplete="given-name" autoCapitalize="characters" maxLength={60} required defaultValue={values.names} />
      </div>
      <div className="field">
        <label htmlFor="surnames">Apellidos</label>
        <input className="input capitals" id="surnames" name="surnames" autoComplete="family-name" autoCapitalize="characters" maxLength={60} required defaultValue={values.surnames} />
      </div>
      <div className="field">
        <label htmlFor="birth-date">Fecha de nacimiento</label>
        <input className="input" id="birth-date" name="birthDate" type="date" autoComplete="bday" min={OLDEST_BIRTH} max={today} required
          value={birthDate} onChange={(e) => setBirthDate(e.target.value)} aria-describedby="birth-help" />
        <p className="secondary" id="birth-help">{age === null ? "Con ella calculamos tu edad." : `Tienes ${age} ${age === 1 ? "año" : "años"}.`}</p>
      </div>
      <div className="field">
        <label htmlFor="country">País de origen</label>
        {/* Sending a form puts a select back to its first choice, so it is made again with the chosen one. */}
        <select className="input" id="country" name="country" key={values.country} autoComplete="country" required defaultValue={values.country ?? ""}>
          <option value="" disabled>Elige tu país</option>
          {countries.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="city">Ciudad de origen</label>
        <input className="input" id="city" name="city" autoComplete="off" autoCapitalize="words" maxLength={80} required defaultValue={values.city} aria-describedby="city-help" />
        <p className="secondary" id="city-help">Las demás personas no ven tu fecha de nacimiento ni de dónde eres.</p>
      </div>
    </>
  );
}

/** For whoever already has a user. */
export function PersonForm({ values, ...choices }: PersonChoices & { values: PersonInput | null }) {
  const [state, action, pending] = useActionState(savePerson, {} as PersonState);
  return (
    <form action={action}>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <PersonFields {...choices} values={state.person ?? values ?? undefined} />
      <button className="button" disabled={pending}>Guardar</button>
      <Link className="link" href={values ? "/mi-cuenta" : "/"}>{values ? "Cancelar" : "Ahora no"}</Link>
    </form>
  );
}
