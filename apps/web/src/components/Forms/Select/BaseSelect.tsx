"use client"

import { useVirtualizer } from "@tanstack/react-virtual"
import type { SelectOption } from "@taxdom/types"
import { useOutsideClick } from "@taxdom/ui/hooks"
import { AnimatePresence } from "motion/react"
import {
  type InputHTMLAttributes,
  type KeyboardEvent,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
} from "react"
import { InputBox, InputContainer } from "@/components/Forms/Input/Input.styled"
import { ChevronIcon } from "@/components/Icons"
import CountryFlag from "@/components/ui/CountryFlag"
import { useScrollToActiveOption } from "@/hooks/useScrollToActiveOption"
import { useSelectInputValue } from "@/hooks/useSelectInputValue"
import { useSelectSearch } from "@/hooks/useSelectSearch"
import { Chevron, LoadingCircle, NoResults, Option, Options, Popover } from "./Select.styled"

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

type NativeInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "onChange" | "value" | "defaultValue" | "children" | "role"
>

export interface BaseSelectProps extends NativeInputProps {
  id?: string
  name?: string
  label: string
  placeholder?: string
  options: SelectOption[]
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  onFocus?: () => void
  onSearch?: (query: string) => Promise<SelectOption[]>
  searchDebounceMs?: number
  searchMinChars?: number
  loading?: boolean
  errors?: string[]
  disabled?: boolean
  required?: boolean
  noResultsMessage?: string
}

interface OptionsListProps {
  options: SelectOption[]
  listboxId: string
  activeIndex: number
  selectedIndex: number
  onSelect: (option: SelectOption) => void
  /** Left out when hovering must not decide what Enter picks. */
  onHover?: (index: number) => void
}

const optionHeight = 40
const maxVisibleOptions = 6
const defaultSearchMinChars = 2
const defaultSearchDebounceMs = 300

const optionValue = (option: SelectOption) => option.value ?? option.name

