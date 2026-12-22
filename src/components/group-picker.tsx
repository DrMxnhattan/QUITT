type Props = { groups: { id: string; name: string }[]; value: string | null; onChange: (groupId: string | null) => void };

export function GroupPicker({ groups, value, onChange }: Props) {
  if (groups.length === 0) return null;
  return (
    <fieldset className="field">
      <legend>Grupo</legend>
      <div className="chips">
        {[{ id: null, name: "Sin grupo" }, ...groups].map((group) => (
          <label key={group.id ?? "none"} className="chip">
            <input type="radio" name="group" checked={value === group.id} onChange={() => onChange(group.id)} />{group.name}
          </label>
        ))}
      </div>
      <p className="secondary">Quien participa en una cuenta del grupo puede ver todas.</p>
    </fieldset>
  );
}
