/** "1 produit", "9 produits" */
export const countOf = (count: number, singular: string, plural = `${singular}s`) =>
  `${count} ${count > 1 ? plural : singular}`
