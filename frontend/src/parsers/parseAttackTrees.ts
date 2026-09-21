/**
 * Attack tree parser.
 * 
 * Each attack tree file (e.g. attack-trees/s-1-attack-tree.md) contains
 * a single mermaid code block. We extract the raw mermaid source and
 * key it by the finding ID derived from the filename.
 */

export function filenameToFindingId(filename: string): string {
  // Strip .md extension (case-insensitive)
  let base = filename.replace(/\.md$/i, '')
  // Strip -attack-tree suffix if present (case-insensitive)
  base = base.replace(/-attack-tree$/i, '')
  return base.toUpperCase()
}

export function extractMermaidSource(content: string): string {
  const match = /```mermaid\n([\s\S]*?)```/.exec(content)
  return match ? match[1].trim() : content.trim()
}