/** True when the name, or one of its words, starts with what was typed. */
const matches = (option: SelectOption, typed: string) => {
  const name = normalize(option.name)
  return name.startsWith(typed) || name.split(/[\s'-]+/).some((word) => word.startsWith(typed))
}

/** The option whose whole name was typed, if any. */
const findByName = (options: SelectOption[], text: string) => {
  const typed = normalize(text.trim())
  return options.find((option) => normalize(option.name) === typed)
}

function OptionsList({
  options,
  listboxId,
  activeIndex,
  selectedIndex,
  onSelect,
  onHover,
}: OptionsListProps) {
  const listRef = useRef<HTMLUListElement>(null)

  const virtualizer = useVirtualizer({
    count: options.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => optionHeight,
    overscan: 5,
  })

  useScrollToActiveOption(virtualizer, activeIndex, options)

  return (
    <Options
      ref={listRef}
      id={listboxId}
      role="listbox"
      aria-label="Suggestions"
      style={{ height: Math.min(options.length, maxVisibleOptions) * optionHeight }}
    >
      <div style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map(({ index, size, start }) => {
          const option = options[index]
          return (
            <Option
              key={optionValue(option)}
              id={`${listboxId}-option-${index}`}
              role="option"
              aria-selected={index === selectedIndex}
              data-active={index === activeIndex}
              data-available={option.available}
              data-css-hover={!onHover}
              onMouseMove={onHover && (() => onHover(index))}
              onClick={() => onSelect(option)}
              style={{ height: size, transform: `translateY(${start}px)` }}
            >
              {option.flag ? <CountryFlag code={option.flag} /> : null}
              <span>{option.name}</span>
            </Option>
          )
        })}
      </div>
    </Options>
  )
}

export default function BaseSelect({
  id: idProp,
  name,
  label,
  placeholder,
  options = [],
  value,
  onChange,
  onBlur,
  onFocus,
  onSearch,
  searchDebounceMs = defaultSearchDebounceMs,
  searchMinChars = defaultSearchMinChars,
  loading,
  errors = [],
  disabled,
  required,
  noResultsMessage,
  ...inputProps
}: BaseSelectProps) {
  const reactId = useId()
  const inputId = idProp ?? name ?? reactId
  const listboxId = `${inputId}-listbox`

  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const keepSelection = useRef(false)

  const isSearchMode = Boolean(onSearch)

  // Until the options are loaded, the value is shown rather than an empty field
  const selectedText = isSearchMode
    ? value
    : (options.find((option) => optionValue(option) === value)?.name ?? value)

  const [isOpen, setIsOpen] = useState(false)
  // Every option is listed until something is typed, so opening the list always offers a choice
  const [isFiltering, setIsFiltering] = useState(false)
  const [inputValue, setInputValue] = useSelectInputValue(selectedText)
  const [activeIndex, setActiveIndex] = useState(-1)

  const {
    results: searchResults,
    loading: searchLoading,
    error: searchError,
  } = useSelectSearch(inputValue, {
    onSearch,
    enabled: isSearchMode && isOpen,
    debounceMs: searchDebounceMs,
    minChars: searchMinChars,
  })

  const filteredOptions = useMemo(() => {
    if (isSearchMode) return searchResults
    if (!isFiltering || !inputValue) return options
    const typed = normalize(inputValue.trim())
    // "Niger" comes before "Nigeria": the name typed in full is the one Enter picks
    const exact = findByName(options, inputValue)
    return options
      .filter((option) => matches(option, typed))
      .sort((a, b) => Number(b === exact) - Number(a === exact))
  }, [isSearchMode, isFiltering, options, inputValue, searchResults])

  const selectedIndex = filteredOptions.findIndex((option) => optionValue(option) === value)

  // A search suggestion may only resemble the typed text: Enter must not swap them unasked
  const defaultIndex = isSearchMode ? -1 : 0

  // An arrow pick points into one list of results: it must not carry over to the next one
  const [listedResults, setListedResults] = useState(searchResults)
  if (listedResults !== searchResults) {
    setListedResults(searchResults)
    setActiveIndex(-1)
  }

  const openListbox = useCallback(() => {
    setIsOpen(true)
    setActiveIndex(isSearchMode ? -1 : Math.max(selectedIndex, 0))
  }, [isSearchMode, selectedIndex])

  const closeListbox = useCallback(() => {
    setIsOpen(false)
    setIsFiltering(false)
    setActiveIndex(-1)
  }, [])

  const selectOption = useCallback(
    (option: SelectOption) => {
      onChange(optionValue(option))
      setInputValue(option.name)
      closeListbox()
    },
    [onChange, setInputValue, closeListbox],
  )

  useOutsideClick(containerRef, closeListbox)

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value
    setInputValue(newValue)
    setIsOpen(true)
    setIsFiltering(true)
    setActiveIndex(defaultIndex)
    if (isSearchMode || newValue === "") onChange(newValue)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault()
      if (e.key === "ArrowDown") openListbox()
      else closeListbox()
      return
    }

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      if (!isOpen) {
        openListbox()
        return
      }
      setActiveIndex((prev) => {
        const max = filteredOptions.length - 1
        if (max < 0) return -1
        if (e.key === "ArrowDown") return prev >= max ? 0 : prev + 1
        return prev <= 0 ? max : prev - 1
      })
      return
    }

    if (e.key === "Home" && isOpen) {
      e.preventDefault()
      setActiveIndex(0)
      return
    }

    if (e.key === "End" && isOpen) {
      e.preventDefault()
      setActiveIndex(filteredOptions.length - 1)
      return
    }

    if (e.key === "Enter") {
      // While a search runs, the list still answers the previous one
      const isListed = activeIndex >= 0 && activeIndex < filteredOptions.length
      if (isOpen && isListed && !searchLoading) {
        e.preventDefault()
        selectOption(filteredOptions[activeIndex])
      } else if (isSearchMode) {
        // Free text submits the form, as in any other field
        closeListbox()
      } else {
        e.preventDefault()
        openListbox()
      }
      return
    }

    if (e.key === "Escape") {
      e.preventDefault()
      closeListbox()
    }
  }

  const handleBlur = () => {
    closeListbox()
    if (!isSearchMode && inputValue !== selectedText) {
      // A name typed in full needs no pick in the list. Only now: "Niger" may start "Nigeria"
      const typed = findByName(options, inputValue)
      if (typed) onChange(optionValue(typed))
      // A name left unfinished would hide the value that is actually submitted
      setInputValue(typed?.name ?? selectedText)
    }
    onBlur?.()
  }

  const startPicking = (input: HTMLInputElement) => {
    openListbox()
    // Typing replaces the selected name instead of adding to it
    if (!isSearchMode) input.select()
  }

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    startPicking(e.currentTarget)
    onFocus?.()
  }

  const handleClick = (e: React.MouseEvent<HTMLInputElement>) => {
    if (!isOpen) startPicking(e.currentTarget)
  }

  // Safari drops the selection made on focus when the mouse button comes back up. Only the press
  // that gives the focus keeps it: on the next ones, the click places the caret
  const handleMouseDown = (e: React.MouseEvent) => {
    keepSelection.current = !isSearchMode && document.activeElement !== e.currentTarget
  }

  const handleMouseUp = (e: React.MouseEvent) => {
    if (keepSelection.current) e.preventDefault()
    keepSelection.current = false
  }

  // Keeps the focus in the input while an option or the scrollbar is clicked
  const keepFocus = (e: React.MouseEvent) => e.preventDefault()

  const activeOptionId =
    isOpen && activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined

  const hasOptions = filteredOptions.length > 0
  const showNoResults =
    !hasOptions &&
    !searchLoading &&
    !searchError &&
    !!noResultsMessage &&
    isFiltering &&
    inputValue.length >= (isSearchMode ? searchMinChars : 1)

  return (
    <InputContainer ref={containerRef}>
      <label htmlFor={inputId}>
        {label}
        {errors.length > 0 ? <span>{errors.join(", ")}</span> : null}
        {isSearchMode && isOpen && searchError ? <span>{searchError}</span> : null}
      </label>
      <InputBox data-unit={!isSearchMode || Boolean(loading || searchLoading)}>
        <input
          {...inputProps}
          ref={inputRef}
          id={inputId}
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-required={required}
          aria-invalid={errors.length > 0}
          onChange={handleInputChange}
          onBlur={handleBlur}
          onFocus={handleFocus}
          onClick={handleClick}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          value={inputValue}
          disabled={disabled}
          required={required}
        />
        {/* The text shown is a name, the form posts the value */}
        {name ? <input type="hidden" name={name} value={value} disabled={disabled} /> : null}
        {loading || searchLoading ? (
          <LoadingCircle />
        ) : isSearchMode ? null : (
          <Chevron aria-hidden="true" data-open={isOpen}>
            <ChevronIcon />
          </Chevron>
        )}
      </InputBox>
      <AnimatePresence>
        {isOpen && (hasOptions || showNoResults) ? (
          <Popover
            initial={{ y: -4, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onMouseDown={keepFocus}
          >
            {hasOptions ? (
              <OptionsList
                options={filteredOptions}
                listboxId={listboxId}
                activeIndex={activeIndex}
                selectedIndex={selectedIndex}
                onSelect={selectOption}
                onHover={isSearchMode ? undefined : setActiveIndex}
              />
            ) : (
              <NoResults role="status">{noResultsMessage}</NoResults>
            )}
          </Popover>
        ) : null}
      </AnimatePresence>
    </InputContainer>
  )
}
