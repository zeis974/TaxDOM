import { useSelector } from "@tanstack/react-form"
import { useId } from "react"
import { getErrorMessages } from "@/components/Forms/getErrorMessages"
import type { RadioProps } from "@/components/Forms/types"
import { useFieldContext } from "@/hooks/formContext"

import { Container, Legend, Option, Options } from "./Radio.styled"

export default function RadioField({ label, options, disabled = false }: RadioProps) {
  const field = useFieldContext<string>()
  const labelId = useId()
  const errors = getErrorMessages(useSelector(field.store, (state) => state.meta.errors))

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    field.setValue(e.target.value)
    field.handleBlur()
  }

  return (
    <Container>
      <Legend id={labelId}>
        {label}
        {errors.length > 0 ? <span>{errors.join(", ")}</span> : null}
      </Legend>
      <Options role="radiogroup" aria-labelledby={labelId} aria-invalid={errors.length > 0}>
        {options.map((option) => (
          <Option key={option}>
            <input
              type="radio"
              id={`${field.name}-${option}`}
              name={field.name}
              value={option}
              checked={field.state.value === option}
              onChange={handleChange}
              disabled={disabled}
            />
            <label htmlFor={`${field.name}-${option}`}>{option}</label>
          </Option>
        ))}
      </Options>
    </Container>
  )
}
