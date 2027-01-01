import { useSelector } from "@tanstack/react-form"
import { getErrorMessages } from "@/components/Forms/getErrorMessages"
import type { InputProps } from "@/components/Forms/types"
import { useFieldContext } from "@/hooks/formContext"

import { InputBox, InputContainer, Unit } from "./Input.styled"

export default function InputField({
  label,
  placeholder,
  type = "text",
  unit,
  disabled = false,
}: InputProps) {
  const field = useFieldContext<string | number>()
  const errors = getErrorMessages(useSelector(field.store, (state) => state.meta.errors))

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Number inputs keep an empty string while cleared so the field stays editable;
    // the schema reports it as an invalid price until a value is typed.
    const { value, valueAsNumber } = e.target
    field.handleChange(type === "number" && value !== "" ? valueAsNumber : value)
  }

  return (
    <InputContainer>
      <label htmlFor={field.name}>
        {label}
        {errors.length > 0 ? <span>{errors.join(", ")}</span> : null}
      </label>
      <InputBox data-unit={Boolean(unit)}>
        <input
          id={field.name}
          autoComplete="off"
          placeholder={placeholder}
          name={field.name}
          type={type}
          step={type === "number" ? "any" : undefined}
          inputMode={type === "number" ? "decimal" : undefined}
          value={field.state.value}
          disabled={disabled}
          aria-invalid={errors.length > 0}
          onBlur={field.handleBlur}
          onChange={handleChange}
        />
        {unit ? <Unit aria-hidden="true">{unit}</Unit> : null}
      </InputBox>
    </InputContainer>
  )
}
