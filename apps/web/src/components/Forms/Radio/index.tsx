import { useSelector } from "@tanstack/react-form"
import { useId } from "react"
import { getErrorMessages } from "@/components/Forms/getErrorMessages"
import type { RadioProps } from "@/components/Forms/types"
import { useFieldContext } from "@/hooks/formContext"

import { Container } from "./Radio.styled"

export default function RadioField({ label, options, disabled = false }: RadioProps) {
  const field = useFieldContext<string>()
  const labelId = useId()
  const errors = getErrorMessages(useSelector(field.store, (state) => state.meta.errors))

  return (
    <Container>
      <div>
        <span id={labelId}>
          {label}{" "}
          {errors.map((error) => (
            <span key={error}>{error}</span>
          ))}
        </span>
        <div role="radiogroup" aria-labelledby={labelId} aria-invalid={errors.length > 0}>
          {options.map((option: string) => (
            <div key={option}>
              <input
                type="radio"
                id={`${field.name}-${option}`}
                name={field.name}
                value={option}
                checked={field.state.value === option}
                onChange={() => {
                  field.setValue(option)
                  field.handleBlur()
                }}
                disabled={disabled}
              />
              <label htmlFor={`${field.name}-${option}`}>{option.toString()}</label>
            </div>
          ))}
        </div>
      </div>
    </Container>
  )
}
