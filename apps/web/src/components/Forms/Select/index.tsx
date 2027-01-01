"use client"

import { getErrorMessages } from "@/components/Forms/getErrorMessages"
import type { SelectFieldProps } from "@/components/Forms/types"
import { useFieldContext } from "@/hooks/formContext"

import BaseSelect from "./BaseSelect"

export default function SelectField({
  label,
  options = [],
  placeholder,
  loading,
  onFocus,
  onSearch,
  searchDebounceMs,
  searchMinChars,
  noResultsMessage = "Aucun résultat",
}: SelectFieldProps) {
  const field = useFieldContext<string>()

  return (
    <BaseSelect
      id={field.name}
      name={field.name}
      label={label}
      placeholder={placeholder}
      options={options}
      value={field.state.value ?? ""}
      onChange={field.handleChange}
      onBlur={field.handleBlur}
      onFocus={onFocus}
      onSearch={onSearch}
      searchDebounceMs={searchDebounceMs}
      searchMinChars={searchMinChars}
      loading={loading}
      errors={getErrorMessages(field.state.meta.errors)}
      noResultsMessage={noResultsMessage}
    />
  )
}
