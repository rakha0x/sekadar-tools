export const welcomeMarkdown = `---
title: Welcome to Markdown
---

# Welcome to Markdown

A local-first Markdown editor that runs entirely in your browser. Your documents are stored on this device — no account needed.

## Key Features

- Live preview with GitHub-flavored Markdown
- Math typesetting, diagrams, and charts
- Syntax-highlighted code blocks
- Export to Markdown, HTML, PNG, and PDF
- Share snapshots and collaborate with Live Share

## Code with Syntax Highlighting

\`\`\`js
function greet(name) {
  return \`Hello, \${name}!\`;
}

console.log(greet("world"));
\`\`\`

## Mathematical Expressions

Inline math like $E=mc^2$ renders in the flow of text.

Display math:

$$
\\frac{d}{dx} e^x = e^x \\qquad \\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}
$$

## Diagrams

\`\`\`mermaid
flowchart TD
    A[Start] --> B{Ready?}
    B -->|Yes| C[Render]
    B -->|No| D[Edit]
    D --> B
\`\`\`

\`\`\`mermaid
sequenceDiagram
    Alice->>Bob: Hello Bob!
    Bob-->>Alice: Hi Alice!
\`\`\`

## Task List

- [x] Write some Markdown
- [ ] Try the preview
- [ ] Share a snapshot

## Tables

| Feature | Supported |
| ------- | --------- |
| GFM tables | Yes |
| Task lists | Yes |
| Footnotes | Yes |

<table>
<thead>
<tr><th colspan="2">Multi-row header</th></tr>
<tr><th>Left</th><th>Right</th></tr>
</thead>
<tbody>
<tr><td>a</td><td>b</td></tr>
</tbody>
</table>

## Text Formatting

~~strikethrough~~, **bold**, *italic*, ==highlight==, <u>underline</u>, H~2~O, x^2^, <kbd>Ctrl</kbd> + <kbd>C</kbd>, <abbr title="HyperText Markup Language">HTML</abbr>.

<div align="center">Centered text</div>

## Lists

- Item one
  - Nested item
    1. Numbered sub-item
    2. Another one
- Item two

## Links and Images

[Markdown Guide](https://www.markdownguide.org)

## Blockquote

> Stay hungry, stay foolish.

## Alerts

> [!NOTE]
> Useful information for readers.

> [!TIP]
> A helpful suggestion.

> [!IMPORTANT]
> Key information that needs attention.

> [!WARNING]
> Urgent information that needs attention.

> [!CAUTION]
> Advises about risks or negative outcomes.

## Footnote

Here is a statement with a footnote.[^1]

[^1]: This is the footnote text.

## Definition List

Term
: Definition of the term

## More Diagrams

\`\`\`graphviz
digraph { rankdir=LR; A -> B -> C; }
\`\`\`

\`\`\`d2
a -> b -> c
\`\`\`

\`\`\`vega-lite
{
  "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
  "data": { "values": [{ "x": 1, "y": 2 }, { "x": 2, "y": 5 }, { "x": 3, "y": 3 }] },
  "mark": "line",
  "encoding": { "x": { "field": "x", "type": "quantitative" }, "y": { "field": "y", "type": "quantitative" } }
}
\`\`\`

\`\`\`wavedrom
{ "signal": [{ "name": "clk", "wave": "p....." }] }
\`\`\`

\`\`\`markmap
# Root
## Branch A
## Branch B
\`\`\`

\`\`\`geojson
{ "type": "Point", "coordinates": [106.8, -6.2] }
\`\`\`

\`\`\`stl
solid cube
  facet normal 0 0 1
    outer loop
      vertex 0 0 1
      vertex 1 0 1
      vertex 1 1 1
    endloop
  endfacet
endsolid cube
\`\`\`

\`\`\`abc
X:1
M:4/4
K:C
CDEF GABc|
\`\`\`

\`\`\`plantuml
@startuml
Alice -> Bob: hello
@enduml
\`\`\`
`;
