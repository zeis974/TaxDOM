import { useId, useRef, useState } from "react"
import { InputContainer } from "@/components/Forms/Input/Input.styled"
import { useNomenclatureSearch } from "@/hooks/useNomenclatureSearch"
import { styled } from "@/panda/jsx"
import { token } from "@/panda/tokens"
import { SearchError } from "./NomenclatureAutocomplete.styled"

const Wrapper = styled("div", {
  base: {
    position: "relative",
  },
})

const SuggestionsBox = styled("ul", {
  base: {
    position: "absolute",
    zIndex: "100",
    top: "calc(100% + 4px)",
    left: "0",
    right: "0",
    background: "{colors.elevated}",
    border: "1px solid {colors.elevated}",
    borderRadius: "{radii.md}",
    boxShadow: "0 8px 24px {colors.shadow}",
    maxHeight: "240px",
    overflowY: "auto",
    listStyle: "none",
    padding: "{spacing.xs}",
    margin: "0",
    // Only the rows are dimmed: a translucent box would show the form behind it
    '&[data-stale="true"] > li': {
      opacity: "0.5",
      cursor: "default",
    },
  },
})

const SuggestionItem = styled("li", {
  base: {
    padding: "{spacing.sm} 12px",
    borderRadius: "6px",
    cursor: "pointer",
    display: "flex",
    alignItems: "baseline",
    gap: "{spacing.sm}",
    fontFamily: "{fonts.nativeFont}",
    '&:hover, &[data-highlighted="true"]': {
      background: "{colors.elevated}",
    },
  },
})

const SuggestionCode = styled("span", {
  base: {
    fontSize: "{fontSizes.label-md}",
    fontWeight: "700",
    fontVariantNumeric: "tabular-nums",
    background: "{colors.infoBg}",
    color: "{colors.infoFg}",
    padding: "2px 6px",
    borderRadius: "{radii.sm}",
    flexShrink: "0",
  },
})

const SuggestionDescription = styled("span", {
  base: {
    fontSize: "{fontSizes.label-md}",
    color: "{colors.foreground}",
    flex: "1",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
})

const ClearButton = styled("button", {
  base: {
    position: "absolute",
    right: "8px",
    top: "50%",
    transform: "translateY(-50%)",
    background: "none",
    border: "none",
    cursor: "pointer",
    color: "{colors.textMuted}",
    fontSize: "{fontSizes.body-md}",
    padding: "2px 4px",
    lineHeight: "1",
    "&:hover": {
      color: "{colors.foreground}",
    },
  },
})

interface NomenclatureAutocompleteProps {
  label: string
  hint?: string
  value: string
  onChange: (code: string, description: string) => void
  onClear?: () => void
  placeholder?: string
  disabled?: boolean
}

export default function NomenclatureAutocomplete({
  label,
  hint,
  value,
  onChange,
  onClear,
  placeholder = "Ex: 8517130000",
  disabled,
}: NomenclatureAutocompleteProps) {
  const id = useId()
  const [inputText, setInputText] = useState(value)
  const [open, setOpen] = useState(false)
  const [highlightedCode, setHighlightedCode] = useState("")
  const { suggestions, isStale, hasFailed } = useNomenclatureSearch(inputText)
  // The highlight follows its code, and falls back to the first row once it is gone
  const highlighted = Math.max(
    suggestions.findIndex((s) => s.code === highlightedCode),
    0,
  )
  const wrapperRef = useRef<HTMLDivElement>(null)
  // The text matching the code the parent holds. A ref, as picking a row blurs the input
  // before the next render
  const selectedText = useRef(value)

  const handleInput = (text: string) => {
    setInputText(text)
    setOpen(true)
    setHighlightedCode("")
    // Emptying the field removes the code
    if (!text) {
      selectedText.current = ""
      onClear?.()
      onChange("", "")
    }
  }

  const handleSelect = (code: string, description: string) => {
    selectedText.current = `[${code}] ${description}`
    setInputText(selectedText.current)
    onChange(code, description)
    setOpen(false)
  }

  const handleClear = () => {
    selectedText.current = ""
    setInputText("")
    onClear?.()
    onChange("", "")
    setOpen(false)
  }

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    // Switching window also blurs the input, which keeps the focus: the search stays
    if (document.activeElement !== e.currentTarget) setInputText(selectedText.current)
    setTimeout(() => setOpen(false), 200)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Without a row to pick, Enter must not submit the form with a text that was not picked
    if (e.key === "Enter" && inputText !== selectedText.current) {
      if (!open || suggestions.length === 0) e.preventDefault()
    }
    if (!open) return
    // Enter must neither pick from the previous list nor submit the form
    if (e.key === "Enter" && isStale) {
      e.preventDefault()
      return
    }
    if (suggestions.length === 0) return
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setHighlightedCode(suggestions[Math.min(highlighted + 1, suggestions.length - 1)].code)
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setHighlightedCode(suggestions[Math.max(highlighted - 1, 0)].code)
    } else if (e.key === "Enter") {
      e.preventDefault()
      const item = suggestions[highlighted]
      if (item) handleSelect(item.code, item.description)
    } else if (e.key === "Escape") {
      setOpen(false)
    }
  }

  return (
    <InputContainer>
      <label htmlFor={id}>{label}</label>
      <Wrapper ref={wrapperRef}>
        <input
          id={id}
          type="text"
          placeholder={placeholder}
          value={inputText}
          autoComplete="off"
          disabled={disabled}
          onChange={(e) => handleInput(e.target.value)}
          onFocus={() => inputText.length >= 2 && setOpen(true)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          style={{ paddingRight: inputText ? "28px" : undefined }}
        />
        {inputText && (
          <ClearButton type="button" onClick={handleClear} tabIndex={-1} aria-label="Effacer">
            ×
          </ClearButton>
        )}
        {open && suggestions.length > 0 && (
          <SuggestionsBox role="listbox" data-stale={isStale} aria-busy={isStale}>
            {suggestions.map((s, i) => (
              <SuggestionItem
                key={s.code}
                role="option"
                data-highlighted={i === highlighted ? "true" : "false"}
                onMouseDown={(e) => {
                  // Keeps the focus, so the list stays open until it is up to date
                  if (isStale) e.preventDefault()
                  else handleSelect(s.code, s.description)
                }}
              >
                <SuggestionCode>{s.code}</SuggestionCode>
                <SuggestionDescription title={s.description}>{s.description}</SuggestionDescription>
              </SuggestionItem>
            ))}
          </SuggestionsBox>
        )}
        {open && hasFailed && suggestions.length === 0 ? (
          <SuggestionsBox as="div">
            <SearchError role="alert">La recherche a échoué</SearchError>
          </SuggestionsBox>
        ) : null}
      </Wrapper>
      {hint && (
        <span style={{ fontSize: "11px", color: token("colors.textMuted"), marginTop: "4px" }}>
          {hint}
        </span>
      )}
    </InputContainer>
  )
}
