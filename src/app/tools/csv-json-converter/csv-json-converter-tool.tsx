"use client";

import { useState, useCallback } from "react";
import {
  Trash2,
  Download,
  Upload,
  ShieldCheck,
  ArrowRightLeft,
  Sparkles,
  FileSpreadsheet,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useTheme } from "@/components/theme-provider";
import Editor from "@monaco-editor/react";
import {
  WorkbenchShell,
  WorkbenchToolbar,
  WorkbenchPanel,
  WorkbenchCopyButton,
  WorkbenchError,
  WorkbenchAbout,
  Stat,
} from "@/components/workbench";

type ConversionMode = "csv-to-json" | "json-to-csv";
type DelimiterType = "," | ";" | "\t" | "|";

function parseCsv(csv: string, delimiter: string): Record<string, string>[] {
  const lines = csv.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length < 2) {
    throw new Error("CSV must have a header row and at least one data row.");
  }

  const parseRow = (row: string, delim: string): string[] => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < row.length; i++) {
      const char = row[i];

      if (inQuotes) {
        if (char === '"') {
          if (i + 1 < row.length && row[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          current += char;
        }
      } else {
        if (char === '"') {
          inQuotes = true;
        } else if (char === delim) {
          result.push(current);
          current = "";
        } else {
          current += char;
        }
      }
    }
    result.push(current);
    return result;
  };

  const headers = parseRow(lines[0], delimiter);
  const data: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const row = parseRow(lines[i], delimiter);
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = row[idx] ?? "";
    });
    data.push(obj);
  }

  return data;
}

