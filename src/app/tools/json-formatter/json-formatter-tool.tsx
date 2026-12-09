"use client";

import { useState, useCallback } from "react";
import {
  Trash2,
  Braces,
  Download,
  Upload,
  ShieldCheck,
  Minimize2,
  Maximize2,
  Code,
  FileJson,
  Sparkles,
  CheckCircle2,
  XCircle,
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

type IndentType = "2" | "4" | "tab";

export function JSONFormatterTool() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [indent, setIndent] = useState<IndentType>("2");
  const [autoFormat, setAutoFormat] = useState(true);
  const [isValid, setIsValid] = useState<boolean | null>(null);
  const [charCount, setCharCount] = useState({ input: 0, output: 0 });
  const { resolvedTheme } = useTheme();

  const getIndentValue = (type: IndentType) => {
    if (type === "2") return 2;
    if (type === "4") return 4;
    return "\t";
  };

  const handleTransform = useCallback(
    (value: string, operation: "beautify" | "minify" | "escape" | "unescape", indentType: IndentType = indent) => {
      setError("");
      setIsValid(null);

      if (!value.trim()) {
        setOutput("");
        setIsValid(null);
        setCharCount((prev) => ({ ...prev, output: 0 }));
        return;
      }

      try {
        let result = "";
        if (operation === "escape") {
          JSON.parse(value);
          result = JSON.stringify(value);
          setIsValid(true);
        } else if (operation === "unescape") {
          let parsedStr = value.trim();
          if (!parsedStr.startsWith('"')) {
            parsedStr = `"${parsedStr}"`;
          }
          const unescaped = JSON.parse(parsedStr);
          JSON.parse(unescaped);
          result = unescaped;
          setIsValid(true);
        } else {
          const parsed = JSON.parse(value);
          setIsValid(true);
          if (operation === "minify") {
            result = JSON.stringify(parsed);
          } else {
            result = JSON.stringify(parsed, null, getIndentValue(indentType));
          }
        }

        setOutput(result);
        setCharCount((prev) => ({ ...prev, output: result.length }));
      } catch (e) {
        const message = e instanceof Error ? e.message : "";
        setIsValid(false);
        setError(message || "Invalid JSON syntax.");
        setOutput("");
        setCharCount((prev) => ({ ...prev, output: 0 }));
      }
    },
    [indent]
  );

  const handleInputChange = (value: string) => {
    setInput(value);
    setCharCount((prev) => ({ ...prev, input: value.length }));
    if (!value.trim()) {
      setOutput("");
      setError("");
      setIsValid(null);
      setCharCount((prev) => ({ ...prev, output: 0 }));
      return;
    }
    if (autoFormat) {
      handleTransform(value, "beautify", indent);
    }
  };

  const handleManualBeautify = () => {
    handleTransform(input, "beautify");
  };

  const handleManualMinify = () => {
    handleTransform(input, "minify");
  };

  const handleEscape = () => {
    handleTransform(input, "escape");
  };

  const handleUnescape = () => {
    handleTransform(input, "unescape");
  };

  const handleClear = () => {
    setInput("");
    setOutput("");
    setError("");
    setIsValid(null);
    setCharCount({ input: 0, output: 0 });
  };

  const handleDownload = () => {
    if (!output) return;
    const isMinified = !output.includes("\n");
    const blob = new Blob([output], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = isMinified ? "minified.json" : "formatted.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = () => {
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".json,.txt";
    fileInput.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = evt.target?.result as string;
        setInput(text);
        setCharCount((prev) => ({ ...prev, input: text.length }));
        handleTransform(text, "beautify");
      };
      reader.readAsText(file);
    };
    fileInput.click();
  };

  const sampleJSON = `{
  "name": "SekadarTools",
  "version": "1.0.0",
  "description": "Free web-based client-side developer utility tools.",
  "active": true,
  "stats": {
    "downloads": 10240,
    "rating": 4.9
  },
  "tags": [
    "utility",
    "developer",
    "base64",
    "json-formatter"
  ]
}`;

  const handleLoadSample = () => {
    setInput(sampleJSON);
    setCharCount((prev) => ({ ...prev, input: sampleJSON.length }));
    handleTransform(sampleJSON, "beautify");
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
    tabSize: indent === "tab" ? 4 : parseInt(indent),
    insertSpaces: indent !== "tab",
    scrollbar: {
      verticalScrollbarSize: 6,
      horizontalScrollbarSize: 6,
    },
  };

  const monacoTheme = resolvedTheme === "dark" ? "vs-dark" : "light";

  return (
    <WorkbenchShell
      title="JSON Formatter"
      description="Format, beautify, minify, validate, and escape JSON data"
      icon={Braces}
      badges={
        <>
          <Badge variant="secondary" className="gap-1">
            <ShieldCheck className="size-3" />
            100% client-side
          </Badge>
          {isValid === true && (
            <Badge
              variant="secondary"
              className="gap-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            >
              <CheckCircle2 className="size-3" />
              Valid JSON
            </Badge>
          )}
          {isValid === false && (
            <Badge
              variant="secondary"
              className="gap-1 bg-destructive/10 text-destructive"
            >
              <XCircle className="size-3" />
              Invalid JSON
            </Badge>
          )}
          <Stat label="Input" value={charCount.input.toLocaleString()} />
          <Stat label="Output" value={charCount.output.toLocaleString()} />
        </>
      }
      toolbar={
        <WorkbenchToolbar
          left={
            <>
              <div className="flex items-center gap-2">
                <Label
                  htmlFor="indent-select"
                  className="text-xs text-muted-foreground whitespace-nowrap"
                >
                  Tab size:
                </Label>
                <div className="flex rounded-lg border border-border bg-muted/30 p-0.5">
                  {(["2", "4", "tab"] as IndentType[]).map((type) => (
                    <button
                      key={type}
                      onClick={() => {
                        setIndent(type);
                        if (autoFormat && input.trim()) {
                          handleTransform(input, "beautify", type);
                        }
                      }}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all ${indent === type
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      {type === "tab" ? "Tabs" : `${type} Spaces`}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 select-none">
                <input
                  type="checkbox"
                  checked={autoFormat}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAutoFormat(checked);
                    if (checked && input.trim()) {
                      handleTransform(input, "beautify", indent);
                    }
                  }}
                  className="sr-only peer"
                />
                <div className="relative w-7 h-4 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all dark:bg-zinc-800 peer-checked:bg-[#c5030c]"></div>
                <span className="text-xs text-muted-foreground">Auto-format on type</span>
              </label>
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
                title="Upload JSON file"
                aria-label="Upload JSON file"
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
          title="About JSON Formatting"
          columns={[
            [
              "Why format?",
              "JSON between servers is often minified to one line to save bandwidth; this tool restores a readable, indented structure.",
            ],
            [
              "Live validation",
              "Checks validity as you type and points to the exact syntax error: brackets, quotes, commas.",
            ],
            [
              "Escaped JSON",
              "Wraps JSON in a single-quoted string with escaped quotes — for embedding in C#/Java strings or shell scripts.",
            ],
            [
              "Security & privacy",
              "All formatting runs in your browser. No data ever leaves your machine.",
            ],
          ]}
        />
      }
    >
      <div className="grid gap-3 xl:gap-4 lg:grid-cols-2 items-start">
        <WorkbenchPanel title="JSON Input" meta={`${charCount.input.toLocaleString()} chars`}>
          <div className="h-[clamp(300px,44vh,500px)] overflow-hidden rounded-lg border border-border bg-background">
            <Editor
              height="100%"
              language="json"
              theme={monacoTheme}
              value={input}
              onChange={(val) => handleInputChange(val || "")}
              options={editorOptions}
              loading={
                <div className="flex h-full items-center justify-center gap-2 bg-muted/10 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin text-[#c5030c]" />
                  Loading Monaco Editor...
                </div>
              }
            />
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            <Button
              variant="outline"
              size="xs"
              onClick={handleManualBeautify}
              disabled={!input.trim()}
              className="text-xs hover:border-[#c5030c]/30 hover:text-[#c5030c]"
            >
              <Maximize2 className="size-3 mr-1" />
              Beautify
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={handleManualMinify}
              disabled={!input.trim()}
              className="text-xs hover:border-[#c5030c]/30 hover:text-[#c5030c]"
            >
              <Minimize2 className="size-3 mr-1" />
              Minify
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={handleEscape}
              disabled={!input.trim()}
              className="text-xs"
            >
              <Code className="size-3 mr-1" />
              Escape
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={handleUnescape}
              disabled={!input.trim()}
              className="text-xs"
            >
              <FileJson className="size-3 mr-1" />
              Unescape
            </Button>
          </div>
        </WorkbenchPanel>

        <WorkbenchPanel
          title="Output"
          meta={`${charCount.output.toLocaleString()} chars`}
          actions={
            output ? (
              <>
                <WorkbenchCopyButton text={output} label="output" className="size-6" />
                <Button
                  variant="secondary"
                  size="icon-xs"
                  onClick={handleDownload}
                  title="Download JSON file"
                  aria-label="Download JSON file"
                >
                  <Download className="size-3" />
                </Button>
              </>
            ) : undefined
          }
        >
          <div className="h-[clamp(300px,44vh,500px)] overflow-hidden rounded-lg border border-border bg-background">
            <Editor
              height="100%"
              language="json"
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
                  Loading Monaco Editor...
                </div>
              }
            />
          </div>

          {error && <WorkbenchError title="JSON Parse Error" message={error} />}
        </WorkbenchPanel>
      </div>
    </WorkbenchShell>
  );
}
