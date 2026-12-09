"use client";

import { useState, useCallback } from "react";
import {
  ArrowRightLeft,
  ShieldCheck,
  Sparkles,
  Trash2,
  FileCode2,
  Download,
  Upload,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  WorkbenchShell,
  WorkbenchToolbar,
  WorkbenchPanel,
  WorkbenchCopyButton,
  WorkbenchAbout,
  Stat,
} from "@/components/workbench";

type Mode = "encode" | "decode";

export function Base64Tool() {
  const [mode, setMode] = useState<Mode>("encode");
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [charCount, setCharCount] = useState({ input: 0, output: 0 });

  const encode = useCallback((text: string): string => {
    // Handle UTF-8 encoding properly
    const encoder = new TextEncoder();
    const bytes = encoder.encode(text);
    let binary = "";
    bytes.forEach((b) => (binary += String.fromCharCode(b)));
    return btoa(binary);
  }, []);

  const decode = useCallback((base64: string): string => {
    // Remove whitespace/newlines from input
    const cleaned = base64.replace(/\s/g, "");
    const binary = atob(cleaned);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const decoder = new TextDecoder("utf-8", { fatal: true });
    return decoder.decode(bytes);
  }, []);

  const handleTransform = useCallback(
    (value: string, currentMode: Mode) => {
      setInput(value);
      setCharCount((prev) => ({ ...prev, input: value.length }));
      setError("");

      if (!value.trim()) {
        setOutput("");
        setCharCount((prev) => ({ ...prev, output: 0 }));
        return;
      }

      try {
        const result =
          currentMode === "encode" ? encode(value) : decode(value);
        setOutput(result);
        setCharCount((prev) => ({ ...prev, output: result.length }));
      } catch {
        const message =
          currentMode === "decode"
            ? "Invalid Base64 string. Please check your input."
            : "Could not encode the provided text.";
        setError(message);
        setOutput("");
        setCharCount((prev) => ({ ...prev, output: 0 }));
      }
    },
    [encode, decode]
  );

  const handleInputChange = (value: string) => {
    handleTransform(value, mode);
  };

  const handleModeChange = (newMode: string) => {
    const m = newMode as Mode;
    setMode(m);
    setError("");
    // Re-transform existing input with new mode
    if (input.trim()) {
      handleTransform(input, m);
    }
  };

  const handleSwap = () => {
    const newMode: Mode = mode === "encode" ? "decode" : "encode";
    setMode(newMode);
    setInput(output);
    setError("");
    if (output.trim()) {
      handleTransform(output, newMode);
    } else {
      setOutput("");
      setCharCount({ input: 0, output: 0 });
    }
  };

  const handleClear = () => {
    setInput("");
    setOutput("");
    setError("");
    setCharCount({ input: 0, output: 0 });
  };

  const handleDownload = () => {
    if (!output) return;
    const blob = new Blob([output], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `base64-${mode}d.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = () => {
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".txt,.text,.csv,.json,.xml,.html,.css,.js,.ts,.md";
    fileInput.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = evt.target?.result as string;
        handleTransform(text, mode);
      };
      reader.readAsText(file);
    };
    fileInput.click();
  };

  const sampleText =
    mode === "encode"
      ? "Hello, World! 🚀 SekadarTools is awesome."
      : "SGVsbG8sIFdvcmxkISDwn5qAIFF1aWNrVXRpbHMgaXMgYXdlc29tZS4=";

  const handleLoadSample = () => {
    handleTransform(sampleText, mode);
  };

  return (
    <WorkbenchShell
      title="Base64 Encode / Decode"
      description="Convert text to Base64 and back with full UTF-8 support"
      icon={FileCode2}
      badges={
        <>
          <Badge variant="secondary" className="gap-1">
            <ShieldCheck className="size-3" />
            100% client-side
          </Badge>
          <Stat label="Input" value={charCount.input.toLocaleString()} />
          <Stat label="Output" value={charCount.output.toLocaleString()} />
        </>
      }
      toolbar={
        <WorkbenchToolbar
          left={
            <Tabs value={mode} onValueChange={handleModeChange}>
              <TabsList className="h-9">
                <TabsTrigger value="encode" className="text-xs sm:text-sm">
                  Encode
                </TabsTrigger>
                <TabsTrigger value="decode" className="text-xs sm:text-sm">
                  Decode
                </TabsTrigger>
              </TabsList>
            </Tabs>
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
                title="Upload file"
                aria-label="Upload file"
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
          title="About Base64"
          columns={[
            [
              "What is Base64?",
              "A binary-to-text scheme that represents data as an ASCII string, used in URLs, emails, and JSON/XML payloads.",
            ],
            [
              "Character set",
              "Uses A–Z, a–z, 0–9, +, and / (64 characters) with = for padding.",
            ],
            [
              "Common uses",
              "MIME attachments, data URIs, API tokens, binary in JSON, and JWT tokens.",
            ],
            [
              "Size impact",
              "Encoding adds ~33%: every 3 input bytes become 4 output bytes.",
            ],
          ]}
          badges={["RFC 4648", "UTF-8 Safe", "+33% Size", "Client-side Only"]}
        />
      }
    >
      <div className="grid gap-3 xl:gap-4 lg:grid-cols-2 items-start">
        <WorkbenchPanel
          title={mode === "encode" ? "Plain Text" : "Base64 Input"}
          meta={`${charCount.input.toLocaleString()} chars`}
        >
          <Textarea
            id="base64-input"
            value={input}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder={
              mode === "encode"
                ? "Enter text to encode to Base64..."
                : "Paste Base64 string to decode..."
            }
            className="min-h-[220px] lg:min-h-[clamp(300px,44vh,500px)] resize-y font-mono text-sm leading-relaxed placeholder:font-sans"
            spellCheck={false}
          />
        </WorkbenchPanel>

        <WorkbenchPanel
          title={mode === "encode" ? "Base64 Output" : "Decoded Text"}
          meta={`${charCount.output.toLocaleString()} chars`}
          actions={
            <>
              {output && !error && (
                <WorkbenchCopyButton text={output} label="output" className="size-6" />
              )}
              <Button
                variant="secondary"
                size="icon-xs"
                onClick={handleDownload}
                title="Download output"
                aria-label="Download output"
                disabled={!output || !!error}
              >
                <Download className="size-3" />
              </Button>
              <Button
                variant="secondary"
                size="icon-xs"
                onClick={handleSwap}
                title="Swap input ↔ output"
                aria-label="Swap input and output"
                disabled={!output}
              >
                <ArrowRightLeft className="size-3" />
              </Button>
            </>
          }
        >
          <div className="relative">
            <Textarea
              id="base64-output"
              value={error ? "" : output}
              readOnly
              placeholder={
                error
                  ? ""
                  : mode === "encode"
                  ? "Base64 encoded output will appear here..."
                  : "Decoded text will appear here..."
              }
              className="min-h-[220px] lg:min-h-[clamp(300px,44vh,500px)] resize-y font-mono text-sm leading-relaxed bg-muted/30"
              spellCheck={false}
            />

            {error && (
              <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-destructive/5 p-3">
                <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-card px-3 py-2 shadow-sm">
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
                  <p className="text-[13px] font-medium text-destructive">
                    {error}
                  </p>
                </div>
              </div>
            )}
          </div>
        </WorkbenchPanel>
      </div>
    </WorkbenchShell>
  );
}
