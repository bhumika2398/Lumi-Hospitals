/** Blood tubes that get a label. Everything else (urine, semen, CSF, capillary blood...) goes in its own container. */
export const TUBE_TYPES = ["Serum", "EDTA Whole Blood", "Fluoride Plasma", "Citrate Plasma", "Whole blood", "Blood"]
/** A bill never prints more than this many tube labels, however many tests it has. */
export const MAX_TUBES = 4

/** The sample IDs to print a label for: one per blood tube, at most four. */
export function labelSampleIds(rows: { sampleId: string; sampleType: string }[]): string[] {
  const all = [...new Set(rows.map((r) => r.sampleId))]
  const tubes = [...new Set(rows.filter((r) => TUBE_TYPES.includes(r.sampleType)).map((r) => r.sampleId))]
  return (tubes.length ? tubes : all).slice(0, MAX_TUBES)
}
