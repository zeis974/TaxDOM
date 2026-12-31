import { useId } from "react"
import { Container, Legend, Option, Options } from "./Choice.styled"

interface ChoiceProps<T extends string> {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}

/** A few exclusive options, all visible at once. */
export default function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: ChoiceProps<T>) {
  const id = useId()

  return (
    <Container>
      <Legend id={id}>{label}</Legend>
      <Options role="radiogroup" aria-labelledby={id}>
        {options.map((option) => (
          <Option key={option.value}>
            <input
              type="radio"
              id={`${id}-${option.value}`}
              name={id}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <label htmlFor={`${id}-${option.value}`}>{option.label}</label>
          </Option>
        ))}
      </Options>
    </Container>
  )
}
