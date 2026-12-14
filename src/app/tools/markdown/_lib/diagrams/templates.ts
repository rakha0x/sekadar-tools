export interface DiagramTemplate {
  id: string;
  group: string;
  title: string;
  code: string;
}

export const DIAGRAM_GROUPS = [
  "Mermaid",
  "PlantUML",
  "D2",
  "Graphviz",
  "Vega-Lite",
  "ABC notation",
  "WaveDrom",
  "Markmap",
] as const;

export type DiagramGroup = (typeof DIAGRAM_GROUPS)[number];

export const GROUP_FENCE: Record<string, string> = {
  Mermaid: "mermaid",
  PlantUML: "plantuml",
  D2: "d2",
  Graphviz: "graphviz",
  "Vega-Lite": "vega-lite",
  "ABC notation": "abc",
  WaveDrom: "wavedrom",
  Markmap: "markmap",
};

export const DIAGRAM_TEMPLATES: DiagramTemplate[] = [
  {
    id: "mermaid-flowchart",
    group: "Mermaid",
    title: "Flowchart",
    code: "flowchart TD\n  A[Start] --> B{Ready?}\n  B -- Yes --> C[Ship it]\n  B -- No --> D[Fix]\n  D --> B",
  },
  {
    id: "mermaid-sequence",
    group: "Mermaid",
    title: "Sequence diagram",
    code: "sequenceDiagram\n  participant U as User\n  participant S as Server\n  U->>S: Request\n  S-->>U: Response\n  S->>U: Log",
  },
  {
    id: "mermaid-gantt",
    group: "Mermaid",
    title: "Gantt chart",
    code: "gantt\n  title Project plan\n  dateFormat YYYY-MM-DD\n  section Discovery\n  Research :a1, 2026-01-05, 7d\n  section Build\n  Implement :after a1, 10d\n  Review :5d",
  },

  {
    id: "plantuml-sequence",
    group: "PlantUML",
    title: "Sequence diagram",
    code: "@startuml\nAlice -> Bob: Hello\nBob --> Alice: Hi there\n@enduml",
  },
  {
    id: "plantuml-class",
    group: "PlantUML",
    title: "Class diagram",
    code: "@startuml\nclass User {\n  +String name\n  +login()\n}\nclass Order\nUser \"1\" --> \"*\" Order : places\n@enduml",
  },
  {
    id: "plantuml-activity",
    group: "PlantUML",
    title: "Activity diagram",
    code: "@startuml\nstart\n:Receive request;\nif (valid?) then (yes)\n  :process;\nelse (no)\n  :reject;\nendif\nstop\n@enduml",
  },

  {
    id: "d2-flow",
    group: "D2",
    title: "Service flow",
    code: "client -> server: request\nserver -> database: query\ndatabase -> server: rows\nserver -> client: response",
  },
  {
    id: "d2-layers",
    group: "D2",
    title: "Architecture layers",
    code: "direction: right\nweb -> api\napi -> cache\napi -> database\ncache -> redis: backing",
  },
  {
    id: "d2-shapes",
    group: "D2",
    title: "Shapes",
    code: "start: {shape: circle}\nprocess: {shape: rectangle}\ndecision: {shape: diamond}\nstart -> process -> decision",
  },

  {
    id: "graphviz-digraph",
    group: "Graphviz",
    title: "Directed graph",
    code: "digraph G {\n  rankdir=LR;\n  a -> b -> c;\n  a -> c;\n}",
  },
  {
    id: "graphviz-tree",
    group: "Graphviz",
    title: "Tree",
    code: "graph G {\n  node [shape=box];\n  root -- left;\n  root -- right;\n  left -- leaf;\n}",
  },
  {
    id: "graphviz-labels",
    group: "Graphviz",
    title: "Labeled edges",
    code: "digraph G {\n  A -> B [label=\"1\"];\n  B -> C [label=\"2\"];\n  A -> C [label=\"3\"];\n}",
  },

  {
    id: "vega-bar",
    group: "Vega-Lite",
    title: "Bar chart",
    code: '{"$schema":"https://vega.github.io/schema/vega-lite/v6.json","data":{"values":[{"a":"A","b":28},{"a":"B","b":55},{"a":"C","b":43}]},"mark":"bar","encoding":{"x":{"field":"a","type":"nominal"},"y":{"field":"b","type":"quantitative"}}}',
  },
  {
    id: "vega-line",
    group: "Vega-Lite",
    title: "Line chart",
    code: '{"$schema":"https://vega.github.io/schema/vega-lite/v6.json","data":{"values":[{"x":1,"y":2},{"x":2,"y":5},{"x":3,"y":3},{"x":4,"y":8}]},"mark":"line","encoding":{"x":{"field":"x","type":"quantitative"},"y":{"field":"y","type":"quantitative"}}}',
  },
  {
    id: "vega-scatter",
    group: "Vega-Lite",
    title: "Scatter plot",
    code: '{"$schema":"https://vega.github.io/schema/vega-lite/v6.json","data":{"values":[{"x":1,"y":2},{"x":2,"y":1},{"x":3,"y":4},{"x":4,"y":3},{"x":5,"y":5}]},"mark":"point","encoding":{"x":{"field":"x","type":"quantitative"},"y":{"field":"y","type":"quantitative"}}}',
  },

  {
    id: "abc-scale",
    group: "ABC notation",
    title: "C major scale",
    code: "X:1\nT:C major scale\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c |",
  },
  {
    id: "abc-twinkle",
    group: "ABC notation",
    title: "Twinkle",
    code: "X:1\nT:Twinkle Twinkle\nM:4/4\nL:1/4\nK:C\nC C G G | A A G2 | F F E E | D D C2 |",
  },
  {
    id: "abc-jig",
    group: "ABC notation",
    title: "Jig",
    code: "X:1\nT:Jig\nM:6/8\nL:1/8\nK:D\nDFA dfa | gfe dcB | AFA dAF | EFE D3 |",
  },

  {
    id: "wavedrom-bus",
    group: "WaveDrom",
    title: "Bus signals",
    code: '{ signal: [ { name: "clk", wave: "p......" }, { name: "bus", wave: "x.34.5x", data: "head body tail" } ] }',
  },
  {
    id: "wavedrom-lanes",
    group: "WaveDrom",
    title: "Two signals",
    code: '{ signal: [ { name: "A", wave: "01.0" }, { name: "B", wave: "0.1.0" } ] }',
  },
  {
    id: "wavedrom-data",
    group: "WaveDrom",
    title: "Labeled data",
    code: '{ signal: [ { name: "clk", wave: "p...." }, { name: "data", wave: "=.=.=", data: ["a", "b", "c"] } ] }',
  },

  {
    id: "markmap-project",
    group: "Markmap",
    title: "Project outline",
    code: "# Project\n## Goals\n- Ship\n- Iterate\n## Risks\n- Scope\n- Time",
  },
  {
    id: "markmap-nested",
    group: "Markmap",
    title: "Nested topics",
    code: "# Topic\n- Alpha\n  - A1\n  - A2\n- Beta\n  - B1",
  },
  {
    id: "markmap-stack",
    group: "Markmap",
    title: "Tech stack",
    code: "# Stack\n## Frontend\n- React\n- Tailwind\n## Backend\n- Workers\n- KV",
  },
];