function jsonToCsv(json: Record<string, unknown>[], delimiter: string): string {
  if (!Array.isArray(json) || json.length === 0) {
    throw new Error("JSON must be a non-empty array of objects.");
  }

  const firstItem = json[0];
  if (typeof firstItem !== "object" || firstItem === null || Array.isArray(firstItem)) {
    throw new Error("Each item in the JSON array must be a flat object.");
  }

  const headers = Object.keys(firstItem);

  const escapeField = (value: unknown): string => {
    const str = String(value);
    if (str.includes(delimiter) || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = json.map((item) =>
    headers.map((header) => escapeField(item[header])).join(delimiter)
  );

  return [headers.join(delimiter), ...rows].join("\n");
}

export function CsvJsonConverterTool() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [mode, setMode] = useState<ConversionMode>("csv-to-json");
  const [delimiter, setDelimiter] = useState<DelimiterType>(",");
  const [rowCount, setRowCount] = useState<number | null>(null);
  const { resolvedTheme } = useTheme();

  const handleConvert = useCallback(
    (value: string, conversionMode: ConversionMode = mode, delim: DelimiterType = delimiter) => {
      setError("");
      setRowCount(null);

      if (!value.trim()) {
        setOutput("");
        return;
      }

      try {
        if (conversionMode === "csv-to-json") {
          const result = parseCsv(value, delim);
          setRowCount(result.length);
          setOutput(JSON.stringify(result, null, 2));
        } else {
          const parsed = JSON.parse(value);
          const result = jsonToCsv(parsed, delim);
          setRowCount(parsed.length);
          setOutput(result);
        }
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : "Conversion failed.";
        setError(message);
        setOutput("");
        setRowCount(null);
      }
    },
    [mode, delimiter]
  );

  const handleInputChange = (value: string) => {
    setInput(value);
    if (!value.trim()) {
      setOutput("");
      setError("");
      setRowCount(null);
    }
  };

  const handleClear = () => {
    setInput("");
    setOutput("");
    setError("");
    setRowCount(null);
  };

  const handleDownload = () => {
    if (!output) return;
    const isCsv = mode === "json-to-csv";
    const ext = isCsv ? "csv" : "json";
    const mimeType = isCsv ? "text/csv" : "application/json";
    const blob = new Blob([output], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `converted.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = () => {
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = mode === "csv-to-json" ? ".csv,.tsv,.txt" : ".json,.txt";
    fileInput.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = evt.target?.result as string;
        setInput(text);
        handleConvert(text);
      };
      reader.readAsText(file);
    };
    fileInput.click();
  };

  const handleSwapMode = () => {
    const newMode: ConversionMode = mode === "csv-to-json" ? "json-to-csv" : "csv-to-json";
    setMode(newMode);
    // If there's output, swap it to input
    if (output) {
      setInput(output);
      setOutput("");
      setError("");
      setRowCount(null);
    }
  };

  const sampleCsv = `name,email,age,city
John Doe,john@example.com,30,New York
Jane Smith,jane@example.com,25,San Francisco
Bob Wilson,bob@example.com,35,Chicago`;

  const sampleJson = `[
  { "name": "John Doe", "email": "john@example.com", "age": 30, "city": "New York" },
  { "name": "Jane Smith", "email": "jane@example.com", "age": 25, "city": "San Francisco" },
  { "name": "Bob Wilson", "email": "bob@example.com", "age": 35, "city": "Chicago" }
]`;

  const handleLoadSample = () => {
    const sample = mode === "csv-to-json" ? sampleCsv : sampleJson;
    setInput(sample);
    handleConvert(sample);
  };

  const editorOptions = {
    minimap: { enabled: false },
    lineNumbers: "on" as const,
    folding: true,
    fontSize: 13,
    fontFamily: "var(--font-jetbrains-mono), monospace",
    scrollBeyondLastLine: false,
    wordWrap: "on" as const,
    automaticLayout: true,
    renderLineHighlight: "all" as const,
    tabSize: 2,
    scrollbar: {
      verticalScrollbarSize: 6,
      horizontalScrollbarSize: 6,
    },
  };

  const monacoTheme = resolvedTheme === "dark" ? "vs-dark" : "light";

  const inputLanguage = mode === "csv-to-json" ? "plaintext" : "json";
  const outputLanguage = mode === "csv-to-json" ? "json" : "plaintext";

  return (
    <WorkbenchShell
      title="CSV ↔ JSON Converter"
      description="Convert between CSV and JSON formats with support for custom delimiters"
      icon={FileSpreadsheet}
      badges={
        <>
          <Badge variant="secondary" className="gap-1">
            <ShieldCheck className="size-3" />
            100% client-side
          </Badge>
          <Stat label="Input" value={input.length.toLocaleString()} />
          <Stat label="Output" value={output.length.toLocaleString()} />
        </>
      }
      toolbar={
        <WorkbenchToolbar
          left={
            <>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground whitespace-nowrap">Mode:</Label>
                <div className="flex rounded-lg border border-border bg-muted/30 p-0.5">
                  <button
                    onClick={() => {
                      setMode("csv-to-json");
                      setOutput("");
                      setError("");
                      setRowCount(null);
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                      mode === "csv-to-json"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    CSV → JSON
                  </button>
                  <button
                    onClick={() => {
                      setMode("json-to-csv");
                      setOutput("");
                      setError("");
                      setRowCount(null);
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                      mode === "json-to-csv"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    JSON → CSV
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground whitespace-nowrap">Delimiter:</Label>
                <div className="flex rounded-lg border border-border bg-muted/30 p-0.5">
                  {([",", ";", "\t", "|"] as DelimiterType[]).map((d) => (
                    <button
                      key={d}
                      onClick={() => setDelimiter(d)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                        delimiter === d
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {d === "," ? "Comma" : d === ";" ? "Semicolon" : d === "\t" ? "Tab" : "Pipe"}
                    </button>
                  ))}
                </div>
              </div>
            </>
          }
          right={
            <>
              <Button
                variant="ghost"
                size="xs"
                onClick={handleLoadSample}
                className="text-xs text-[#c5030c] hover:text-[#c5030c] gap-1 h-6 px-1.5"
              >
                <Sparkles className="size-3" />
                Load sample
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleFileUpload}
                title={`Upload ${mode === "csv-to-json" ? "CSV" : "JSON"} file`}
                aria-label={`Upload ${mode === "csv-to-json" ? "CSV" : "JSON"} file`}
              >
                <Upload className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleClear}
                title="Clear all"
                aria-label="Clear all"
                disabled={!input && !output}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </>
          }
        />
      }
      footerNote={
        <WorkbenchAbout
          title="About CSV ↔ JSON Conversion"
          columns={[
            [
              "CSV to JSON",
              "Turns tabular CSV into a JSON array of objects; the first row becomes the keys.",
            ],
            [
              "JSON to CSV",
              "Flattens a JSON array of objects into CSV; keys become headers, values are quoted when needed.",
            ],
            [
              "Delimiters",
              "Comma, semicolon, tab, or pipe — handy for regional formats like European semicolon CSVs.",
            ],
            [
              "Security & privacy",
              "Conversion runs entirely in your browser. No data is sent to any server.",
            ],
          ]}
        />
      }
    >
      <div className="grid gap-3 xl:gap-4 lg:grid-cols-2 items-start">
        <WorkbenchPanel
          title={mode === "csv-to-json" ? "CSV Input" : "JSON Input"}
          meta={`${input.length.toLocaleString()} chars`}
        >
          <div className="h-[clamp(280px,42vh,480px)] overflow-hidden rounded-lg border border-border bg-background">
            <Editor
              height="100%"
              language={inputLanguage}
              theme={monacoTheme}
              value={input}
              onChange={(val) => handleInputChange(val || "")}
              options={editorOptions}
              loading={
                <div className="flex h-full items-center justify-center gap-2 bg-muted/10 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin text-[#c5030c]" />
                  Loading Editor...
                </div>
              }
            />
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            <Button
              variant="outline"
              size="xs"
              onClick={() => handleConvert(input)}
              disabled={!input.trim()}
              className="text-xs hover:border-[#c5030c]/30 hover:text-[#c5030c]"
            >
              <ArrowRightLeft className="size-3 mr-1" />
              Convert
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={handleSwapMode}
              disabled={!output}
              className="text-xs"
            >
              <ArrowRightLeft className="size-3 mr-1" />
              Swap (use output as input)
            </Button>
          </div>
        </WorkbenchPanel>

        <WorkbenchPanel
          title={mode === "csv-to-json" ? "JSON Output" : "CSV Output"}
          meta={`${output.length.toLocaleString()} chars`}
          actions={
            output ? (
              <>
                {rowCount !== null && (
                  <Badge
                    variant="secondary"
                    className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] px-1.5 py-0"
                  >
                    {rowCount} {rowCount === 1 ? "row" : "rows"}
                  </Badge>
                )}
                <WorkbenchCopyButton text={output} label="output" className="size-6" />
                <Button
                  variant="secondary"
                  size="icon-xs"
                  onClick={handleDownload}
                  title={`Download ${mode === "csv-to-json" ? "JSON" : "CSV"} file`}
                  aria-label={`Download ${mode === "csv-to-json" ? "JSON" : "CSV"} file`}
                >
                  <Download className="size-3" />
                </Button>
              </>
            ) : undefined
          }
        >
          <div className="h-[clamp(280px,42vh,480px)] overflow-hidden rounded-lg border border-border bg-background">
            <Editor
              height="100%"
              language={outputLanguage}
              theme={monacoTheme}
              value={output}
              options={{
                ...editorOptions,
                readOnly: true,
                domReadOnly: true,
              }}
              loading={
                <div className="flex h-full items-center justify-center gap-2 bg-muted/10 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin text-[#c5030c]" />
                  Loading Editor...
                </div>
              }
            />
          </div>

          {error && <WorkbenchError title="Conversion Error" message={error} />}
        </WorkbenchPanel>
      </div>
    </WorkbenchShell>
  );
}
