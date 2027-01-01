import { useQuery } from "@tanstack/react-query"
import { type NavigateOptions, useNavigate } from "@tanstack/react-router"
import { formatName } from "@taxdom/types"
import { type KeyboardEvent, type ReactNode, useCallback, useId, useRef, useState } from "react"
import { formatHsCode } from "@/components/Dashboard/CustomsTree/format"
import { CategoriesIcon, ProductsIcon, SearchIcon } from "@/components/Icons"
import { api } from "@/lib/api"
import { countOf } from "@/lib/format"
import { normalize } from "@/lib/normalize"
import { allProductsQuery } from "@/lib/products"
import { allItems } from "./navItems"
import { Empty, Field, Palette, Result, Results } from "./SearchPalette.styled"

/** Enough for every product of a customs heading, while a single letter stays quick to show. */
const MAX_PER_KIND = 40

interface Entry {
  key: string
  icon: ReactNode
  label: string
  hint: string
  link: NavigateOptions
  /** Searched along with the label. */
  keywords?: string
}

const pages: Entry[] = allItems.map(({ to, icon, label }) => ({
  key: to,
  icon,
  label,
  hint: "Page",
  link: { to },
}))

/** Entries holding every word, those starting with the text first. */
function findEntries(entries: Entry[], text: string) {
  const start = normalize(text.trim())
  const words = start.split(/\s+/)
  const startsWith = (entry: Entry) => Number(normalize(entry.label).startsWith(start))

  return entries
    .filter(({ label, keywords = "" }) => {
      const content = normalize(`${label} ${keywords}`)
      return words.every((word) => content.includes(word))
    })
    .sort((a, b) => startsWith(b) - startsWith(a))
    .slice(0, MAX_PER_KIND)
}

const scrollIntoView = (element: HTMLElement | null) =>
  element?.scrollIntoView({ block: "nearest" })

/** Goes to a page, a category or a product by its name. Mounted while it is open. */
export default function SearchPalette({ onClose }: { onClose: () => void }) {
  const listId = useId()
  const navigate = useNavigate()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)

  const products = useQuery(allProductsQuery)
  const categories = useQuery(api.categories.index.queryOptions({}))

  const entries = text.trim()
    ? [
        ...findEntries(pages, text),
        ...findEntries(
          (categories.data ?? []).map((category) => ({
            key: category.categoryID,
            icon: <CategoriesIcon />,
            label: formatName(category.categoryName),
            hint: `Catégorie · ${countOf(category.relatedProducts, "produit")}`,
            link: { to: "/categories", search: { q: formatName(category.categoryName) } },
          })),
          text,
        ),
        ...findEntries(
          (products.data ?? []).map((product) => ({
            key: product.productID,
            icon: <ProductsIcon />,
            label: formatName(product.productName),
            hint: product.nomenclatureCode
              ? formatHsCode(product.nomenclatureCode)
              : "Sans code SH",
            link: { to: "/products", search: { q: formatName(product.productName) } },
            keywords: [
              product.nomenclatureCode,
              product.nomenclatureCode && formatHsCode(product.nomenclatureCode),
            ].join(" "),
          })),
          text,
        ),
      ]
    : pages

  // Stable, or a render between the closing and the unmounting would open it again
  const openDialog = useCallback((dialog: HTMLDialogElement | null) => {
    dialogRef.current = dialog
    dialog?.showModal()
  }, [])

  // Closing gives the focus back to where it was, which removing the dialog would not
  const close = () => dialogRef.current?.close()

  const pick = ({ link }: Entry) => {
    close()
    navigate(link)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const last = entries.length - 1
    if (e.key === "ArrowDown") setActiveIndex(activeIndex >= last ? 0 : activeIndex + 1)
    else if (e.key === "ArrowUp") setActiveIndex(activeIndex <= 0 ? last : activeIndex - 1)
    else if (e.key === "Enter" && entries[activeIndex]) pick(entries[activeIndex])
    else return
    e.preventDefault()
  }

  // Said below the results too: a partial list must not pass for the whole catalogue
  const catalogueStatus =
    products.isLoading || categories.isLoading
      ? "Chargement…"
      : products.isError || categories.isError
        ? "Le catalogue n'a pas pu être chargé."
        : null
  const status =
    (text.trim() && catalogueStatus) ||
    (entries.length === 0 ? `Rien ne correspond à « ${text.trim()} ».` : null)

  return (
    <Palette
      ref={openDialog}
      aria-label="Rechercher"
      onClose={onClose}
      // The content covers the whole dialog: only its backdrop is left to click
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <Field>
        <SearchIcon />
        <input
          type="text"
          role="combobox"
          autoComplete="off"
          aria-label="Page, catégorie, produit ou code SH"
          aria-autocomplete="list"
          aria-expanded={entries.length > 0}
          aria-controls={listId}
          aria-activedescendant={entries[activeIndex] ? `${listId}-${activeIndex}` : undefined}
          placeholder="Page, catégorie, produit ou code SH"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setActiveIndex(0)
          }}
          onKeyDown={handleKeyDown}
        />
      </Field>
      {entries.length > 0 ? (
        <Results id={listId} role="listbox" aria-label="Résultats">
          {entries.map((entry, index) => (
            <Result
              key={entry.key}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              data-active={index === activeIndex}
              ref={index === activeIndex ? scrollIntoView : undefined}
              onMouseMove={() => setActiveIndex(index)}
              onClick={() => pick(entry)}
            >
              {entry.icon}
              <span>{entry.label}</span>
              <small>{entry.hint}</small>
            </Result>
          ))}
        </Results>
      ) : null}
      {status ? <Empty role="status">{status}</Empty> : null}
    </Palette>
  )
}
